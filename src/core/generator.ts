/**
 * Generate-and-test level generator. A level ships only if the solver clears it;
 * the solver's solution length is stored as par, so three stars is always achievable.
 */

import { BLOB_CELLS, CELLS, cellIndex } from './lattice';
import { type Rng, makeRng } from './rng';
import { type Board, MAX_COLOURS, MIN_GROUP, STONE, applyMove, boardToString, hasFusableGroup, isCleared } from './rules';
import { solveBest, solveExact } from './solver';

export interface LevelConfig {
  /**
   * Blobs per colour, e.g. [7, 7, 6, 6]. Length = colour count (3..6), sum = blob count (up to 26).
   * Every entry must be at least MIN_GROUP. Fewer than 26 blobs leaves the top of the cube open
   * (settled for down = -Y). Which colour gets which count is shuffled per level.
   *
   * This profile is the main difficulty dial: a colour with 3-5 blobs must be gathered and fused
   * whole, while a colour with 6+ can be taken in pieces (as long as no piece leaves 1-2 behind).
   */
  counts: number[];
  /** Inert stones mixed into the cube (default 0). Blobs plus stones may not exceed 26. */
  stones?: number;
  /** Reject levels whose par falls outside this range. */
  minPar?: number;
  maxPar?: number;
}

/** Evenly split `blobs` across `colours`. */
export function balancedCounts(colours: number, blobs: number): number[] {
  const base = Math.floor(blobs / colours);
  return Array.from({ length: colours }, (_, k) => base + (k < blobs % colours ? 1 : 0));
}

export interface Level {
  seed: number;
  counts: number[];
  stones: number;
  /** boardToString() form. */
  board: string;
  par: number;
  /** The solver's solution (move ids). */
  solution: number[];
  /** True if par is proven to be the minimum number of twists (exhaustive search). */
  parProven: boolean;
}

export interface GenerateOptions {
  /** Beam widths to try; the shortest solution wins. */
  beams?: number[];
  /**
   * Try to prove par optimal by exhaustive search when par is at most this (0 = never).
   * Depth 3 searches are quick; deeper ones grow about 100x per extra twist.
   */
  proveUpTo?: number;
}

/** Choose which cells are filled: remove blobs from the tops of columns so the pile is settled for -Y. */
function fillShape(rng: Rng, blobs: number): number[] {
  if (blobs >= BLOB_CELLS.length) return BLOB_CELLS.slice();
  // Column stacks, bottom to top. The Core's column is two independent single-cell stacks
  // (the blob above the Core rests on it).
  const stacks: number[][] = [];
  for (let x = 0; x < 3; x++) {
    for (let z = 0; z < 3; z++) {
      if (x === 1 && z === 1) {
        stacks.push([cellIndex(1, 0, 1)], [cellIndex(1, 2, 1)]);
      } else {
        stacks.push([cellIndex(x, 0, z), cellIndex(x, 1, z), cellIndex(x, 2, z)]);
      }
    }
  }
  let remaining = BLOB_CELLS.length;
  while (remaining > blobs) {
    const candidates = stacks.filter((s) => s.length > 0);
    rng.pick(candidates).pop();
    remaining--;
  }
  return stacks.flat();
}

function colourBag(rng: Rng, counts: number[]): number[] {
  if (counts.length < 1 || counts.length > MAX_COLOURS) throw new Error('1 to 6 colours');
  if (counts.some((n) => n < MIN_GROUP)) throw new Error(`every colour needs at least ${MIN_GROUP} blobs`);
  const order = rng.shuffle(Array.from({ length: counts.length }, (_, i) => i + 1));
  const bag: number[] = [];
  counts.forEach((n, k) => {
    for (let j = 0; j < n; j++) bag.push(order[k]);
  });
  return bag;
}

/** A random start board with no group that would fuse immediately, or null if none was found. */
export function randomBoard(rng: Rng, counts: number[], stones = 0, tries = 400): Board | null {
  const pieces = counts.reduce((a, b) => a + b, 0) + stones;
  if (pieces > BLOB_CELLS.length) throw new Error('too many pieces');
  for (let attempt = 0; attempt < tries; attempt++) {
    const cells = fillShape(rng, pieces);
    const bag = colourBag(rng, counts);
    for (let k = 0; k < stones; k++) bag.push(STONE);
    rng.shuffle(bag);
    const board = new Uint8Array(CELLS);
    for (let k = 0; k < cells.length; k++) board[cells[k]] = bag[k];
    if (!hasFusableGroup(board)) return board;
  }
  return null;
}

/** Replays a solution and reports whether it clears the board. */
export function verifySolution(board: Board, solution: number[]): boolean {
  let b = board;
  for (const move of solution) b = applyMove(b, move).board;
  return isCleared(b);
}

/**
 * Deterministically generate a level from a seed. Tries successive boards from the seeded stream
 * until the solver clears one within the par bounds.
 */
export function generateLevel(seed: number, config: LevelConfig, options: GenerateOptions = {}): Level {
  const rng = makeRng(seed);
  const minPar = config.minPar ?? 1;
  const maxPar = config.maxPar ?? 40;
  for (let attempt = 0; attempt < 200; attempt++) {
    const board = randomBoard(rng, config.counts, config.stones ?? 0);
    if (!board) continue;
    let { moves } = solveBest(board, options.beams, maxPar);
    if (!moves) continue;
    let parProven = false;
    if (moves.length <= (options.proveUpTo ?? 0)) {
      // Breadth-first search one twist short of the beam's answer: either it finds a shorter
      // (then optimal) solution, or exhausting it proves the beam's answer optimal.
      const exact = solveExact(board, moves.length - 1, 40_000);
      if (exact.moves) {
        moves = exact.moves;
        parProven = true;
      } else {
        parProven = exact.exhausted;
      }
    }
    if (moves.length < minPar) continue;
    if (!verifySolution(board, moves)) throw new Error('solver returned an invalid solution');
    return {
      seed,
      counts: config.counts.slice(),
      stones: config.stones ?? 0,
      board: boardToString(board),
      par: moves.length,
      solution: moves,
      parProven,
    };
  }
  throw new Error(`no solvable level for seed ${seed} with ${JSON.stringify(config)}`);
}

// ------------------------------------------------------------------ stages

/** A stage is one or more shells played back to back: clear a cube, the Core sheds a layer, the next cube forms. */
export interface StageConfig {
  shells: LevelConfig[];
}

export interface Stage {
  seed: number;
  shells: Level[];
  /** Sum of the shells' pars. */
  par: number;
}

export function generateStage(seed: number, config: StageConfig, options: GenerateOptions = {}): Stage {
  const shells = config.shells.map((shell, i) => generateLevel((Math.imul(seed, 31) + i * 7919) >>> 0, shell, options));
  return { seed, shells, par: shells.reduce((sum, s) => sum + s.par, 0) };
}
