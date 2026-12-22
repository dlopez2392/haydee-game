import * as THREE from 'three';
import { COMMON } from './glsl';
import { BEND, PATH_U } from './path';

const v = (): THREE.Vector3 => new THREE.Vector3();

/** Uniforms shared by reference between all materials; set once per frame. */
export const U = { ...PATH_U,
  uTime: { value: 0 }, uCam: { value: v() }, uSun: { value: new THREE.Vector3(0.2, 0.6, -0.7).normalize() }, uSunCol: { value: v() },
  uSkyA: { value: null as THREE.Texture | null }, uSkyB: { value: null as THREE.Texture | null }, uSkyMix: { value: 0 }, uDisc: { value: 1 },
  uAmbT: { value: v() }, uAmbB: { value: v() }, uHazeD: { value: 0.005 },
  uShallow: { value: v() }, uDeep: { value: v() }, uAbsorb: { value: v() }, uVeil: { value: v() }, uBelow: { value: v() }, uMagma: { value: 0 },
  uCaus: { value: null as THREE.Texture | null }, uCausK: { value: 2.2 },
  uShadow: { value: null as THREE.Texture | null }, uShadowM: { value: new THREE.Matrix4() }, uShadowK: { value: 1 },
  uSide: { value: 0 }, uSwell: { value: 1 }, uRush: { value: 0 }, uScene: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) },
  uProj: { value: new THREE.Matrix4() }, uView: { value: new THREE.Matrix4() }, uWater: { value: null as THREE.Texture | null },
  uRing: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) }, uHero: { value: v() }, uSSR: { value: 1 }, uFoam: { value: v() }, uSurface: { value: null as THREE.Texture | null }, uDetail: { value: 1 },
};

export const LAYER = { opaque: 0, water: 1, clear: 2, shadow: 3 } as const;

export interface MatOpts {
  vertex: string; fragment: string; uniforms?: Record<string, THREE.IUniform>; defines?: Record<string, string | number>;
  side?: THREE.Side; blend?: 'none' | 'alpha' | 'add';
  /** Drawn where it is, not along the winding way: what clings to the lens. */
  straight?: boolean;
}

export function material(o: MatOpts): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, ...(o.uniforms ?? {}) },
    defines: o.defines ?? {},
    vertexShader: BEND + (o.straight ? o.vertex : o.vertex.replace(/gl_Position=projectionMatrix\*viewMatrix\*(vec4\(\w+,1\.\)|\w+);/, 'vec4 w_=$1; w_.xyz=wend(w_.xyz); vP=w_.xyz; gl_Position=projectionMatrix*viewMatrix*w_;')),
    fragmentShader: COMMON + o.fragment,
    side: o.side ?? THREE.FrontSide,
  });
  if (o.blend && o.blend !== 'none') {
    // The alpha channel holds distance for refraction and shafts, so blending must leave it alone.
    m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending;
    m.blendSrc = o.blend === 'add' ? THREE.OneFactor : THREE.SrcAlphaFactor;
    m.blendDst = o.blend === 'add' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  }
  return m;
}
