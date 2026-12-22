import * as THREE from 'three';
import { LAYER, material } from './ctx';

/** Pages of a surface given by its outline (z, y) drawn out along x. */
function drawn(line: readonly (readonly [number, number])[], half: number, nx: number): THREE.BufferGeometry {
  const n = line.length, p: number[] = [], u: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j < n; j++) { const k = (i / nx) * 2 - 1; p.push(Math.sign(k) * half * (0.35 * Math.abs(k) + 0.65 * Math.abs(k) ** 2), line[j]![1], line[j]![0]); u.push(i / nx, j / (n - 1)); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** A rogue wave: a wall of water with a curling lip, and the churn beneath it. */
export class Surfs {
  readonly mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private n = 0; private M = new THREE.Matrix4();
  constructor(private cap = 3) {
    // from the back, over the crest, round the lip, down the hollow face and in under the water
    const g = drawn([[-34, -0.6], [-24, 0.7], [-16, 3], [-10, 6], [-5.5, 9.2], [-1.5, 12], [2.4, 13.6], [6, 13.7], [9.2, 12.6], [11.2, 10.6], [11.7, 8.6], [11, 8.2], [9.6, 9.8], [7.2, 11], [4.6, 10.6], [2.4, 8.8], [1.1, 6.4], [0.7, 4], [1.2, 2], [2.6, 0.5], [4.6, -0.6], [4.4, -2], [1.6, -3.1], [-3, -3.3], [-12, -2.4]], 74, 60);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute('aK', this.a);
    this.mesh = new THREE.InstancedMesh(g, material({
      side: THREE.DoubleSide,
      vertex: /* glsl */ `in float aK; uniform float uTime; out vec3 vP; out vec3 vN; out vec2 vU; out float vK;
        void main(){ vec3 p=position; float x=p.x; float sw=sin(x*.11+uTime*.5)*.6+sin(x*.27-uTime*.9)*.35; float lip=smoothstep(.12,.40,uv.y)*smoothstep(.62,.42,uv.y); p.y*=mix(.18,1.,aK)*(p.y>0.?1.+sw*.13:1.); p.z+=(sin(x*.09+2.)*3.+sw*1.4)*step(0.,p.y+1.)+lip*(aK-1.)*5.; p.z+=x*x*.0045; p.y*=1.-.00006*x*x;
          p.xyz+=normal*(sin(x*1.9+uv.y*31.+uTime*3.)*.10+sin(x*.7-uv.y*17.-uTime*4.)*.16); vec4 q=instanceMatrix*vec4(p,1.); vP=q.xyz; vN=normal; vU=vec2(x,uv.y); vK=aK; gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vN; in vec2 vU; in float vK; uniform sampler2D uWater; uniform vec3 uFoam;
        void main(){ vec3 N=normalize(vN); vec3 V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; float t=vU.y; // .25 crest, .40 lip, .75 foot
          float rise=uTime*.5; vec4 a=texture(uWater,vec2(vU.x*.030,t*1.7+rise*.6)),b=texture(uWater,vec2(vU.x*.085+.3,t*3.4+rise)),c=texture(uWater,vec2(vU.x*.21+t*.25,t*.9+rise*.9)); N=normalize(N+vec3((a.x-.5)*1.1+(b.x-.5)*.6,(b.y-.5)*.6,(a.y-.5)*.8));
          float up=sat(vP.y/12.); float hollow=smoothstep(.47,.56,t)*smoothstep(.86,.76,t); float lip=smoothstep(.27,.36,t)*smoothstep(.52,.43,t); float foot=smoothstep(.74,.82,t)*smoothstep(1.,.88,t);
          float tear=c.b*.65+b.b*.45; float strands=smoothstep(.60,.76,tear)*hollow*(.25+.75*up); float edge=smoothstep(.36,.42,t)*smoothstep(.50,.44,t);
          float f=sat(edge*(.55+.7*b.b)+lip*smoothstep(.45,.62,tear)+foot*(.35+1.1*b.b)+strands*.55+smoothstep(.12,.26,t)*smoothstep(.36,.27,t)*smoothstep(.52,.68,tear)*.7);
          float thin=max(hollow*up*up,lip*.8); float back=pow(sat(dot(-V,uSun)*.5+.6),2.);
          Surf s; s.metal=0.; s.N=N; s.ao=mix(1.,.35+.65*up,hollow); vec3 body=mix(uDeep*.75,uShallow*1.35,sat(.10+1.0*thin+.25*lip)); s.alb=mix(body,uFoam,f); s.gloss=mix(220.,12.,f); s.spec=mix(.9,.05,f); s.thin=0.;
          vec3 lit=normalize(uShallow+.02)*max(max(uSunCol.r,uSunCol.g),uSunCol.b); s.glow=(uShallow*(uSunCol*.55*back+uAmbT*.45)+lit*uShallow*.20)*thin*(1.-f)+uFoam*f*(uAmbT*.34+uSunCol*.07);
          put(shade(s,vP),vP); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  begin(): void { this.n = 0; }
  /** `k` runs from 0, still gathering, to 1, at full height. */
  add(z: number, k: number): void { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, this.M.identity().setPosition(0, 0, z)); this.a.setX(this.n++, k); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = true; }
}

/** Fire falling from a bridge of rock into the sea, going dark as it sinks. */
export class Pours {
  readonly mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private n = 0; private M = new THREE.Matrix4();
  constructor(private cap = 10) {
    const g = new THREE.PlaneGeometry(2, 1, 18, 22).translate(0, 0.5, 0); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aK', this.a);
    this.mesh = new THREE.InstancedMesh(g, material({
      side: THREE.DoubleSide,
      vertex: /* glsl */ `in vec4 aK; uniform float uTime; out vec3 vP; out vec2 vU; out float vS; flat out vec4 vK; void main(){ float y=mix(aK.y,aK.z,position.y),x=position.x; float w=aK.x*(1.+.10*sin(y*.8+uTime*2.+aK.w)); vec3 p=vec3(x*w,y,(1.-x*x)*1.1+sin(x*5.+y*.7-uTime*5.)*.16); vec4 q=instanceMatrix*vec4(p,1.); vP=q.xyz; vU=vec2(x*aK.x,y); vS=x; vK=aK; gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragment: /* glsl */ `in vec3 vP; in vec2 vU; in float vS; flat in vec4 vK; uniform sampler2D uWater;
        void main(){ float sp=uTime*(vP.y>0.?1.:.35); float a=texture(uWater,vec2(vU.x*.11+vK.w,vU.y*.030+sp*.42)).b,b=texture(uWater,vec2(vU.x*.29+vK.w*2.,vU.y*.075+sp*.75)).b,c=texture(uWater,vec2(vU.x*.7,vU.y*.05+sp*1.1)).r;
          float edge=1.-abs(vS); if(edge<.10*a+.12*b*b) discard; float sink=smoothstep(.3,vK.y,vP.y); if(vP.y<vK.y+1.6*(a+b)-.6||(vP.y<0.&&b*.6+c*.5<sink*.75)) discard;
          float heat=sat(.30+.95*a*a+.65*b*b-.35*(1.-smoothstep(0.,.35,edge)))*(1.-.62*sink); vec3 hot=mix(vec3(.55,.02,.0),vec3(3.4,.75,.06),smoothstep(.18,.55,heat)); hot=mix(hot,vec3(5.2,2.9,.65),smoothstep(.55,1.,heat)); float crust=smoothstep(.62,.80,1.-b)*(.35+.65*sink); hot=mix(hot,vec3(.09,.035,.04),crust);
          hot+=vec3(2.6,1.5,.7)*smoothstep(.55,.0,abs(vP.y-.1))*.55; put(hot,vP); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  begin(): void { this.n = 0; }
  add(x: number, z: number, half: number, low: number, top: number, seed: number): void { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, this.M.identity().setPosition(x, 0, z)); this.a.setXYZW(this.n++, half, low, top, seed); }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = true; }
}

/** The bow wave a surge pushes ahead of it: a hot cap, and streaks torn back along a cone. */
export class Shock {
  readonly mesh: THREE.Mesh; private k = { value: 0 };
  constructor() {
    const A = 40, Z = 16, p: number[] = [], idx: number[] = []; for (let j = 0; j <= Z; j++) for (let i = 0; i <= A; i++) p.push(i / A, j / Z, 0);
    for (let j = 0; j < Z; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material({
      blend: 'add', side: THREE.DoubleSide, uniforms: { uK: this.k },
      vertex: /* glsl */ `out vec3 vP; out vec2 vU; out vec3 vN; uniform float uK; uniform float uTime; void main(){ float a=position.x*6.28318,v=position.y; float r=(.10+2.15*sqrt(v))*(.75+.35*uK)+.10*sin(a*5.+uTime*30.)*v; vec3 p=vec3(cos(a)*r,sin(a)*r,-2.3+v*v*9.5); vec4 q=modelMatrix*vec4(p,1.); vP=q.xyz; vU=position.xy; vN=normalize(vec3(cos(a),sin(a),-.9+.8*v)); gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragment: /* glsl */ `in vec3 vP; in vec2 vU; in vec3 vN; uniform float uK; uniform sampler2D uWater; void main(){ float v=vU.y; float s=texture(uWater,vec2(vU.x*3.,v*.35-uTime*2.2)).b,t=texture(uWater,vec2(vU.x*7.,v*.2-uTime*3.1)).b; vec3 V=normalize(uCam-vP); float rim=pow(1.-abs(dot(normalize(vN),V)),1.5); float cap=smoothstep(.30,.02,v); float streak=smoothstep(.50,.85,s*.7+t*.55)*smoothstep(0.,.12,v)*pow(1.-v,1.3);
          vec3 c=mix(vec3(1.7,1.25,.45),vec3(.25,1.05,1.5),smoothstep(.05,.55,v)); float d=distance(vP,uCam); oCol=vec4(c*(cap*(.30+rim)*1.1+streak*1.35+rim*.22*(1.-v))*uK*smoothstep(1.,4.5,d),1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 7;
  }
  show(k: number): void { this.k.value = k; this.mesh.visible = k > 0.02; }
}
