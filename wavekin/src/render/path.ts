import * as THREE from 'three';

/**
 * The way winds. The game itself is played on a straight lane; everything is then drawn moved aside by as much as a
 * winding course would have carried it by then. Close to you the lane stays straight, so what you aim at is where it looks.
 *
 * The course runs along x = a1 sin(k1 s + p1) + a2 sin(k2 s + p2). Seen from s, a point d metres on lies aside by how far
 * the course has moved there, less how far you would have gone by swimming straight on. The sky turns by the same heading.
 */
const NEAR = 9, FULL = 72;
export const PATH_U = { uPath: { value: new THREE.Vector4() }, uPathP: { value: new THREE.Vector4() } }; // a1 k1 a2 k2; two phases, heading, where you are

/** For vertex and fragment shaders alike. */
export const BEND = /* glsl */ `
uniform vec4 uPath; uniform vec4 uPathP;
float aside(float z){ float d=uPathP.w-z; if(d<${NEAR.toFixed(1)}) return 0.; return smoothstep(${NEAR.toFixed(1)},${FULL.toFixed(1)},d)*(uPath.x*(sin(uPathP.x+uPath.y*d)-sin(uPathP.x))+uPath.z*(sin(uPathP.y+uPath.w*d)-sin(uPathP.y))-uPathP.z*d); }
vec3 wend(vec3 p){ p.x+=aside(p.z); return p; }
vec3 laid(vec3 p){ p.x-=aside(p.z); return p; }
vec3 veer(vec3 d){ float a=atan(uPathP.z),c=cos(a),s=sin(a); return vec3(d.x*c-d.z*s,d.y,d.z*c+d.x*s); }
`;

export interface Winding { /** How far it swings; 1 is a good bend. */ much: number; /** How quickly one bend follows another. */ often: number; seed: number }
let w: Winding = { much: 0, often: 1, seed: 0 };
export function setPath(next: Winding): void { w = next; }

/** Tells the shaders where on the course we are. */
export function followPath(s: number): void {
  const a1 = (15 * w.much) / w.often, k1 = 0.0132 * w.often, a2 = (5 * w.much) / w.often, k2 = 0.0271 * w.often;
  const p1 = (k1 * s + w.seed * 1.7) % (Math.PI * 2), p2 = (k2 * s + w.seed * 2.9) % (Math.PI * 2);
  PATH_U.uPath.value.set(a1, k1, a2, k2);
  PATH_U.uPathP.value.set(p1, p2, a1 * k1 * Math.cos(p1) + a2 * k2 * Math.cos(p2), -s);
}
/** The same sum as in the shader, for what is worked out here. */
export function aside(z: number): number {
  const u = PATH_U.uPath.value, p = PATH_U.uPathP.value, d = p.w - z; if (d < NEAR) return 0;
  return THREE.MathUtils.smoothstep(d, NEAR, FULL) * (u.x * (Math.sin(p.x + u.y * d) - Math.sin(p.x)) + u.z * (Math.sin(p.y + u.w * d) - Math.sin(p.y)) - p.z * d);
}
/** Which way the course points here, in radians, and how hard it is turning (positive to the right). */
export const heading = (): number => Math.atan(PATH_U.uPathP.value.z);
export const turning = (): number => { const u = PATH_U.uPath.value, p = PATH_U.uPathP.value; return -(u.x * u.y * u.y * Math.sin(p.x) + u.z * u.w * u.w * Math.sin(p.y)); };
