/**
 * Static geometry of the 3x3x3 lattice: indexing, slice-twist permutations,
 * gravity columns, adjacency and the 48 cube symmetries.
 *
 * Cell index = x + 3y + 9z with x, y, z in 0..2. The centre cell (13) is the Core.
 */

export const CELLS = 27;
export const CORE = 13;

export type Axis = 0 | 1 | 2;
export type Sign = 1 | -1;
type Vec3 = [number, number, number];

export const cellIndex = (x: number, y: number, z: number): number => x + 3 * y + 9 * z;
export const cellCoords = (i: number): Vec3 => [i % 3, Math.floor(i / 3) % 3, Math.floor(i / 9)];

/** Rotate a centred vector 90 degrees about an axis (right-handed, sign = +1 is counter-clockwise looking down the axis). */
export function rot90(v: Vec3, axis: Axis, sign: Sign): Vec3 {
  const [x, y, z] = v;
  if (axis === 0) return sign > 0 ? [x, -z, y] : [x, z, -y];
  if (axis === 1) return sign > 0 ? [z, y, -x] : [-z, y, x];
  return sign > 0 ? [-y, x, z] : [y, -x, z];
}

// ---------------------------------------------------------------- twists

/** 18 twists: id = axis * 6 + layer * 2 + (dir > 0 ? 0 : 1). */
export const TWISTS = 18;

export const twistId = (axis: Axis, layer: number, dir: Sign): number => axis * 6 + layer * 2 + (dir > 0 ? 0 : 1);
export const twistAxis = (id: number): Axis => Math.floor(id / 6) as Axis;
export const twistLayer = (id: number): number => Math.floor(id / 2) % 3;
export const twistDir = (id: number): Sign => (id % 2 === 0 ? 1 : -1);
export const inverseTwist = (id: number): number => id ^ 1;

/** TWIST_PERM[twist][i] = cell that the content of cell i moves to. */
export const TWIST_PERM: Uint8Array[] = [];
/** TWIST_CELLS[twist] = the cells in the slice (including the Core for middle slices). */
export const TWIST_CELLS: number[][] = [];

for (let id = 0; id < TWISTS; id++) {
  const axis = twistAxis(id);
  const layer = twistLayer(id);
  const dir = twistDir(id);
  const perm = new Uint8Array(CELLS);
  const cells: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    const c = cellCoords(i);
    if (c[axis] !== layer) {
      perm[i] = i;
      continue;
    }
    cells.push(i);
    const r = rot90([c[0] - 1, c[1] - 1, c[2] - 1], axis, dir);
    perm[i] = cellIndex(r[0] + 1, r[1] + 1, r[2] + 1);
  }
  TWIST_PERM.push(perm);
  TWIST_CELLS.push(cells);
}

// --------------------------------------------------------------- gravity

/** 6 "down" directions: id = axis * 2 + (positive ? 1 : 0). So 2 is -Y, the default. */
export const DOWNS = 6;
export const DOWN_NEG_Y = 2;
export const downAxis = (down: number): Axis => (down >> 1) as Axis;
export const downSign = (down: number): Sign => (down & 1 ? 1 : -1);
export const downVector = (down: number): Vec3 => {
  const v: Vec3 = [0, 0, 0];
  v[downAxis(down)] = downSign(down);
  return v;
};

/**
 * FALL_SEGMENTS[down] = runs of cells ordered bottom-to-top along which blobs compact.
 * The Core splits its column into two single-cell runs, which cannot move, so they are omitted.
 * Each entry is a flat triple of cells; 8 triples per direction.
 */
export const FALL_SEGMENTS: Uint8Array[] = [];

for (let down = 0; down < DOWNS; down++) {
  const axis = downAxis(down);
  const sign = downSign(down);
  const u = ((axis + 1) % 3) as Axis;
  const v = ((axis + 2) % 3) as Axis;
  const flat: number[] = [];
  for (let a = 0; a < 3; a++) {
    for (let b = 0; b < 3; b++) {
      if (a === 1 && b === 1) continue; // the Core's column: nothing can move
      for (let h = 0; h < 3; h++) {
        const c: Vec3 = [0, 0, 0];
        c[u] = a;
        c[v] = b;
        c[axis] = sign > 0 ? 2 - h : h; // h = 0 is the bottom
        flat.push(cellIndex(c[0], c[1], c[2]));
      }
    }
  }
  FALL_SEGMENTS.push(Uint8Array.from(flat));
}

// ------------------------------------------------------------- adjacency

/** NEIGHBOURS[i] = face-adjacent blob cells (the Core is never a neighbour and has none). */
export const NEIGHBOURS: number[][] = [];

for (let i = 0; i < CELLS; i++) {
  const list: number[] = [];
  if (i !== CORE) {
    const c = cellCoords(i);
    for (let axis = 0; axis < 3; axis++) {
      for (const d of [-1, 1]) {
        const n: Vec3 = [c[0], c[1], c[2]];
        n[axis] += d;
        if (n[axis] < 0 || n[axis] > 2) continue;
        const j = cellIndex(n[0], n[1], n[2]);
        if (j !== CORE) list.push(j);
      }
    }
  }
  NEIGHBOURS.push(list);
}

/** All blob cells (everything except the Core). */
export const BLOB_CELLS: number[] = [];
for (let i = 0; i < CELLS; i++) if (i !== CORE) BLOB_CELLS.push(i);

// ------------------------------------------------------------ symmetries

export interface Symmetry {
  /** perm[i] = cell that cell i maps to. */
  perm: Uint8Array;
  /** True for the 24 proper rotations, false for the 24 mirror images. */
  proper: boolean;
  /** Maps a centred vector. */
  apply(v: Vec3): Vec3;
}

/** The 48 symmetries of the cube (signed axis permutations). */
export const SYMMETRIES: Symmetry[] = [];

{
  const perms: Vec3[] = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  for (const p of perms) {
    const parity = p[0] === 0 ? (p[1] === 1 ? 1 : -1) : p[0] === 1 ? (p[1] === 0 ? -1 : 1) : p[1] === 0 ? 1 : -1;
    for (let s = 0; s < 8; s++) {
      const sx = s & 1 ? -1 : 1;
      const sy = s & 2 ? -1 : 1;
      const sz = s & 4 ? -1 : 1;
      const apply = (v: Vec3): Vec3 => [sx * v[p[0]], sy * v[p[1]], sz * v[p[2]]];
      const perm = new Uint8Array(CELLS);
      for (let i = 0; i < CELLS; i++) {
        const c = cellCoords(i);
        const r = apply([c[0] - 1, c[1] - 1, c[2] - 1]);
        perm[i] = cellIndex(r[0] + 1, r[1] + 1, r[2] + 1);
      }
      SYMMETRIES.push({ perm, proper: parity * sx * sy * sz > 0, apply });
    }
  }
}
