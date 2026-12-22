import * as THREE from 'three';

interface Meta { n: number; i: number; lo: number[]; hi: number[]; ext: number; pos: number; nor: number; col: number; ext2: number; idx: number }

/** Loads the model pack written by blender/kit.py. */
export async function loadKit(url: string, progress: (f: number) => void): Promise<Map<string, THREE.BufferGeometry>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`models: ${res.status}`);
  const total = 2_600_000, chunks: Uint8Array[] = [];
  let got = 0;
  if (res.body) {
    const r = res.body.getReader();
    for (;;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); got += value.length; progress(Math.min(1, got / total)); }
  }
  const pack = JSON.parse(await new Blob(chunks as BlobPart[]).text()) as { meshes: Record<string, Meta>; data: string };
  const bin = atob(pack.data), raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const b = raw.buffer, out = new Map<string, THREE.BufferGeometry>();
  for (const [name, m] of Object.entries(pack.meshes)) {
    const q = new Uint16Array(b, m.pos, m.n * 4), p = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = m.lo[k]! + (q[i * 4 + k]! / 65535) * m.ext;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, m.nor, m.n * 4), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b, m.col, m.n * 4), 4, true));
    g.setAttribute('aExt', new THREE.BufferAttribute(new Uint8Array(b, m.ext2, m.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, m.idx, m.i), 1));
    out.set(name, g);
  }
  return out;
}
