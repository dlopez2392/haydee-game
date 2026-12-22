import * as THREE from 'three';

interface Meta { n: number; i: number; lo: number[]; hi: number[]; ext: number }

async function unzip(b: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') return (await import('fflate')).gunzipSync(b); // Safari before 16.4
  return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Loads the model pack written by blender/squeeze.py: byte planes of differences, zipped. */
export async function loadKit(url: string, progress: (f: number) => void): Promise<Map<string, THREE.BufferGeometry>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`models: ${res.status}`);
  const total = 2_100_000, chunks: Uint8Array[] = [];
  let got = 0;
  if (res.body) {
    const r = res.body.getReader();
    for (;;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); got += value.length; progress(Math.min(1, got / total)); }
  }
  const pack = JSON.parse(await new Blob(chunks as BlobPart[]).text()) as { meshes: Record<string, Meta>; zip: string };
  const bin = atob(pack.zip), z = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) z[i] = bin.charCodeAt(i);
  const b = await unzip(z), out = new Map<string, THREE.BufferGeometry>(); let o = 0;
  /** `c` byte planes of `n` running sums, into every fourth place. */
  const bytes = <T extends Uint8Array | Int8Array>(a: T, n: number, c: number): T => { for (let k = 0; k < c; k++) { let s = 0; for (let i = 0; i < n; i++) { s = (s + b[o++]!) & 255; a[i * 4 + k] = s; } } return a; };
  for (const [name, m] of Object.entries(pack.meshes)) {
    const n = m.n, p = new Float32Array(n * 3), g = new THREE.BufferGeometry();
    for (let k = 0; k < 3; k++) { let s = 0; for (let i = 0; i < n; i++) { s = (s + b[o + k * n + i]! + b[o + (k + 3) * n + i]! * 256) & 65535; p[i * 3 + k] = m.lo[k]! + (s / 65535) * m.ext; } } o += n * 6;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(bytes(new Int8Array(n * 4), n, 3), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(bytes(new Uint8Array(n * 4), n, 4), 4, true));
    g.setAttribute('aExt', new THREE.BufferAttribute(bytes(new Uint8Array(n * 4), n, 4), 4, true));
    const x = new Uint16Array(m.i); let s = 0; for (let i = 0; i < m.i; i++) { const v = b[o + i]! | (b[o + m.i + i]! << 8) | (b[o + m.i * 2 + i]! << 16); s += (v >> 1) ^ -(v & 1); x[i] = s; } o += m.i * 3;
    g.setIndex(new THREE.BufferAttribute(x, 1));
    out.set(name, g);
  }
  return out;
}
