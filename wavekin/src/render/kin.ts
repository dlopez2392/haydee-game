import * as THREE from 'three';
import { LAYER, material } from './ctx';

/** Colours of a kin. `mark` glows. `pattern`: 0 stripes, 1 spots, 2 swirls, 3 stars. */
export interface Skin { id: string; name: string; cost: number; back: string; belly: string; mark: string; fin: string; tip: string; iris: string; pattern: number; sheen: number }
export const SKINS: Skin[] = [
  { id: 'coral', name: 'Coralline', cost: 0, back: '#ff4f7b', belly: '#fff0d6', mark: '#ffe45c', fin: '#ff7a4a', tip: '#ffd23f', iris: '#19c8d8', pattern: 0, sheen: 0.25 },
  { id: 'reef', name: 'Reefling', cost: 300, back: '#0fb6c9', belly: '#f3ffe0', mark: '#ff8a3d', fin: '#1f6df0', tip: '#7dffd8', iris: '#ff7a2f', pattern: 1, sheen: 0.3 },
  { id: 'citrus', name: 'Mangolo', cost: 600, back: '#ffb01f', belly: '#fffbe6', mark: '#ff3d6e', fin: '#ff6a1f', tip: '#c6ff3f', iris: '#7a3dff', pattern: 2, sheen: 0.2 },
  { id: 'orchid', name: 'Orchida', cost: 1000, back: '#a33dff', belly: '#ffe3f7', mark: '#3dfff0', fin: '#ff4fc8', tip: '#ffd0f5', iris: '#ffd23f', pattern: 0, sheen: 0.45 },
  { id: 'jade', name: 'Jadefin', cost: 1500, back: '#17b36b', belly: '#eaffd0', mark: '#fff27a', fin: '#0c8f8a', tip: '#a8ff5c', iris: '#ff4f7b', pattern: 1, sheen: 0.4 },
  { id: 'abyss', name: 'Abyssal', cost: 2400, back: '#141a5e', belly: '#4a55d8', mark: '#29f5ff', fin: '#2a2fb0', tip: '#ff3df2', iris: '#29f5ff', pattern: 3, sheen: 0.55 },
  { id: 'pearl', name: 'Nacre', cost: 4000, back: '#f7f1ff', belly: '#ffffff', mark: '#ff9fe0', fin: '#cfe6ff', tip: '#ffc4ec', iris: '#4f7bff', pattern: 2, sheen: 1 },
  { id: 'solar', name: 'Solaris', cost: 7000, back: '#ff7a00', belly: '#fff2b0', mark: '#fff5c0', fin: '#e01f4f', tip: '#ffe800', iris: '#fff06a', pattern: 3, sheen: 0.8 },
];
const lin = (h: string): THREE.Color => new THREE.Color(h);

const VERT = (inst: boolean): string => /* glsl */ `
in vec4 aCol; in vec4 aExt; ${inst ? 'in vec4 aBack; in vec4 aAnim;' : 'uniform vec4 uAnim;'}
out vec3 vP; out vec3 vN; out vec4 vC; out vec3 vO; out float vE; ${inst ? 'out vec3 vBack;' : ''}
void main(){ ${inst ? 'vec4 an=aAnim; vBack=aBack.rgb; mat4 M=modelMatrix*instanceMatrix;' : 'vec4 an=uAnim; mat4 M=modelMatrix;'}
  // an = swim phase, swim strength, side bend, fin spread
  vec3 p=position; vec3 n=normal; float finw=smoothstep(.44,.75,abs(p.x))*step(aExt.x,.5)*step(p.z,.75);
  float reach=max(abs(p.x)-.36,0.); float flap=sin(an.x*.5-reach*1.6)*.30*an.y+an.w; p.y+=flap*reach*finw*1.1; p.z+=max(an.w,0.)*reach*finw*.5; n.x-=sign(p.x)*flap*finw;
  float w=smoothstep(-.9,1.7,p.z); float a=an.x-p.z*2.5; p.y+=sin(a)*w*w*.34*an.y; n.z+=cos(a)*w*.55*an.y; p.x+=an.z*(p.z+.4)*(p.z+.4)*.16*sign(p.z+.4);
  if(p.y>.3&&aCol.b>.01) p.x+=sin(an.x*.7+p.z*3.)*(p.y-.3)*.14;
  vec4 q=M*vec4(p,1.); vP=q.xyz; vN=mat3(M)*n; vC=aCol; vO=position; vE=aExt.x; gl_Position=projectionMatrix*viewMatrix*q; }`;

