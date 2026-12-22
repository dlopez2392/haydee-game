import * as THREE from 'three';
import { NET_TOP } from '../core/course';
import { ROOF, type Cave } from '../core/stage';
import { LAYER, material, U } from './ctx';

/** Rock all the way round: walls that rise from the bed and close overhead. Rides along with the camera. */
export class Tunnel {
  readonly mesh: THREE.Mesh;
  private u = { uSpan: { value: new THREE.Vector4(1, 0, 1, 0) }, uRock: { value: new THREE.Color() }, uVein: { value: new THREE.Color() }, uVein2: { value: new THREE.Color() }, uIce: { value: 0 } };
  constructor() {
    const A = 46, Z = 92, p = new Float32Array((A + 1) * (Z + 1) * 3), idx: number[] = [];
    for (let j = 0, k = 0; j <= Z; j++) for (let i = 0; i <= A; i++) { p[k++] = i / A; p[k++] = 0; const v = j / Z; p[k++] = 14 - 190 * (0.35 * v + 0.65 * v ** 1.8); }
    for (let j = 0; j < Z; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material({
      side: THREE.DoubleSide, uniforms: this.u,
      vertex: /* glsl */ `out vec3 vP; out vec3 vN; out float vA;
        float w2(vec2 p){ return sin(p.x*1.3+sin(p.y*.9)*1.2)*.5+sin(p.y*1.7+p.x*.6)*.3+sin(p.x*3.1-p.y*2.3)*.2; }
        vec3 at(float u,float z){ float a=3.14159*u,c=cos(a),s=sin(a); vec3 q=vec3(-sign(c)*pow(abs(c),.62)*12.8,-15.5+14.75*pow(max(s,0.),.42),z); float n=w2(vec2(u*17.,z*.19)),m=w2(vec2(u*41.+3.,z*.47)); float roof=smoothstep(-5.,-1.2,q.y); q.y+=roof*(n*.32+m*.12-.02); q.x+=sign(-c)*-1.*(1.-roof)*(n*1.5+m*.5)*-1.; return q; }
        void main(){ float u=position.x,z=(modelMatrix*vec4(0.,0.,position.z,1.)).z; vec3 q=at(u,z); vec3 t=at(u+.006,z)-at(u-.006,z),b=at(u,z+.2)-at(u,z-.2); vN=normalize(cross(b,t)); vP=q; vA=u; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vN; in float vA; uniform vec4 uSpan; uniform vec3 uRock; uniform vec3 uVein; uniform vec3 uVein2; uniform float uIce; uniform sampler2D uWater;
        void main(){ float s=-vP.z; float edge=(texture(uWater,laid(vP).xy*.06).b-.5)*7.; if(!((s>uSpan.x+edge&&s<uSpan.y+edge)||(s>uSpan.z+edge&&s<uSpan.w+edge))) discard;
          vec3 N=normalize(vN),V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; float d=distance(vP,uCam); float h=.5; vec3 q=laid(vP); int id=uIce>.5?9:5; if(d<90.) N=surface(id,q*(uIce>.5?1.:.8),N,1.,h);
          float strat=.5+.5*sin(vP.y*2.2+texture(uWater,laid(vP).xz*.03).r*9.); float big=texture(uWater,vec2(vA*2.4,vP.z*.021)).b; vec3 alb=uRock*(.28+.62*h)*(.72+.35*strat)*(.55+.9*big); 
          float v1=texture(uWater,vec2(vA*3.1+.2,vP.z*.017)).r,v2=texture(uWater,vec2(vA*5.7,vP.z*.043+.4)).b; float vein=smoothstep(.055,.0,abs(v1-.5))*smoothstep(.35,.7,v2)*(.65+.35*sin(uTime*1.6+vP.z*.2));
          Surf f; f.metal=0.; f.alb=alb; f.N=N; f.ao=.35+.65*h; f.gloss=uIce>.5?90.:16.; f.spec=uIce>.5?.5:.12; f.thin=uIce*.4; vec3 vc=mix(uVein,uVein2,smoothstep(.35,.65,texture(uWater,vec2(vA*1.3,vP.z*.009)).b)); f.glow=vc*vein*1.5+uIce*alb*.35*(1.-h);
          put(shade(f,vP),vP); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  dress(c: { rock: string; vein: string; vein2: string }, ice: boolean): void { this.u.uRock.value.set(c.rock); this.u.uVein.value.set(c.vein); this.u.uVein2.value.set(c.vein2); this.u.uIce.value = ice ? 1 : 0; }
  update(caves: readonly Cave[], s: number, camZ: number): void {
    const near = caves.filter((c) => c.to > s - 16 && c.from < s + 180); this.mesh.visible = near.length > 0; if (!near.length) return;
    this.u.uSpan.value.set(near[0]!.from, near[0]!.to, near[1]?.from ?? 1, near[1]?.to ?? 0); this.mesh.position.z = Math.round(camZ / 2) * 2;
  }
}
/** The highest the lens may go under rock. */
export const LENS_ROOF = ROOF + 0.12;

/** Ghost nets: a wall of rope from bed to surface with a torn hole. */
export class Nets {
  readonly mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private n = 0; private M = new THREE.Matrix4();
  constructor(private cap = 6) {
    const g = new THREE.PlaneGeometry(22, 20, 22, 20).translate(0, NET_TOP - 10, 0); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aK', this.a);
    this.mesh = new THREE.InstancedMesh(g, material({
      side: THREE.DoubleSide,
      vertex: /* glsl */ `in vec4 aK; uniform float uTime; out vec3 vP; out vec2 vU; flat out vec4 vK; void main(){ vec3 p=position; float sag=.35*sin(p.x*.5+uTime*.9)+.25*sin(p.y*.7-uTime*1.3+p.x*.3); vec4 q=instanceMatrix*vec4(p,1.); q.z+=sag; q.y-=(1.-abs(cos(p.x*.285)))*.0; vU=p.xy; vK=aK; vP=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragment: /* glsl */ `in vec3 vP; in vec2 vU; flat in vec4 vK; uniform sampler2D uWater; // vK: hole x, y, radius
        void main(){ vec2 h=vU-vK.xy; float r=length(h),a=atan(h.y,h.x); float torn=vK.z+.28*sin(a*7.+vK.x*3.)+.18*sin(a*13.); 
          vec2 q=vU+vec2(sin(vU.y*.9),cos(vU.x*.8))*.10; vec2 k=vec2(q.x+q.y,q.x-q.y)*.92; vec2 f=abs(fract(k)-.5); float rope=smoothstep(.115,.075,min(f.x,f.y)); float knot=smoothstep(.24,.16,length(f)); float cov=max(rope,knot);
          float rim=smoothstep(.26,.16,abs(r-torn)); float top=smoothstep(.24,.16,abs(vU.y-${(NET_TOP - 0.25).toFixed(2)})); vec2 fl=vec2(mod(vU.x,1.8)-.9,vU.y-${(NET_TOP - 0.25).toFixed(2)}); float buoy=smoothstep(.50,.46,length(fl)); float weed=texture(uWater,vU*vec2(.09,.05)).b; float rag=smoothstep(.62,.66,weed)*step(torn+.2,r)*step(.35,fract(vU.x*3.+sin(vU.y*3.)*.2));
          if(r<torn-.2&&rim<.5) discard; if(max(max(cov,rim),max(max(top,buoy),rag))<.5) discard;
          Surf s; s.metal=0.; vec3 V=normalize(uCam-vP); s.N=normalize(vec3((fract(k.x)-.5)*1.2,(fract(k.y)-.5)*1.2,1.)); s.alb=mix(vec3(.55,.50,.36),vec3(.20,.34,.22),smoothstep(.4,.7,weed)); s.glow=vec3(0.); s.gloss=16.; s.spec=.1; s.thin=.3; s.ao=1.;
          if(rag>.5&&cov<.5){ s.alb=vec3(.10,.34,.16); s.thin=.8; } if(buoy>.5){ vec2 b=fl/.5; s.N=normalize(vec3(b,sqrt(max(0.,1.-dot(b,b))))); s.alb=mix(vec3(1.,.30,.10),vec3(1.,.93,.82),step(abs(fl.y),.12)); s.spec=.5; s.gloss=60.; s.thin=0.; }
          if(rim>.5&&buoy<.5){ s.alb=vec3(.85,.80,.55); s.glow=vec3(.10,1.,.82)*(.75+.25*sin(uTime*5.)); }
          put(shade(s,vP),vP); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.layers.enable(LAYER.shadow);
  }
  begin(): void { this.n = 0; }
  add(z: number, x: number, y: number, r: number): void { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, this.M.identity().setPosition(0, 0, z)); this.a.setXYZW(this.n++, x, y, r, 0); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = true; }
}

/** Lightning: ribbons that jump between two points. */
export class Volts {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private A: THREE.InstancedBufferAttribute; private B: THREE.InstancedBufferAttribute; private K: THREE.InstancedBufferAttribute; private n = 0;
  constructor(private cap = 90) {
    const N = 26, p: number[] = [], idx: number[] = []; for (let i = 0; i <= N; i++) p.push(i / N, -1, 0, i / N, 1, 0); for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); this.g.setIndex(idx);
    const mk = (n: number): THREE.InstancedBufferAttribute => { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.g.setAttribute('aA', (this.A = mk(4))); this.g.setAttribute('aB', (this.B = mk(4))); this.g.setAttribute('aK', (this.K = mk(3)));
    this.mesh = new THREE.Mesh(this.g, material({
      blend: 'add', side: THREE.DoubleSide,
      vertex: /* glsl */ `in vec4 aA; in vec4 aB; in vec3 aK; uniform float uTime; uniform vec3 uCam; out vec3 vP; out vec2 vU; out vec4 vK; float h1(float x){ return fract(sin(x*91.3458)*47453.5453); }
        float jag(float t,float s){ float a=t*13.,i=floor(a); float f=fract(a); float b=t*29.,j=floor(b); return mix(h1(i+s),h1(i+1.+s),f)*1.4+mix(h1(j+s*2.),h1(j+1.+s*2.),fract(b))*.6-1.; }
        void main(){ float t=position.x; vec3 d=aB.xyz-aA.xyz; float L=length(d); vec3 T=d/L; vec3 X=normalize(cross(T,abs(T.y)>.7?vec3(0.,0.,1.):vec3(0.,1.,0.))),Y=cross(T,X); float tick=floor(uTime*17.+aA.w*3.),s=aA.w*17.+tick*3.7; float am=aB.w*sin(3.1416*clamp(t,.02,.98)); 
          vec3 p=mix(aA.xyz,aB.xyz,t)+(X*jag(t,s)+Y*jag(t,s+40.))*am; vec3 sd=normalize(cross(T,uCam-p)); float w=aA.w<0.?.3*(1.-.7*t):.42; p+=sd*position.y*w; vP=p; vU=vec2(t,position.y); vK=vec4(aK,(.55+.45*h1(tick+aA.w*9.))*(aA.w<0.?pow(1.-t,1.4):1.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragment: /* glsl */ `in vec3 vP; in vec2 vU; in vec4 vK; void main(){ float r=abs(vU.y); float core=smoothstep(.16,.02,r)*2.6,halo=pow(1.-r,2.4)*.75; float d=distance(vP,uCam); vec3 T=vP.y<0.?exp(-uAbsorb*d*.35):vec3(1.); oCol=vec4((vec3(core)+vK.rgb*halo*1.6)*vK.a*T*smoothstep(1.2,5.,d),1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 6;
  }
  begin(): void { this.n = 0; }
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, wild: number, seed: number, r: number, g: number, b: number): void { if (this.n >= this.cap) return; this.A.setXYZW(this.n, ax, ay, az, seed); this.B.setXYZW(this.n, bx, by, bz, wild); this.K.setXYZ(this.n++, r, g, b); }
  end(): void { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.A.needsUpdate = this.B.needsUpdate = this.K.needsUpdate = true; }
}

/** Rings lying on the water that show where something is about to land. */
export class Marks {
  readonly mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private n = 0; private M = new THREE.Matrix4();
  constructor(private cap = 16) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aK', this.a);
    this.mesh = new THREE.InstancedMesh(g, material({
      blend: 'add', side: THREE.DoubleSide,
      vertex: /* glsl */ `in vec4 aK; out vec2 vU; out vec4 vK; out vec3 vP; void main(){ vec4 q=instanceMatrix*vec4(position,1.); vU=position.xz; vK=aK; vP=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragment: /* glsl */ `in vec2 vU; in vec4 vK; in vec3 vP; void main(){ float r=length(vU),a=atan(vU.y,vU.x); float outer=smoothstep(.07,.02,abs(r-.86)); float fall=smoothstep(.06,.015,abs(r-.86*vK.a)); float dash=step(.35,fract(a*2.546+uTime*.6)); float fill=smoothstep(.9,.0,r)*(.16+.35*(1.-vK.a)); float d=distance(vP,uCam); oCol=vec4(vK.rgb*(outer*dash*1.5+fall*1.6+fill)*step(r,1.)*smoothstep(1.5,6.,d),1.); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 4;
  }
  begin(): void { this.n = 0; }
  /** `k` runs from 1 (far off) to 0 (now). */
  add(x: number, y: number, z: number, size: number, c: readonly [number, number, number], k: number): void { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, this.M.makeScale(size, 1, size).setPosition(x, y, z)); this.a.setXYZW(this.n++, c[0], c[1], c[2], k); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = true; }
}

/** The light at the end: a pool of colour inside the golden ring, and a beam you can see from far away. */
export class Portal {
  readonly group = new THREE.Group(); private open = { value: 0 };
  constructor() {
    const v = /* glsl */ `out vec3 vP; out vec3 vO; void main(){ vec4 q=modelMatrix*vec4(position,1.); vP=q.xyz; vO=position; gl_Position=projectionMatrix*viewMatrix*q; }`;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(9.2, 72), material({ blend: 'alpha', side: THREE.DoubleSide, uniforms: { uOpen: this.open }, vertex: v,
      fragment: /* glsl */ `in vec3 vP; in vec3 vO; uniform float uOpen; uniform sampler2D uWater; void main(){ float r=length(vO.xy)/9.2,a=atan(vO.y,vO.x); float sw=texture(uWater,vec2(a*.318+r*.9-uTime*.05,r*.45-uTime*.12)).b,s2=texture(uWater,vec2(a*.637-r*1.4+uTime*.08,r*.8-uTime*.21)).b; float arms=pow(sat(sw*.8+s2*.7-.25),2.); vec3 c=mix(vec3(.10,.85,1.),vec3(1.,.45,.85),.5+.5*sin(a*2.+r*5.-uTime*1.1)); c=mix(c,vec3(1.,.85,.4),smoothstep(.5,0.,r)); float d=distance(vP,uCam); float k=arms*(.35+.65*r)*1.1+smoothstep(.75,1.,r)*.7+pow(sat(1.-r),3.)*1.2+uOpen*2.; float w=k*(.55+.35*smoothstep(200.,40.,d)); oCol=vec4(c*(1.1+.9*w),sat(w)*smoothstep(3.,16.,d)*smoothstep(1.,.985,r)); }` }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 160, 24, 1, true).translate(0, 90, 0), material({ blend: 'alpha', side: THREE.DoubleSide, vertex: v,
      fragment: /* glsl */ `in vec3 vP; in vec3 vO; void main(){ vec3 V=normalize(uCam-vP); vec3 n=normalize(vec3(vO.x,0.,vO.z)); float f=pow(abs(dot(n,normalize(vec3(V.x,0.,V.z)))),2.); oCol=vec4(vec3(1.9,1.6,.85),f*.42*smoothstep(170.,20.,vO.y)*smoothstep(8.,16.,vO.y)); }` }));
    for (const m of [pool, beam]) { m.frustumCulled = false; m.layers.set(LAYER.clear); m.renderOrder = 3; this.group.add(m); }
    this.group.visible = false;
  }
  show(s: number, away: number): void { this.group.visible = away < 340 && away > -30; this.group.position.set(0, 0, -s); this.open.value = Math.max(0, 1 - Math.max(0, away) / 14) * (away > -6 ? 1 : 0); }
  hide(): void { this.group.visible = false; }
}

/** Rain, snow or embers filling the air around the camera. All the motion happens on the graphics chip. */
export class Weather {
  readonly mesh: THREE.Mesh; private u = { uKind: { value: 0 }, uWind: { value: new THREE.Vector3() }, uMove: { value: new THREE.Vector3() } }; private at = new THREE.Vector3();
  constructor(n = 420) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, material({
      blend: 'alpha', side: THREE.DoubleSide, uniforms: this.u, straight: true,
      vertex: /* glsl */ `in vec4 aR; uniform vec3 uCam; uniform vec3 uMove; uniform vec3 uWind; uniform float uKind; uniform float uTime; out vec2 vU; out vec3 vP; out vec4 vR;
        void main(){ vec3 box=vec3(26.,17.,34.); vec3 q=aR.xyz*box+uMove*(.75+.5*aR.w); if(uKind>1.5&&uKind<3.5) q+=vec3(sin(uTime*1.4+aR.w*40.),cos(uTime*1.1+aR.x*40.),0.)*.7; vec3 o=uCam+vec3(0.,1.,-13.); vec3 p=o+mod(q-o+box*.5,box)-box*.5; 
          vec3 dir=uKind<1.5?normalize(uWind):vec3(0.,1.,0.); vec3 V=normalize(uCam-p),X=normalize(cross(dir,V)); float w=uKind<1.5?.011:uKind<2.5?.03+.045*aR.w:.025+.05*aR.w*aR.w; float l=uKind<1.5?1.3+aR.w:w*2.; if(uKind>1.5){ dir=cross(V,X); } vec3 r=p+X*position.x*w+dir*(position.y-.5)*l; vU=vec2(position.x,position.y*2.-1.); vP=r; vR=aR; gl_Position=projectionMatrix*viewMatrix*vec4(r,1.); }`,
      fragment: /* glsl */ `in vec2 vU; in vec3 vP; in vec4 vR; uniform float uKind; uniform float uSide; void main(){ if(vP.y<0.||uCam.y<0.) discard; float d=distance(vP,uCam); float f=smoothstep(1.,4.,d)*smoothstep(30.,18.,d); vec3 c; float a; if(uKind<1.5){ a=.34*(1.-vU.x*vU.x)*(1.-vU.y*vU.y); c=uAmbT*1.5+uSunCol*.3; } else { float r=length(vU); a=smoothstep(1.,.3,r); c=uAmbT+uSunCol*.45; if(uKind>2.5){ bool hot=vR.w>.45; c=hot?vec3(3.2,1.1+.6*sin(uTime*7.+vR.x*50.),.25):vec3(.10,.07,.08); } } a*=f; if(a<.01) discard; oCol=vec4(c,a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 8;
  }
  update(kind: 'rain' | 'snow' | 'ash' | 'mist' | undefined, gust: number, dt: number, dry: number): void {
    const k = kind === 'rain' ? 1 : kind === 'snow' ? 2 : kind === 'ash' ? 3 : 0; this.mesh.visible = k > 0 && dry < 0.5 && U.uCam.value.y > 0; if (!k) return;
    const w = this.u.uWind.value; if (k === 1) w.set(-3 + gust * 5, -34, 5); else if (k === 2) w.set(gust * 16 + 2, -3.2, 6); else w.set(1.2, 1.6, 2);
    this.at.addScaledVector(w, dt); this.u.uMove.value.copy(this.at); this.u.uKind.value = k;
  }
}
