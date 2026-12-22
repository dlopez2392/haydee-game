import * as THREE from 'three';
import { GLYPH, ORDER } from '../boonart';
import { boonInfo, type Boon } from '../core/boons';
import { GATE_X, type Coil } from '../core/course';
import { LAYER, material } from './ctx';

// ---- the great serpent: one long body winding round the lane as a helix, so you fly down its inside
const TURN = 34, WIDE = 8.4, LONG = 104, THICK = 1.9;
const PATH = /* glsl */ `
  uniform vec4 uCoil; // head distance, wind, body length, breathing
  vec3 spine(float u){ float a=u*${((2 * Math.PI) / TURN).toFixed(5)}+uCoil.y; float r=(${WIDE.toFixed(1)}+.5*sin(u*.11+uTime*.8))*(1.-.42*exp(-max(uCoil.x-u,0.)*.09)); return vec3(cos(a)*r,sin(a)*r-.6,-u); }`;
export class Serpent {
  readonly body: THREE.Mesh;
  private u = { uCoil: { value: new THREE.Vector4(0, 0, LONG, 0) } };
  private head = 0; private t = 0; private wind = 0;
  active = false;
  readonly pose = new THREE.Matrix4();
  constructor() {
    const R = 190, S = 14, p: number[] = [], idx: number[] = []; // x: along the body, y: around it, z: 0 skin, 1 fin root, 2 fin tip
    for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) p.push(i / R, j / S, 0);
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j; idx.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); }
    const o = p.length / 3;
    for (let i = 0; i <= R; i++) p.push(i / R, 0, 1, i / R, 0, 2);
    for (let i = 0; i < R; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
    this.body = new THREE.Mesh(g, material({
      side: THREE.DoubleSide, uniforms: this.u,
      vertex: /* glsl */ `uniform float uTime; ${PATH} out vec3 vP; out vec3 vN; out vec4 vS;
        void main(){ float w=position.x*uCoil.z,u=uCoil.x-w; vec3 c=spine(u),T=normalize(spine(u+.05)-spine(u-.05)); vec3 up=normalize(vec3(c.x,c.y+.6,0.)); up=normalize(up-T*dot(up,T)); vec3 B=cross(T,up); up=normalize(-.30*up+B*sign(B.z)); B=cross(T,up); // its back is turned to you
          float r=${THICK.toFixed(1)}*(1.-.12*exp(-w*.3))*pow(max(1.-position.x,0.),.55)*(1.+.05*sin(w*.6-uTime*3.)); float a=position.y*6.28318; vec3 n=up*cos(a)+B*sin(a); vec3 q=c+n*r;
          if(position.z>.5){ float k=position.z-1.; float h=(1.7+.45*sin(w*1.9))*smoothstep(0.,6.,w)*(1.-position.x); q=c+up*(r*.92+k*h)-T*k*(.9+.5*sin(w*.7-uTime*3.))+B*k*sin(w*.8-uTime*2.6)*.35; n=B; }
          vP=q; vN=n; vS=vec4(w,position.y,position.z,r); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vN; in vec4 vS;
        void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); if(dot(N,V)<0.&&vS.z>.5) N=-N; Surf s; s.metal=0.; s.N=N; s.ao=1.; s.thin=0.; s.gloss=70.; s.spec=.5; s.glow=vec3(0.);
          if(vS.z>.5){ float k=vS.z-1.; float rib=.7+.3*sin(vS.x*9.); s.alb=mix(vec3(.23,.03,.62),mix(vec3(1.,.22,.56),vec3(1.,.55,.10),.5+.5*sin(vS.x*.35)),k)*rib; s.thin=.9; s.glow=s.alb*k*k*.7; }
          else { float a=abs(vS.y-.5)*2.; // 0 belly, 1 spine
            vec2 q=vec2(vS.x*2.1,vS.y*18.); q.x+=step(1.,mod(floor(q.y),2.))*.5; vec2 f=fract(q)-.5; float sc=length(f*vec2(1.,.9)+vec2(-.18,0.)); float scale=smoothstep(.62,.38,sc);
            float plate=smoothstep(.10,.22,abs(fract(vS.x*.9)-.5)); float belly=smoothstep(.30,.20,a);
            vec3 skin=mix(vec3(.00,.50,.46),vec3(.03,.10,.72),smoothstep(.45,.95,a)); skin*=.45+.8*scale; vec3 cream=vec3(1.,.62,.30)*(.62+.45*plate); s.alb=mix(skin,cream,belly); s.glow=mix(skin,cream*.3,belly)*.30; s.ao=mix(.55+.45*scale,.7+.3*plate,belly);
            float band=smoothstep(.72,.95,sin(vS.x*.62+cos(vS.y*12.566)*.8))*(1.-belly); s.alb=mix(s.alb,vec3(1.,.70,.14),band*.85);
            float rune=smoothstep(.09,.03,abs(a-.40))*(.55+.45*sin(vS.x*.5-uTime*5.)); float eye=smoothstep(.30,.16,length(vec2((fract(vS.x*.25)-.5)*4.,(a-.62)*7.))); s.glow+=vec3(.10,1.,.92)*rune*1.1+vec3(1.,.75,.2)*(band*.25+eye*.9);
            float fr=1.-sat(dot(N,V)); vec3 ir=.5+.5*cos(6.283*(fr*1.1+vS.x*.03+vec3(0.,.33,.67))); s.alb=mix(s.alb,s.alb*(.5+1.1*ir),.4*(1.-belly)); s.glow+=ir*pow(fr,2.5)*.28*(uAmbT+uSunCol*.12); }
          float d=distance(vP,uCam); if(d<15.&&fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))>smoothstep(9.5,15.,d)) discard;
          vec3 c=shade(s,vP); oCol=vec4(mix(medium(c,vP),c,.35),d); } // big enough to loom through the haze`,
    }));
    this.body.frustumCulled = false; this.body.visible = false; this.body.layers.enable(LAYER.shadow);
  }
  begin(c: Coil, s: number): void { this.active = true; this.t = 0; this.head = s - 16; this.wind = -(c.from * 2 * Math.PI) / TURN + 2.2; }
  stop(): void { this.active = false; this.body.visible = false; }
  private at(u: number, t: number, v: THREE.Vector3): THREE.Vector3 { const a = (u * 2 * Math.PI) / TURN + this.wind, r = (WIDE + 0.5 * Math.sin(u * 0.11 + t * 0.8)) * 0.58; return v.set(Math.cos(a) * r, Math.sin(a) * r - 0.6, -u); }
  /** Sweeps past from behind, leads the way, then runs on ahead once the coil is done. Returns the head's matrix. */
  update(s: number, speed: number, over: boolean, time: number, dt: number): void {
    if (!this.active) return; this.t += dt;
    const lead = over ? 400 : 36, pull = Math.min(lead, this.head - s + 46 * dt * Math.min(1, this.t * 2.5) + (over ? 34 * dt : 0));
    this.head = s + pull; if (over && this.head - s > LONG + 40) { this.stop(); return; } void speed;
    this.u.uCoil.value.set(this.head, this.wind, LONG, 0); this.body.visible = true;
    const c = this.at(this.head, time, new THREE.Vector3()), T = this.at(this.head + 0.6, time, new THREE.Vector3()).sub(c).normalize(), up = new THREE.Vector3(c.x, c.y + 0.6, 0).normalize(); up.addScaledVector(T, -up.dot(T)).normalize();
    // look a little along the lane instead of straight round the bend
    T.lerp(new THREE.Vector3(0, 0, -1), 0.25).normalize(); const z = T.clone().negate(), x = new THREE.Vector3().crossVectors(up, z).normalize(); up.crossVectors(z, x);
    this.pose.makeBasis(x, up, z).scale(new THREE.Vector3(1.28, 1.28, 1.28)).setPosition(c.addScaledVector(T, 3.2));
  }
}

