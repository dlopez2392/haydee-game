import * as THREE from 'three';
import { LAYER, material } from './ctx';

export const enum P { drop, bubble, spark, star, mist }

/** Pooled billboards: spray, bubbles, sparks, stars and mist. */
export class Particles {
  readonly mesh: THREE.Mesh;
  private n: number;
  private pos: Float32Array; private vel: Float32Array; private col: Float32Array; private life: Float32Array; // life: age, span, size, kind
  private next = 0;
  private live: Uint8Array;
  private g: THREE.InstancedBufferGeometry;
  private aPos: THREE.InstancedBufferAttribute; private aVel: THREE.InstancedBufferAttribute; private aCol: THREE.InstancedBufferAttribute; private aLife: THREE.InstancedBufferAttribute;
  constructor(cap = 700) {
    this.n = cap;
    this.pos = new Float32Array(cap * 3); this.vel = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.life = new Float32Array(cap * 4); this.live = new Uint8Array(cap);
    const g = (this.g = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (a: Float32Array, k: number): THREE.InstancedBufferAttribute => { const b = new THREE.InstancedBufferAttribute(new Float32Array(a.length), k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    g.setAttribute('aPos', (this.aPos = mk(this.pos, 3))); g.setAttribute('aVel', (this.aVel = mk(this.vel, 3))); g.setAttribute('aCol', (this.aCol = mk(this.col, 3))); g.setAttribute('aLife', (this.aLife = mk(this.life, 4)));
    const m = material({
      blend: 'alpha', side: THREE.DoubleSide,
      vertex: /* glsl */ `in vec3 aPos; in vec3 aVel; in vec3 aCol; in vec4 aLife; out vec2 vU; out vec3 vC; out vec4 vL; out vec3 vP;
        void main(){ vU=position.xy; vC=aCol; vL=aLife; float t=aLife.x/aLife.y; float k=aLife.w; float sz=aLife.z*(k<.5?1.-t*.5:k<1.5?min(1.,t*8.):k<2.5?1.-t:k<3.5?sin(min(1.,t*1.15)*3.1416):.4+t*1.6);
          vP=wend(aPos); vec4 v=viewMatrix*vec4(vP,1.); vec3 vv=mat3(viewMatrix)*aVel; vec2 d=vv.xy; float sp=length(d); vec2 ax=sp>.01?d/sp:vec2(0.,1.); float st=(k<.5||(k>1.5&&k<2.5))?1.+min(sp*.10,3.5):1.;
          float a=k>2.5&&k<3.5?t*3.:0.; vec2 c=position.xy; if(st>1.) c=ax*c.y*st+vec2(-ax.y,ax.x)*c.x; else c=mat2(cos(a),sin(a),-sin(a),cos(a))*c;
          if(k<3.5) sz=min(sz,max(.0,-v.z)*(k>2.5?.085:.06)); v.xy+=c*sz; gl_Position=projectionMatrix*v; }`,
      fragment: /* glsl */ `in vec2 vU; in vec3 vC; in vec4 vL; in vec3 vP; uniform float uSide;
        void main(){ if(uSide*vP.y<0.) discard; float r=length(vU),k=vL.w,t=vL.x/vL.y; float a; vec3 c=vC;
          if(k<.5){ a=smoothstep(1.,.45,r)*.9; c=vC*(uSunCol*.55+uAmbT)+uSunCol*pow(sat(1.-length(vU-vec2(-.25,.3))*1.6),3.)*1.5; a*=1.-t*t; }
          else if(k<1.5){ float rim=smoothstep(.62,.92,r)*smoothstep(1.,.93,r); float hi=smoothstep(.26,.1,length(vU-vec2(-.4,.42))); a=sat(rim*.75+hi+.07*step(r,.95)); c=mix(uShallow*1.6,vec3(1.),.4+hi)*(uSunCol*.35+uAmbT*.9); a*=smoothstep(1.,.8,t); }
          else if(k<2.5){ a=pow(sat(1.-r),1.7); c=vC*2.6; }
          else if(k<3.5){ vec2 q=abs(vU); a=sat(.045/(q.x*q.y+.022)-.42)*smoothstep(1.,.3,r); c=mix(vC,vec3(1.),.45)*2.6; }
          else { a=pow(sat(1.-r),1.5)*.34*(1.-t); c=vC*(uSunCol*.4+uAmbT); }
          a*=smoothstep(1.2,4.5,distance(vP,uCam)); if(a<.01) discard; oCol=vec4(k>1.5&&k<3.5?mix(c,medium(c,vP),.35):medium(c,vP),a); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 5;
  }
  emit(kind: P, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, span: number, r = 1, g = 1, b = 1): void {
    const i = this.next; this.next = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.col.set([r, g, b], i * 3); this.life.set([0, span, size, kind], i * 4); this.live[i] = 1;
  }
  update(dt: number): void {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.live[i]) continue;
      const a = i * 3, l = i * 4, kind = this.life[l + 3]!;
      if ((this.life[l]! += dt) >= this.life[l + 1]!) { this.live[i] = 0; continue; }
      if (kind === P.drop) { this.vel[a + 1]! -= 20 * dt; if (this.pos[a + 1]! < -0.1 && this.vel[a + 1]! < 0) { this.live[i] = 0; continue; } }
      else if (kind === P.bubble) { this.vel[a + 1]! += (3.2 - this.vel[a + 1]!) * dt * 2; this.vel[a]! *= 1 - dt * 1.6; this.vel[a + 2]! *= 1 - dt * 1.6; this.pos[a]! += Math.sin(this.life[l]! * 7 + i) * dt * 0.5; if (this.pos[a + 1]! > -0.05) { this.live[i] = 0; continue; } }
      else { const k = 1 - dt * (kind === P.mist ? 1.2 : 2.2); this.vel[a]! *= k; this.vel[a + 1]! *= k; this.vel[a + 2]! *= k; }
      for (let k = 0; k < 3; k++) this.pos[a + k]! += this.vel[a + k]! * dt;
      for (let k = 0; k < 3; k++) { this.aPos.array[w * 3 + k] = this.pos[a + k]!; this.aVel.array[w * 3 + k] = this.vel[a + k]!; this.aCol.array[w * 3 + k] = this.col[a + k]!; }
      for (let k = 0; k < 4; k++) this.aLife.array[w * 4 + k] = this.life[l + k]!;
      w++;
    }
    this.g.instanceCount = w; this.mesh.visible = w > 0;
    for (const b of [this.aPos, this.aVel, this.aCol, this.aLife]) { b.clearUpdateRanges(); b.addUpdateRange(0, w * b.itemSize); b.needsUpdate = true; }
  }
  clear(): void { this.live.fill(0); }
}

/** Light ribbons streaming from the fin tips and tail. */
export class Trails {
  readonly mesh: THREE.Mesh;
  private hist: THREE.Vector3[][];
  private width: number[][];
  private pos: THREE.BufferAttribute; private dat: THREE.BufferAttribute;
  constructor(private lines = 3, private len = 34) {
    this.hist = Array.from({ length: lines }, () => Array.from({ length: len }, () => new THREE.Vector3())); this.width = this.hist.map((h) => h.map(() => 0));
    const n = lines * len * 2, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.dat = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    for (let l = 0; l < lines; l++) for (let i = 0; i < len - 1; i++) { const a = (l * len + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', this.pos); g.setAttribute('aDat', this.dat); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material({
      blend: 'add', side: THREE.DoubleSide, uniforms: { uTint: { value: new THREE.Color('#9ff') } },
      vertex: /* glsl */ `in vec4 aDat; out vec4 vD; out vec3 vP; void main(){ vD=aDat; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragment: /* glsl */ `in vec4 vD; in vec3 vP; uniform vec3 uTint; uniform float uRush; uniform float uSide; void main(){ if(uSide*vP.y<0.) discard; float e=1.-abs(vD.x*2.-1.); float a=pow(e,1.2)*pow(1.-vD.y,1.4)*vD.z*smoothstep(3.,8.,distance(vP,uCam)); vec3 rb=.5+.5*cos(6.283*(vD.y*1.6-uTime*1.5+vD.w*.33+vec3(0.,.33,.67)));
        vec3 c=mix(uTint*(uAmbT*.8+uSunCol*.16),rb*1.9,uRush); vec3 T=exp(-uAbsorb*distance(vP,uCam)*underFrac(vP)); oCol=vec4(c*a*T,1.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 4;
  }
  reset(): void { for (const w of this.width) w.fill(0); }
  /** Pushes new heads. Width 0 leaves a gap. */
  push(heads: THREE.Vector3[], widths: number[], cam: THREE.Vector3, dz: number): void {
    const d = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
    for (let l = 0; l < this.lines; l++) {
      const h = this.hist[l]!, w = this.width[l]!;
      h.unshift(h.pop()!.copy(heads[l]!)); w.unshift(widths[l]!); w.pop();
      for (let i = 0; i < this.len; i++) {
        const p = h[i]!, q = h[Math.min(this.len - 1, i + 1)]!, o = h[Math.max(0, i - 1)]!;
        d.subVectors(o, q); v.subVectors(p, cam); s.crossVectors(d, v).normalize().multiplyScalar(w[i]! * (0.5 + (i / this.len) * 1.2));
        if (!Number.isFinite(s.x) || w[i]! === 0) s.set(0, 0, 0);
        const k = (l * this.len + i) * 2, a = w[i]! > 0 && (w[i + 1] ?? 0) > 0 ? 1 : 0;
        this.pos.setXYZ(k, p.x - s.x, p.y - s.y, p.z - s.z); this.pos.setXYZ(k + 1, p.x + s.x, p.y + s.y, p.z + s.z);
        this.dat.setXYZW(k, 0, i / this.len, a, l); this.dat.setXYZW(k + 1, 1, i / this.len, a, l);
      }
    }
    void dz; this.pos.needsUpdate = this.dat.needsUpdate = true;
  }
}

/** Crown-shaped sheets of water thrown up on entry and exit. */
export class Splashes {
  readonly mesh: THREE.InstancedMesh;
  private a: THREE.InstancedBufferAttribute;
  private born: number[]; private next = 0;
  constructor(private cap = 8) {
    const R = 36, H = 7, p: number[] = [], idx: number[] = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= R; i++) p.push(i / R, j / H, 0);
    for (let j = 0; j < H; j++) for (let i = 0; i < R; i++) { const a = j * (R + 1) + i; idx.push(a, a + 1, a + R + 1, a + 1, a + R + 2, a + R + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aS', this.a); this.born = Array(cap).fill(-99);
    this.mesh = new THREE.InstancedMesh(g, material({
      blend: 'alpha', side: THREE.DoubleSide,
      vertex: /* glsl */ `in vec4 aS; uniform float uTime; out vec3 vP; out vec3 vU; out vec3 vN; void main(){ float t=clamp((uTime-aS.z)/.95,0.,1.); float a=position.x*6.28318,v=position.y; float j=sin(a*7.+aS.x*3.)*.5+sin(a*13.+aS.y)*.3+sin(a*3.)*.3; float hgt=aS.w*(4.*t*(1.05-t))*(1.75+.6*j); float r=aS.w*(.35+2.3*sqrt(t)+v*v*(.9+1.1*t)*(1.+.2*j));
          vec3 p=vec3(aS.x+cos(a)*r,v*hgt-.15,aS.y+sin(a)*r-t*2.*aS.w); p=wend(p); vP=p; vU=vec3(position.xy,t); vN=vec3(cos(a),.5,sin(a)); gl_Position=t>=1.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vU; in vec3 vN; uniform sampler2D uWater; uniform float uSide; void main(){ if(uSide*vP.y<0.) discard; float t=vU.z; float n=texture(uWater,vec2(vU.x*2.,vU.y*.45-t*.5)).b, m=texture(uWater,vec2(vU.x*5.,vU.y*.9-t*.9)).b; float w=n*.6+m*.5; float er=smoothstep(t*.85+vU.y*.35,t*.85+vU.y*.35+.30,w+.40); float a=er*(1.-t)*smoothstep(0.,.08,t)*.70*smoothstep(3.,9.,distance(vP,uCam));
          if(a<.01) discard; vec3 V=normalize(uCam-vP); float back=pow(sat(dot(-V,uSun)*.5+.5),3.); vec3 c=mix(uShallow*(uAmbT+uSunCol*.35),vec3(.95)*(uAmbT*.8+uSunCol*.38),sat(w*1.3+vU.y*.3))+uSunCol*back*.35; oCol=vec4(medium(c,vP),a); }`,
    }), cap);
    this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 6;
  }
  add(x: number, z: number, time: number, size: number): void { const i = this.next; this.next = (i + 1) % this.cap; this.a.setXYZW(i, x, z, time, size); this.a.needsUpdate = true; this.born[i] = time; }
}

/** Soap bubbles around waiting babies. */
export function bubbleMaterial(): THREE.ShaderMaterial {
  return material({
    blend: 'alpha',
    vertex: /* glsl */ `out vec3 vP; out vec3 vN; uniform float uTime; void main(){ mat4 M=modelMatrix*instanceMatrix; vec3 p=position; p*=1.+.035*sin(uTime*3.+p.y*4.+M[3].z); vec4 w=M*vec4(p,1.); vP=w.xyz; vN=mat3(M)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragment: /* glsl */ `in vec3 vP; in vec3 vN; uniform float uSide; void main(){ if(uSide*vP.y<0.) discard; vec3 N=normalize(vN),V=normalize(uCam-vP); float f=1.-sat(dot(N,V)); vec3 ir=.5+.5*cos(6.283*(f*1.6+N.y*.4+uTime*.12+vec3(0.,.33,.67))); vec3 R=reflect(-V,N); vec3 c=ir*(uAmbT+uSunCol*.25)*1.25+(vP.y>0.?skyTex(normalize(vec3(R.x,abs(R.y),R.z)),3.)*.4:vec3(0.)); float hi=pow(sat(dot(R,uSun)),60.)+pow(sat(dot(N,normalize(vec3(-.45,.6,.65)))),40.); c+=hi*uSunCol*1.6; float a=sat(.10+pow(f,2.)*.85+hi); oCol=vec4(medium(c,vP),a); }`,
  });
}
