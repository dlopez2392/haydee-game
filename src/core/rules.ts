/**
 * MELTCUBE rules. Pure and deterministic.
 *
 * A board is 27 bytes: 0 = empty, 1..6 = blob colour, 7 = stone. The Core cell is always 0.
 * Stones are inert: they fall and block like blobs but never fuse, and do not need clearing.
 * A move is a slice twist plus the "down" direction in force when it is made:
 *   moveId = twist * 6 + down
 * After the twist the board resolves: settle (fall along down), then fuse (pop every
 * face-connected same-colour group of 3+), repeated until nothing fuses.
 */

import {
  BLOB_CELLS,
  CELLS,
  CORE,
  DOWNS,
  FALL_SEGMENTS,
  NEIGHBOURS,
  SYMMETRIES,
  TWISTS,
  TWIST_CELLS,
  TWIST_PERM,
} from './lattice';

export type Board = Uint8Array;

export const MAX_COLOURS = 6;
/** An inert piece: falls and blocks, never fuses, and is ignored by the win condition. */
export const STONE = 7;
export const MIN_GROUP = 3;
export const MOVES = TWISTS * DOWNS;

export const makeMove = (twist: number, down: number): number => twist * DOWNS + down;
export const moveTwist = (move: number): number => Math.floor(move / DOWNS);
export const moveDown = (move: number): number => move % DOWNS;

export type TraceEvent =
  | { type: 'twist'; twist: number }
  /** Blobs that fell: pairs of [fromCell, toCell]. */
  | { type: 'settle'; falls: [number, number][] }
  /** Groups that popped at cascade step `step` (1-based). */
  | { type: 'fuse'; step: number; groups: number[][] };

export interface ResolveResult {
  /** Total blobs popped. */
  popped: number;
  /** Number of fuse steps (cascade depth). 0 = nothing fused. */
  steps: number;
  /** Sum over steps of popped * step, the cascade-weighted score. */
  score: number;
}

export function emptyBoard(): Board {
  return new Uint8Array(CELLS);
}

export function boardFrom(cells: ArrayLike<number>): Board {
  if (cells.length !== CELLS) throw new Error(`board needs ${CELLS} cells`);
  const b = Uint8Array.from(cells);
  if (b[CORE] !== 0) throw new Error('the Core cell must be empty');
  return b;
}

export function applyTwist(board: Board, twist: number, out: Board = new Uint8Array(CELLS)): Board {
  const perm = TWIST_PERM[twist];
  for (let i = 0; i < CELLS; i++) out[perm[i]] = board[i];
  return out;
}

/** Let blobs fall along `down` in place. Returns true if anything moved. */
export function settle(board: Board, down: number, falls?: [number, number][]): boolean {
  const seg = FALL_SEGMENTS[down];
  let moved = false;
  for (let s = 0; s < seg.length; s += 3) {
    let write = 0;
    for (let read = 0; read < 3; read++) {
      const from = seg[s + read];
      const colour = board[from];
      if (colour === 0) continue;
      if (read !== write) {
        const to = seg[s + write];
        board[to] = colour;
        board[from] = 0;
        moved = true;
        if (falls) falls.push([from, to]);
      }
      write++;
    }
  }
  return moved;
}

const visitStamp = new Uint32Array(CELLS);
let stamp = 0;
const stack = new Uint8Array(CELLS);
const groupBuf = new Uint8Array(CELLS);
const pending: number[][] = [];

/**
 * Pop every face-connected same-colour group of MIN_GROUP or more, in place.
 * Returns the number of blobs removed. If `groups` is given, the popped groups are appended.
 */
export function fuse(board: Board, groups?: number[][]): number {
  stamp++;
  let popped = 0;
  for (let k = 0; k < BLOB_CELLS.length; k++) {
    const start = BLOB_CELLS[k];
    const colour = board[start];
    if (colour === 0 || colour === STONE || visitStamp[start] === stamp) continue;
    let size = 0;
    let top = 0;
    stack[top++] = start;
    visitStamp[start] = stamp;
    while (top > 0) {
      const cell = stack[--top];
      groupBuf[size++] = cell;
      const nb = NEIGHBOURS[cell];
      for (let n = 0; n < nb.length; n++) {
        const j = nb[n];
        if (visitStamp[j] !== stamp && board[j] === colour) {
          visitStamp[j] = stamp;
          stack[top++] = j;
        }
      }
    }
    if (size >= MIN_GROUP) {
      // Removal is deferred so that the whole pass sees the original colours.
      const group: number[] = [];
      for (let g = 0; g < size; g++) group.push(groupBuf[g]);
      pending.push(group);
      popped += size;
    }
  }
  for (let p = 0; p < pending.length; p++) {
    const group = pending[p];
    for (let g = 0; g < group.length; g++) board[group[g]] = 0;
    if (groups) groups.push(group.sort((a, b) => a - b));
  }
  pending.length = 0;
  return popped;
}

/** True if the board currently contains a group that would fuse. */
export function hasFusableGroup(board: Board): boolean {
  const copy = board.slice();
  return fuse(copy) > 0;
}

/** Settle/fuse loop, in place. */
export function resolve(board: Board, down: number, trace?: TraceEvent[]): ResolveResult {
  let popped = 0;
  let steps = 0;
  let score = 0;
  for (;;) {
    const falls: [number, number][] | undefined = trace ? [] : undefined;
    settle(board, down, falls);
    if (trace && falls && falls.length > 0) trace.push({ type: 'settle', falls });
    const groups: number[][] | undefined = trace ? [] : undefined;
    const n = fuse(board, groups);
    if (n === 0) break;
    steps++;
    popped += n;
    score += n * steps;
    if (trace && groups) trace.push({ type: 'fuse', step: steps, groups });
  }
  return { popped, steps, score };
}