/** Fast-water hoops: rings of streaming light you ride through. */
export class Whirls {
  readonly mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private n = 0; private M = new THREE.Matrix4();
  constructor(private cap = 26) {
    const g = new THREE.RingGeometry(1.35, 2.75, 48, 3); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('aK', this.a);
    this.mesh = new THREE.InstancedMesh(g, material({
      blend: 'add', side: THREE.DoubleSide,
      vertex: /* glsl */ `in float aK; out vec3 vP; out vec2 vU; out float vK; void main(){ vec3 p=position; float r=length(p.xy); p.z+=(r-1.35)*.55; vec4 q=instanceMatrix*vec4(p,1.); vP=q.xyz; vU=position.xy; vK=aK; gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragment: /* glsl */ `in vec3 vP; in vec2 vU; in float vK; uniform float uSide; void main(){ if(uSide*vP.y<0.) discard; float r=length(vU),a=atan(vU.y,vU.x); float e=(r-1.35)/1.4; float s=sin(a*3.+e*5.-uTime*7.+vP.z*.3)*.5+.5, t=sin(a*8.-e*9.-uTime*11.)*.5+.5; float k=(pow(s,3.)*.9+pow(t,6.)*.5)*smoothstep(1.,.2,e)*smoothstep(0.,.12,e)+smoothstep(.10,.0,abs(e-.1))*.7;
        vec3 c=mix(vec3(.12,.95,1.),vec3(.75,1.,.85),s); float d=distance(vP,uCam); vec3 T=exp(-uAbsorb*d*.6); oCol=vec4((c+.25)*k*vK*1.7*T*smoothstep(2.,7.,d),1.); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 3;
  }
  begin(): void { this.n = 0; }
  add(x: number, y: number, z: number, size: number, k: number): void { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, this.M.makeScale(size, size, size).setPosition(x, y, z)); this.a.setX(this.n++, k); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = true; }
}

/** Columns of steam and spray that throw you into the clouds. */
export class Geysers {
  readonly mesh: THREE.InstancedMesh; private n = 0; private M = new THREE.Matrix4();
  constructor(private cap = 5) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 24, 14, true).translate(0, 0.5, 0);
    this.mesh = new THREE.InstancedMesh(g, material({
      blend: 'alpha', side: THREE.DoubleSide,
      vertex: /* glsl */ `uniform float uTime; out vec3 vP; out vec3 vU; out vec3 vN; void main(){ vec3 p=position; float y=p.y; float H=y*20.-9.; float r=H<0.?1.1+.02*H*H*.3:1.15+H*.11+.9*exp(-H*1.6); float a=atan(p.z,p.x); r*=1.+.10*sin(a*3.+H*1.1-uTime*9.)+.06*sin(a*7.-H*2.-uTime*13.); vec4 o=instanceMatrix*vec4(0.,0.,0.,1.); vec3 q=o.xyz+vec3(cos(a)*r,H,sin(a)*r); vP=q; vU=vec3(a/6.28318,H,y); vN=vec3(cos(a),.2,sin(a)); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vU; in vec3 vN; uniform sampler2D uWater; uniform float uSide; void main(){ if(uSide*vP.y<0.) discard; vec3 V=normalize(uCam-vP); float f=abs(dot(normalize(vN),V)); float n=texture(uWater,vec2(vU.x*2.,vU.y*.09-uTime*1.5)).b,m=texture(uWater,vec2(vU.x*5.,vU.y*.22-uTime*2.3)).b; float w=n*.6+m*.55; float top=smoothstep(11.,3.,vU.y); float a=smoothstep(.28,.85,w+f*.35)*pow(f,.6)*(vU.y>0.?top*.95:.75*smoothstep(-9.,-1.,vU.y));
        vec3 c=vU.y>0.?mix(vec3(1.,.93,.86)*(uAmbT*.7+uSunCol*.34),vec3(1.4,.75,.25),smoothstep(5.,0.,vU.y)*.55):mix(vec3(2.2,.95,.25),vec3(1.5,1.35,1.1),smoothstep(-8.,-.5,vU.y)+w*.3); float d=distance(vP,uCam); a*=smoothstep(2.5,8.,d); if(a<.01) discard; oCol=vec4(mix(medium(c,vP),c,.45),a); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 4;
  }
  begin(): void { this.n = 0; }
  add(x: number, z: number): void { if (this.n < this.cap) this.mesh.setMatrixAt(this.n++, this.M.identity().setPosition(x, 0, z)); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; }
}

/** A Tide Gate: three curtains of light, each holding a medallion that floats at your own height. */
export class Gate {
  readonly group = new THREE.Group(); private mats: THREE.ShaderMaterial[] = []; private key = ''; private y = 0; private fade = 0;
  constructor() {
    const S = 256, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff';
    ORDER.forEach((id, i) => { x.save(); x.translate((i % 4) * S + S * 0.14, Math.floor(i / 4) * S + S * 0.14); x.scale((S * 0.72) / 24, (S * 0.72) / 24); x.fill(new Path2D(GLYPH[id]), 'evenodd'); x.restore(); });
    const atlas = new THREE.CanvasTexture(c); atlas.anisotropy = 4;
    for (let i = 0; i < 3; i++) {
      const m = material({
        blend: 'alpha', side: THREE.DoubleSide, uniforms: { uAtlas: { value: atlas }, uTint: { value: new THREE.Color() }, uCell: { value: new THREE.Vector2() }, uK: { value: new THREE.Vector4() } },
        vertex: /* glsl */ `out vec3 vP; out vec2 vU; void main(){ vec4 q=modelMatrix*vec4(position,1.); vP=q.xyz; vU=position.xy; gl_Position=projectionMatrix*viewMatrix*q; }`,
        fragment: /* glsl */ `in vec3 vP; in vec2 vU; uniform sampler2D uAtlas; uniform sampler2D uWater; uniform vec3 uTint; uniform vec2 uCell; uniform vec4 uK; uniform float uSide; // uK: medallion height, fade, chosen, near
          void main(){ if(uSide*vP.y<0.) discard; vec2 q=vec2(vU.x,vU.y-uK.x)/(1.55+.12*uK.z); float r=length(q); float e=abs(vU.x)/1.95; float n=texture(uWater,vec2(vU.x*.16,vU.y*.05-uTime*.28)).b*texture(uWater,vec2(vU.x*.3+.4,vU.y*.09-uTime*.5)).b*2.2;
            float curtain=(.10+n*.42+pow(e,7.)*.8)*step(e,1.)*(.45+.75*uK.z); float disc=smoothstep(1.,.97,r); float a=atan(q.y,q.x); float rim=smoothstep(.10,.02,abs(r-.93)); float rays=smoothstep(1.55,1.,r)*step(1.,r)*(.35+.35*sin(a*12.+uTime*3.));
            vec2 g=(q*.5+.5); float ic=texture(uAtlas,(uCell+vec2(clamp(g.x,0.,1.),clamp(g.y,0.,1.)))/vec2(4.,2.)).r*step(r,1.);
            vec3 base=mix(uTint*.55,uTint*1.05,sat(.55+q.y*.5)); vec3 c=mix(uTint*1.7,base,disc); c=mix(c,vec3(1.),rim*disc); c=mix(c,vec3(1.35),ic); c+=smoothstep(.35,.0,length(q-vec2(-.42,.55)))*.35*disc;
            float al=max(curtain,max(disc*.94,rays*(.4+.6*uK.z)))*uK.y; al*=smoothstep(2.,8.,distance(vP,uCam)); oCol=vec4(mix(c*1.1,medium(c*1.1,vP),.35),al); }`,
      });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 34), m); q.position.x = (i - 1) * GATE_X; q.layers.set(LAYER.clear); q.renderOrder = 7; q.frustumCulled = false; this.mats.push(m); this.group.add(q);
    }
    this.group.visible = false;
  }
  show(offers: readonly Boon[], s: number, lane: number, y: number, away: number, dt: number): void {
    const k = `${s}`; if (k !== this.key) { this.key = k; this.fade = 0; this.y = y; offers.forEach((b, i) => { const u = this.mats[i]!.uniforms, n = ORDER.indexOf(b); (u['uTint']!.value as THREE.Color).set(boonInfo(b).colour); (u['uCell']!.value as THREE.Vector2).set(n % 4, 1 - Math.floor(n / 4)); }); }
    this.fade = Math.min(1, this.fade + dt * 2); this.y += (Math.max(-7, Math.min(9, y + 2.6)) - this.y) * (1 - Math.exp(-6 * dt)); this.group.visible = true; this.group.position.z = -s;
    this.mats.forEach((m, i) => { const v = m.uniforms['uK']!.value as THREE.Vector4; v.set(this.y, this.fade, v.z + ((lane === i ? 1 : 0) - v.z) * Math.min(1, dt * 12), away); });
  }
  hide(): void { this.group.visible = false; }
}
