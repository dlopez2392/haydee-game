/** Dev only: takes pictures of single models with the game's own shaders (tools/studio.cjs). Never part of the build. */
import * as THREE from 'three';
import { BIOME_LIST, sunDir } from './render/biomes';
import { U } from './render/ctx';
import { Hero, SKINS } from './render/kin';
import { loadKit } from './render/kit';
import type { Pipeline } from './render/pipeline';
import { Batch } from './render/solids';
import { MODELS, type View } from './render/view';

export async function open(view: View, pipe: Pipeline, extra: string): Promise<(name: string, model: string, spin: number, tilt: number, size: number) => string> {
  const kit = await loadKit('/assets/kit.json', () => undefined), more = await loadKit(extra, () => undefined).catch(() => new Map<string, THREE.BufferGeometry>()); for (const [k, g] of more) kit.set(k, g);
  await view.loadSky('lagoon'); const gl = pipe.gl, OVER = 4;
  return (name, model, spin, tilt, size) => {
    const kin = model === 'kin', n = size * OVER, rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, depthBuffer: true }), scene = new THREE.Scene(), geo = kit.get(model)!, cam = new THREE.PerspectiveCamera(16, 1, 0.1, 100);
    const biome = BIOME_LIST[0]!; U.uSun.value.set(-0.62, 0.66, 0.42).normalize(); void sunDir; void biome;
    U.uAmbT.value.set(0.42, 0.52, 0.70); U.uAmbB.value.set(0.20, 0.22, 0.34); U.uSunCol.value.set(2.35, 2.05, 1.65); U.uShadowK.value = 0; U.uHazeD.value = 0; U.uSkyMix.value = 0; U.uCausK.value = 0; U.uTime.value = 0.6;
    const E = new THREE.Euler(tilt, spin, 0, 'XYZ'), M = new THREE.Matrix4().makeRotationFromEuler(E), box = new THREE.Box3(), v = new THREE.Vector3(), pos = geo.getAttribute('position'); for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(M));
    const mid = box.getCenter(new THREE.Vector3()), big = Math.max(box.max.x - box.min.x, box.max.y - box.min.y), high = 40; M.premultiply(new THREE.Matrix4().makeTranslation(-mid.x + (kin ? big * 0.11 : 0), -mid.y + high, -mid.z));
    let batch: Batch | null = null;
    if (model === 'kin') { const h = new Hero(geo); h.wear(SKINS.find((s) => `k-${s.id}` === name)!); (h.u['uAnim']!.value as THREE.Vector4).set(0.6, 0.35, -0.12, 0.12); h.mesh.matrixAutoUpdate = false; h.mesh.matrix.copy(M); scene.add(h.mesh); }
    else { const look = MODELS[model]?.[1] ?? { gloss: 140, spec: 0.8, glow: 0.9, tile: 2.2, irid: model === 'pearls' ? 0.5 : 0 }; batch = new Batch(geo, 1, { ...look, solid: true, emit: 0 }); batch.begin(); batch.add(M); batch.end(); scene.add(batch.mesh); }
    const d = (big * (kin ? 0.76 : 1.08)) / 2 / Math.tan((8 * Math.PI) / 180) + (box.max.z - box.min.z) / 2; cam.position.set(0, high, d); cam.lookAt(0, high, 0); cam.updateMatrixWorld(); U.uCam.value.copy(cam.position);
    gl.setRenderTarget(rt); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, cam); const px = new Float32Array(n * n * 4); gl.readRenderTargetPixels(rt, 0, 0, n, n, px); gl.setRenderTarget(null); rt.dispose();
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d')!, img = g.createImageData(size, size);
    const film = (x: number): number => { x = Math.max(0, x) * 0.84; return Math.pow(Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)), 1 / 2.2) * 255; };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let r = 0, q = 0, b = 0, a = 0; for (let j = 0; j < OVER; j++) for (let i = 0; i < OVER; i++) { const k = (((size - 1 - y) * OVER + j) * n + x * OVER + i) * 4; if (px[k + 3]! > 0) { r += film(px[k]!); q += film(px[k + 1]!); b += film(px[k + 2]!); a++; } }
      const k = (y * size + x) * 4; const l = (r * 0.3 + q * 0.59 + b * 0.11) / (a || 1), sat = (x: number): number => l + (x / (a || 1) - l) * 1.2; img.data[k] = sat(r); img.data[k + 1] = sat(q); img.data[k + 2] = sat(b); img.data[k + 3] = (a / (OVER * OVER)) * 255 * (kin ? Math.min(1, x / size / 0.1, (1 - x / size) / 0.16) : 1); // long fins melt away at the sides
    }
    g.putImageData(img, 0, 0); return c.toDataURL('image/webp', 0.9);
  };
}