const FRAG = (inst: boolean): string => /* glsl */ `
in vec3 vP; in vec3 vN; in vec4 vC; in vec3 vO; in float vE; ${inst ? 'in vec3 vBack;' : ''}
uniform vec3 uBack; uniform vec3 uBelly; uniform vec3 uMark; uniform vec3 uFin; uniform vec3 uTip; uniform vec3 uIris; uniform float uPat; uniform float uSheen; uniform float uBlink; uniform float uFlash; uniform float uGold; uniform float uRush;
float star(vec2 p){ float a=atan(p.y,p.x),r=length(p); return smoothstep(.02,-.02,r-(.55+.45*cos(a*5.))*.42); }
float pattern(vec3 o){ float back=smoothstep(-.02,.16,o.y); float z=o.z;
  if(uPat<.5){ float s=sin(z*13.+abs(o.x)*7.); return smoothstep(.35,.62,s)*smoothstep(-.75,-.45,z)*smoothstep(1.1,.6,z)*back; }
  if(uPat<1.5){ vec2 q=vec2(abs(o.x)*5.2,z*5.2); q.x+=step(1.,mod(floor(q.y),2.))*.5; vec2 f=fract(q)-.5; float r=.20+.14*hash(floor(q)); return smoothstep(r+.05,r-.05,length(f))*back*smoothstep(-.95,-.6,z)*smoothstep(1.1,.8,z); }
  if(uPat<2.5){ float s=sin(z*7.+sin(o.x*9.+z*5.)*1.9)*cos(o.x*8.-z*3.); return smoothstep(.42,.60,s)*back; }
  vec2 q=vec2(abs(o.x)*3.3,z*3.3); vec2 c=floor(q); vec2 f=fract(q)-.5; float h=hash(c+3.); return h>.25?star(f*(1.5+h)*1.3)*back*smoothstep(1.2,.9,z):0.; }
void main(){ vec3 N=normalize(gl_FrontFacing?vN:-vN); vec3 V=normalize(uCam-vP); Surf s; s.ao=vC.a; s.thin=0.; s.glow=vec3(0.); s.spec=.55; s.gloss=70.; s.N=N;
  vec3 back=${inst ? 'vBack' : 'uBack'};
  if(vE>.5){ vec3 l=normalize(vC.rgb*2.-1.); vec3 g=normalize(vec3(sign(vO.x)*.72,.10,-.72)); float d=dot(l,g); vec3 side=normalize(cross(g,vec3(0.,1.,0.))); vec2 e=vec2(dot(l,side),l.y);
    vec3 c=mix(vec3(.96),vec3(1.),d); c=mix(c,uIris*(.55+.9*sat(.6-e.y)),smoothstep(.60,.64,d)); c=mix(c,vec3(.012,.012,.04),smoothstep(.80,.84,d)); float hi=smoothstep(.26,.20,length(e-vec2(-.20*sign(vO.x),.30)))+.8*smoothstep(.13,.09,length(e-vec2(.22*sign(vO.x),-.18)));
    float lid=step(.92-uBlink*2.,abs(l.y)); s.alb=mix(c,back,lid); s.gloss=220.; s.spec=.9*(1.-lid); s.ao=max(s.ao,.7); s.glow=(vec3(hi*1.2)+c*.16)*(1.-lid)*step(.2,d); }
  else { float fin=smoothstep(.02,.20,vC.b); vec3 bodyc=mix(back,uBelly,smoothstep(.25,.75,vC.r+.18*sin(vO.z*9.)*.3)); float m=pattern(vO)*(1.-fin);
    float cheek=smoothstep(.16,.04,distance(vec3(abs(vO.x),vO.yz),vec3(.40,-.06,-.80))); bodyc=mix(bodyc,vec3(1.,.28,.36),cheek*.55);
    float mouth=smoothstep(.016,.006,abs(vO.y+.13-abs(vO.x)*.30*step(.0,.34-abs(vO.x))))*step(vO.z,-.88)*step(abs(vO.x),.30); bodyc*=1.-.75*mouth;
    vec3 finc=mix(uFin,uTip,smoothstep(.25,1.,vC.b)); float rib=.80+.20*sin(vC.b*46.); finc*=mix(1.,rib,.7);
    s.alb=mix(bodyc,finc,fin); s.alb=mix(s.alb,uMark,m*.85); s.thin=fin*.95; s.glow=s.alb*.13*(uAmbT+uSunCol*.35)+uMark*m*.45+uTip*fin*pow(vC.b,3.)*.40;
    float f=1.-sat(dot(N,V)); vec3 ir=.5+.5*cos(6.283*(f*.9+vO.z*.35+vec3(0.,.33,.67))); s.alb=mix(s.alb,s.alb*(.55+ir),uSheen*.6); s.glow+=ir*pow(f,2.2)*uSheen*.38*(uAmbT+uSunCol*.10);
    if(uGold>0.){ vec3 rb=.5+.5*cos(6.283*(vO.z*.5+uTime*1.4+f*.5+vec3(0.,.33,.67))); s.alb=mix(s.alb,rb,uGold*.55); s.glow+=rb*uGold*(.35+1.1*pow(f,1.5)); } }
  vec3 c=shade(s,vP); c=mix(c,vec3(1.6,.25,.2),uFlash); put(c,vP); }`;

