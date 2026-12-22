import * as THREE from 'three';
import type { Item } from '../core/course';
import { LAYER, material } from './ctx';

/** Points across the ribbon, points along it for each step, and how wide it is to either side. */
const ACROSS = 9, SUB = 3, STEP = 3.2, RINGS = 600, WIDE = 1.75;

/** Slipstreams: shallow troughs of fast water, a river within the sea, running just under the line to follow. They are built once, when the way ahead changes, and all the motion is in the shader. */
export class Streams {
  readonly mesh: THREE.Mesh; private key = ''; private own = { uAt: { value: 0 }, uRide: { value: 0 } };
  private pos = new THREE.BufferAttribute(new Float32Array(RINGS * ACROSS * 3), 3); private nor = new THREE.BufferAttribute(new Float32Array(RINGS * ACROSS * 3), 3); private way = new THREE.BufferAttribute(new Float32Array(RINGS * ACROSS * 3), 3);
  private index = new THREE.BufferAttribute(new Uint16Array(RINGS * ACROSS * 6), 1);
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('aWay', this.way); g.setIndex(this.index);
    const m = material({
      blend: 'alpha', side: THREE.DoubleSide, uniforms: this.own,
      vertex: /* glsl */ `in vec3 aWay; uniform float uTime; out vec3 vP; out vec3 vW; void main(){ vec3 p=position+normal*(.10*sin(aWay.x*.8-uTime*6.+aWay.y*2.)); vP=p; vW=aWay; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragment: /* glsl */ `in vec3 vP; in vec3 vW; uniform sampler2D uWater; uniform float uSide,uAt,uRide;
        void main(){ if(uSide*vP.y<0.) discard; float d=distance(vP,uCam),ahead=-vP.z-uAt,x=abs(vW.y);
          float w=fwidth(x)*1.2+.001; float bank=smoothstep(.80-w,.88,x)*smoothstep(1.,.96-min(w,.05),x);
          float beat=fract((vW.x+x*2.1)*.13-uTime*1.7); float dart=smoothstep(.62,.70,beat)*smoothstep(1.,.90,beat)*smoothstep(.74,.60,x)*smoothstep(150.,60.,d);
          float run=vW.x-uTime*22.; float a=texture(uWater,vec2(vW.y*.32,run*.020)).b,b=texture(uWater,vec2(vW.y*.8+.4,run*.034)).b; float streak=smoothstep(.55,.9,a*.6+b*.55);
          float lit=uRide*smoothstep(60.,6.,abs(ahead-6.)); float k=.20+bank*.8+dart*.62+streak*.30;
          float hot=sat(bank*.7+dart*.8+streak*.4); vec3 cold=mix(vec3(.04,.62,.95),vec3(1.05,1.9,1.8),hot),warm=mix(vec3(1.5,.45,.10),vec3(2.7,2.,.8),hot); vec3 c=mix(cold,warm,lit*.9); if(vP.y>0.) c*=.6+.25*uAmbT;
          float al=sat(k)*vW.z*smoothstep(190.,110.,d)*smoothstep(-4.5,1.5,ahead); if(al<.012) discard; oCol=vec4(mix(medium(c,vP),c*exp(-uAbsorb*d*.18),.8),al); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER.clear); this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  reset(): void { this.key = ''; this.mesh.visible = false; }

  /** Shows the streams within sight of s; `riding` is 0 to 1. */
  update(items: readonly Item[], s: number, riding: number): void {
    this.own.uAt.value = s; this.own.uRide.value = riding;
    const near = items.filter((i) => i.kind === 'flow' && i.s > s - 90 && i.s < s + 330), runs = new Map<number, Item[]>();
    for (const i of near) if (i.nth === 0 || runs.has(i.run!)) { const l = runs.get(i.run!); if (l) l.push(i); else runs.set(i.run!, [i]); }
    // only whole ones: a stream comes into view long before it can be seen, and stays until its end is behind you
    for (const [id, l] of runs) if (l.length < l[0]!.of!) runs.delete(id);
    for (const i of near) if (!runs.has(i.run!) && i.s < s + 20) { const l = items.filter((q) => q.kind === 'flow' && q.run === i.run); if (l.length === i.of) runs.set(i.run!, l); }
    const key = [...runs.keys()].sort((a, b) => a - b).join(); if (key !== this.key) { this.key = key; this.build([...runs.values()]); }
    this.mesh.visible = runs.size > 0;
  }

  private build(runs: Item[][]): void {
    let ring = 0, tri = 0; const P = new THREE.Vector3(), T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    for (const l of runs) {
      const c = new THREE.CatmullRomCurve3(l.map((i) => new THREE.Vector3(i.x, i.y, -i.s)), false, 'catmullrom', 0.5), n = Math.min((l.length - 1) * SUB, RINGS - ring - 1); if (n < 4) break;
      for (let k = 0; k <= n; k++) {
        const u = k / n, at = (ring + k) * ACROSS, wide = WIDE * Math.min(1, 0.3 + u * 7) * Math.min(1, 0.3 + (1 - u) * 7), ends = Math.min(1, u * 12) * Math.min(1, (1 - u) * 9);
        c.getPoint(u, P); c.getTangent(u, T); X.set(-T.z, 0, T.x).normalize(); Y.crossVectors(X, T);
        for (let q = 0; q < ACROSS; q++) {
          const v = (q / (ACROSS - 1)) * 2 - 1, o = at + q, drop = -0.95 + 0.62 * v * v;
          this.pos.setXYZ(o, P.x + X.x * v * wide + Y.x * drop, P.y + X.y * v * wide + Y.y * drop, P.z + X.z * v * wide + Y.z * drop); this.nor.setXYZ(o, Y.x, Y.y, Y.z); this.way.setXYZ(o, u * l.length * STEP, v, ends);
          if (k < n && q < ACROSS - 1) for (const i of [o, o + 1, o + ACROSS, o + 1, o + ACROSS + 1, o + ACROSS]) this.index.setX(tri++, i);
        }
      }
      ring += n + 1;
    }
    this.mesh.geometry.setDrawRange(0, tri); this.pos.needsUpdate = this.nor.needsUpdate = this.way.needsUpdate = this.index.needsUpdate = true;
  }
}