/** Apply a full move (twist + resolve) to a copy of the board. */
export function applyMove(
  board: Board,
  move: number,
  trace?: TraceEvent[],
): { board: Board; result: ResolveResult } {
  const twist = moveTwist(move);
  const next = applyTwist(board, twist);
  if (trace) trace.push({ type: 'twist', twist });
  const result = resolve(next, moveDown(move), trace);
  return { board: next, result };
}

export interface MovePreview {
  board: Board;
  result: ResolveResult;
  trace: TraceEvent[];
  /** Blobs that pop, named by the cell they occupy BEFORE the move, with their cascade step. */
  popped: { origin: number; step: number }[];
  /**
   * Blobs left stranded by this move (the last 1-2 of their colour, which can never fuse),
   * named by their pre-move cell. Non-empty means the move leads to a dead state.
   */
  stranded: number[];
}

/** Follow every blob through a trace. Returns pops by pre-move cell, and survivors' pre-move cells by final cell. */
export function followTrace(trace: TraceEvent[]): { popped: { origin: number; step: number }[]; originAt: Int8Array } {
  let origin = new Int8Array(CELLS);
  for (let i = 0; i < CELLS; i++) origin[i] = i;
  const popped: { origin: number; step: number }[] = [];
  for (const ev of trace) {
    if (ev.type === 'twist') {
      const perm = TWIST_PERM[ev.twist];
      const next = new Int8Array(CELLS);
      for (let i = 0; i < CELLS; i++) next[perm[i]] = origin[i];
      origin = next;
    } else if (ev.type === 'settle') {
      for (const [from, to] of ev.falls) origin[to] = origin[from];
    } else {
      for (const group of ev.groups) for (const cell of group) popped.push({ origin: origin[cell], step: ev.step });
    }
  }
  return { popped, originAt: origin };
}

/** Which blobs pop in a trace, by pre-move cell. */
export const poppedOrigins = (trace: TraceEvent[]): { origin: number; step: number }[] => followTrace(trace).popped;

/** Everything the UI needs to preview or animate a move, without committing it. */
export function previewMove(board: Board, move: number): MovePreview {
  const trace: TraceEvent[] = [];
  const { board: next, result } = applyMove(board, move, trace);
  const { popped, originAt } = followTrace(trace);
  const counts = colourCounts(next);
  const stranded: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (next[i] !== 0 && counts[next[i]] < MIN_GROUP) stranded.push(originAt[i]);
  }
  return { board: next, result, trace, popped, stranded };
}

// ------------------------------------------------------------- inspection

/** Number of blobs still to be melted (stones do not count). */
export function blobCount(board: Board): number {
  let n = 0;
  for (let i = 0; i < CELLS; i++) if (board[i] !== 0 && board[i] !== STONE) n++;
  return n;
}

export function colourCounts(board: Board): number[] {
  const counts = new Array<number>(MAX_COLOURS + 1).fill(0);
  for (let i = 0; i < CELLS; i++) if (board[i] <= MAX_COLOURS) counts[board[i]]++;
  counts[0] = 0;
  return counts;
}

export const isCleared = (board: Board): boolean => blobCount(board) === 0;

/**
 * A dead state: some colour has 1 or 2 blobs left, so it can never fuse again.
 * Returns the stranded colours (empty array = alive).
 */
export function strandedColours(board: Board): number[] {
  const counts = colourCounts(board);
  const out: number[] = [];
  for (let c = 1; c <= MAX_COLOURS; c++) if (counts[c] > 0 && counts[c] < MIN_GROUP) out.push(c);
  return out;
}

export const isDead = (board: Board): boolean => strandedColours(board).length > 0;

/** Exact string key for a board. */
export function boardKey(board: Board): string {
  return String.fromCharCode.apply(null, board as unknown as number[]);
}

const symBuf = new Uint8Array(CELLS);

/** Key that is identical for all 48 rotations/reflections of a board. */
export function canonicalKey(board: Board): string {
  let best = '';
  for (let s = 0; s < SYMMETRIES.length; s++) {
    const perm = SYMMETRIES[s].perm;
    for (let i = 0; i < CELLS; i++) symBuf[perm[i]] = board[i];
    const key = String.fromCharCode.apply(null, symBuf as unknown as number[]);
    if (s === 0 || key < best) best = key;
  }
  return best;
}

/**
 * Twists whose slice holds at least one blob (a slice is twisted by dragging one of its blobs).
 * Note that even a twist that moves nothing still re-applies gravity, so it is a real move.
 */
export function legalTwists(board: Board): number[] {
  const out: number[] = [];
  for (let t = 0; t < TWISTS; t++) {
    const cells = TWIST_CELLS[t];
    for (let k = 0; k < cells.length; k++) {
      if (board[cells[k]] !== 0) {
        out.push(t);
        break;
      }
    }
  }
  return out;
}

/** Compact text form for debugging and level files: 27 characters, '.' empty, 'C' the Core, '7' a stone. */
export function boardToString(board: Board): string {
  let s = '';
  for (let i = 0; i < CELLS; i++) s += i === CORE ? 'C' : board[i] === 0 ? '.' : String(board[i]);
  return s;
}

export function boardFromString(text: string): Board {
  if (text.length !== CELLS) throw new Error('bad board string');
  const b = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    const ch = text[i];
    b[i] = ch === '.' || ch === 'C' ? 0 : Number(ch);
  }
  return b;
}
