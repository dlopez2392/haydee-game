import * as THREE from 'three';

/** Welds vertices that fall in the same grid cell. Crude, quick, and plenty for things seen through 30 m of water. */
export function coarse(g: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  g.computeBoundingBox();
  const p = g.getAttribute('position'), idx = g.getIndex()!, lo = g.boundingBox!.min, size = g.boundingBox!.getSize(new THREE.Vector3());
  const step = Math.max(size.x, size.y, size.z) / cells, seen = new Map<number, number>(), map = new Uint32Array(p.count), out: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const c = (v: number, o: number): number => Math.floor((v - o) / step);
    const key = c(p.getX(i), lo.x) + 512 * (c(p.getY(i), lo.y) + 512 * c(p.getZ(i), lo.z));
    const s = seen.get(key); if (s === undefined) seen.set(key, i); map[i] = s ?? i;
  }
  for (let t = 0; t < idx.count; t += 3) { const a = map[idx.getX(t)]!, b = map[idx.getX(t + 1)]!, c = map[idx.getX(t + 2)]!; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const r = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(g.attributes)) r.setAttribute(k, v); r.setIndex(out); return r;
}