function skinUniforms(): Record<string, THREE.IUniform> {
  return {
    uBack: { value: lin('#fff') }, uBelly: { value: lin('#fff') }, uMark: { value: lin('#fff') }, uFin: { value: lin('#fff') }, uTip: { value: lin('#fff') }, uIris: { value: lin('#fff') },
    uPat: { value: 0 }, uSheen: { value: 0 }, uBlink: { value: 0 }, uFlash: { value: 0 }, uGold: { value: 0 },
  };
}

/** The player's kin. */
export class Hero {
  readonly mesh: THREE.Mesh;
  readonly u = { ...skinUniforms(), uAnim: { value: new THREE.Vector4() } } as Record<string, THREE.IUniform>;
  constructor(geo: THREE.BufferGeometry) {
    this.mesh = new THREE.Mesh(geo, material({ vertex: VERT(false), fragment: FRAG(false), uniforms: this.u, side: THREE.DoubleSide }));
    this.mesh.layers.enable(LAYER.shadow);
    this.mesh.frustumCulled = false;
  }
  wear(s: Skin): void {
    (this.u['uBack']!.value as THREE.Color).set(s.back); (this.u['uBelly']!.value as THREE.Color).set(s.belly); (this.u['uMark']!.value as THREE.Color).set(s.mark);
    (this.u['uFin']!.value as THREE.Color).set(s.fin); (this.u['uTip']!.value as THREE.Color).set(s.tip); (this.u['uIris']!.value as THREE.Color).set(s.iris);
    this.u['uPat']!.value = s.pattern; this.u['uSheen']!.value = s.sheen;
  }
}

/** Baby kin: the pod that follows you, and the ones waiting in bubbles. */
export const BABY_COLOURS = ['#22d3ee', '#ffd23f', '#a3e635', '#c084fc', '#fb923c', '#f472b6', '#34d399', '#60a5fa', '#facc15', '#f87171', '#2dd4bf', '#e879f9'].map((c) => new THREE.Color(c));
export class Pod {
  readonly mesh: THREE.InstancedMesh;
  readonly u = skinUniforms();
  private back: THREE.InstancedBufferAttribute;
  private anim: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(geo: THREE.BufferGeometry, private cap = 24) {
    const g = geo.clone();
    this.back = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('aBack', this.back); g.setAttribute('aAnim', this.anim);
    this.mesh = new THREE.InstancedMesh(g, material({ vertex: VERT(true), fragment: FRAG(true), uniforms: this.u, side: THREE.DoubleSide }), cap);
    this.mesh.frustumCulled = false; this.mesh.layers.enable(LAYER.shadow);
    (this.u['uBelly']!.value as THREE.Color).set('#fff6e0'); (this.u['uMark']!.value as THREE.Color).set('#ffffff'); (this.u['uFin']!.value as THREE.Color).set('#ff8fc0'); (this.u['uTip']!.value as THREE.Color).set('#fff2a0'); (this.u['uIris']!.value as THREE.Color).set('#4a3aff');
    this.u['uPat']!.value = 1; this.u['uSheen']!.value = 0.3;
  }
  begin(): void { this.n = 0; }
  add(m: THREE.Matrix4, colour: number, phase: number, strength: number, bend: number, fin: number): void {
    if (this.n >= this.cap) return;
    const c = BABY_COLOURS[Math.abs(colour) % BABY_COLOURS.length]!;
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, this.n * 16);
    this.back.setXYZW(this.n, c.r, c.g, c.b, 1); this.anim.setXYZW(this.n++, phase, strength, bend, fin);
  }
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.back.needsUpdate = this.anim.needsUpdate = true; }
}
