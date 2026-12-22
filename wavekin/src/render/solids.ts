import * as THREE from 'three';
import { LAYER, U, material } from './ctx';

export type Anim = 'none' | 'plant' | 'palm' | 'fish' | 'gull' | 'whale' | 'jelly' | 'mane';
export interface Look { anim?: Anim; bump?: number; gloss?: number; spec?: number; thin?: number; glow?: number; irid?: number; emit?: number; shadow?: boolean; melt?: boolean; blend?: 'none' | 'alpha' | 'add'; doubleSide?: boolean }

const ANIM: Record<Anim, string> = {
  none: '',
  plant: `float k=aExt.x; vec3 o=(M*vec4(0.,0.,0.,1.)).xyz; float a=uTime*1.1+o.x*.35+o.z*.21; p.x+=(sin(a+p.y*.55)+.4*sin(a*2.3+p.y*1.3))*k*.75; p.z+=cos(a*.8+p.y*.5)*k*.55;`,
  palm: `float k=aExt.x; float a=uTime*1.7+position.x*.3+position.z*.23; p.x+=sin(a+p.y*.3)*k*.22; p.y+=sin(a*1.4+p.x)*k*.16;`,
  fish: `float ph=aTint.w*40.+uTime*(9.+aTint.w*4.); p.x+=sin(p.z*4.5-ph)*.16*aExt.x;`,
  gull: `p.y+=sin(uTime*(5.+aTint.w*2.)+aTint.w*30.)*aExt.x*aExt.x*.42;`,
  whale: `p.y+=sin(p.z*.30-uTime*1.25)*aExt.x*1.7;`,
  mane: `float k=aExt.x; p.y+=sin(uTime*3.-p.z*.7+p.x*.5)*k*.55; p.x+=cos(uTime*2.3-p.z*.6)*k*.45;`,
  jelly: `float ph=uTime*2.3+aTint.w*30.; float q=sin(ph)*.5+.5; float e=smoothstep(.9,-.15,p.y); p.xz*=1.+(q-.5)*.26*e; p.y*=1.-(q-.5)*.12; p.x+=sin(ph*.8+p.y*2.4)*aExt.x*.30; p.z+=cos(ph*.7+p.y*2.1)*aExt.x*.30;`,
};

/** One model drawn many times. Fill it each frame with begin(), add(), end(). */
export class Batch {
  /** The few copies beside the camera, drawn with a shader that dissolves them before they can fill the lens. */
  private near?: Batch;
  readonly mesh: THREE.InstancedMesh;
  private tint: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(geo: THREE.BufferGeometry, readonly capacity: number, look: Look = {}) {
    const g = geo.clone();
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tint.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTint', this.tint);
    const { anim = 'none', bump = 0, gloss = 24, spec = 0.12, thin = 0, glow = 1, irid = 0, emit = 0 } = look;
    const mat = material({
      side: look.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      blend: look.blend,
      defines: { BUMP: bump.toFixed(3), GLOSS: gloss.toFixed(1), SPEC: spec.toFixed(3), THIN: thin.toFixed(3), GLOW: glow.toFixed(3), IRID: irid.toFixed(3), EMIT: emit.toFixed(3), ...(look.blend ? { CLEAR: 1 } : {}), ...(look.melt ? { MELT: 1 } : {}) },
      vertex: /* glsl */ `in vec4 aCol; in vec4 aExt; in vec4 aTint; uniform float uTime; out vec3 vP; out vec3 vN; out vec4 vC; out vec3 vO; out vec4 vT; out float vG;
        void main(){ mat4 M=modelMatrix*instanceMatrix; vec3 p=position; ${ANIM[anim]}
          vec4 w=M*vec4(p,1.); vP=w.xyz; vN=mat3(M)*normal; vC=aCol; vG=aExt.y; vT=aTint; vO=position*length(M[1].xyz)+M[3].xyz*.37; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vN; in vec4 vC; in vec3 vO; in vec4 vT; in float vG; uniform sampler2D uWater; uniform float uSide; uniform float uRush;
        float tri(vec3 q,vec3 w){ return texture(uWater,q.zy).b*w.x+texture(uWater,q.xz).b*w.y+texture(uWater,q.xy).b*w.z; }
        float tri2(vec3 q,vec3 w){ return texture(uWater,q.zy).r*w.x+texture(uWater,q.xz).r*w.y+texture(uWater,q.xy).r*w.z; }
        void main(){
          #ifdef CLEAR
          if(uSide*vP.y<0.) discard;
          #endif
          #ifdef MELT
          if(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))>smoothstep(4.5,7.8,distance(vP,uCam))) discard;
          #endif
          vec3 N=normalize(gl_FrontFacing?vN:-vN); vec3 alb=pow(vC.rgb,vec3(2.2))*vT.rgb; float ao=vC.a;
          if(BUMP>0.){ vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z; float t=tri(vO*.21,w)*.6+tri2(vO*.75,w)*.8; float dst=distance(vP,uCam);
            vec3 dx=dFdx(vP),dy=dFdy(vP); vec3 r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 gr=sign(det)*(dFdx(t)*r1+dFdy(t)*r2); N=normalize(abs(det)*N-gr*BUMP*.30*exp(-dst*.02)); alb*=.72+.42*t; ao*=.75+.3*t; }
          Surf s; s.alb=alb; s.N=N; s.ao=ao; s.gloss=GLOSS; s.spec=SPEC; s.thin=THIN; s.glow=alb*(vG*GLOW*vT.a+EMIT);
          vec3 V=normalize(uCam-vP);
          if(IRID>0.){ float f=1.-sat(dot(N,V)); vec3 ir=.5+.5*cos(6.283*(f*1.1+vec3(0.,.33,.67))+vP.x*.6); s.alb=mix(s.alb,s.alb*(.4+1.3*ir),IRID); s.glow+=alb*ir*pow(f,1.5)*IRID*.55; }
          if(EMIT>0.){ s.alb*=mix(.30,1.15,N.y*.5+.5); vec3 hd=normalize(vec3(-.42,.62,0.)+V*.75); s.glow+=vec3(1.,.96,.82)*(smoothstep(.955,.985,dot(N,hd))*1.5+pow(1.-sat(dot(N,V)),3.)*EMIT*2.2); }
          #ifdef CLEAR
          float f=pow(1.-sat(abs(dot(N,V))),1.6); vec3 c=shade(s,vP); vec3 m=medium(c,vP); oCol=vec4(m,sat(.22+vG*.65+f*.7));
          #else
          if(EMIT>0.){ vec3 c=shade(s,vP); oCol=vec4(mix(c,medium(c,vP),.55),distance(vP,uCam)); } else put(shade(s,vP),vP);
          #endif
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    if (look.blend) this.mesh.layers.set(LAYER.clear);
    else if (look.shadow) this.mesh.layers.enable(LAYER.shadow);
    if (!look.blend && !look.melt) { this.near = new Batch(geo, Math.min(capacity, 16), { ...look, melt: true }); this.mesh.add(this.near.mesh); }
  }
  begin(): void { this.n = 0; this.near?.begin(); }
  add(m: THREE.Matrix4, r = 1, g = 1, b = 1, w = 1): void {
    if (this.near && this.near.n < this.near.capacity && Math.abs(m.elements[14]! - U.uCam.value.z) < 12) { this.near.add(m, r, g, b, w); return; }
    if (this.n >= this.capacity) return;
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, this.n * 16);
    this.tint.setXYZW(this.n++, r, g, b, w);
  }
  end(): void {
    this.mesh.count = this.n;
    this.near?.end(); this.mesh.visible = this.n > 0 || !!this.near?.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
  }
}
