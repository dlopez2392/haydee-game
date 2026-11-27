/**
 * Solvers for MELTCUBE.
 *
 * solve():      beam search. Fast, finds good (not provably optimal) solutions; used for par and hints.
 * solveExact(): breadth-first search with symmetry reduction. Optimal, but only feasible for
 *               shallow depths or sparse boards; used for endgames and to audit the beam search.
 */

import { CELLS, DOWNS, NEIGHBOURS } from './lattice';
import {
  type Board,
  MAX_COLOURS,
  MIN_GROUP,
  STONE,
  applyTwist,
  boardKey,
  canonicalKey,
  legalTwists,
  makeMove,
  resolve,
} from './rules';

export interface SolveOptions {
  /** Beam width. */
  beam?: number;
  /** Give up beyond this many twists. */
  maxDepth?: number;
  /** Heuristic weight: reward per same-colour adjacent pair (blob count has weight 1). */
  pairWeight?: number;
}

export interface SolveResult {
  /** Move ids, or null if no solution was found. */
  moves: number[] | null;
  /** Nodes expanded (search effort). */
  expanded: number;
}

const counts = new Int32Array(MAX_COLOURS + 1);

/**
 * Evaluate a board. Returns -1 if cleared, Infinity if dead (a colour stranded with 1-2 blobs),
 * otherwise a cost where lower is better.
 */
export function evaluate(board: Board, pairWeight: number): number {
  counts.fill(0);
  let blobs = 0;
  let pairs = 0;
  for (let i = 0; i < CELLS; i++) {
    const c = board[i];
    if (c === 0 || c === STONE) continue;
    blobs++;
    counts[c]++;
    const nb = NEIGHBOURS[i];
    for (let n = 0; n < nb.length; n++) if (nb[n] > i && board[nb[n]] === c) pairs++;
  }
  if (blobs === 0) return -1;
  for (let c = 1; c <= MAX_COLOURS; c++) if (counts[c] > 0 && counts[c] < MIN_GROUP) return Infinity;
  return blobs - pairWeight * pairs;
}

interface Node {
  board: Board;
  parent: number;
  move: number;
}

interface Candidate extends Node {
  cost: number;
}

function pathTo(nodes: Node[], index: number, lastMove: number): number[] {
  const moves = [lastMove];
  for (let i = index; i > 0; i = nodes[i].parent) moves.push(nodes[i].move);
  return moves.reverse();
}

export function solve(start: Board, options: SolveOptions = {}): SolveResult {
  const beam = options.beam ?? 200;
  const maxDepth = options.maxDepth ?? 40;
  const pairWeight = options.pairWeight ?? 0.35;

  const startCost = evaluate(start, pairWeight);
  if (startCost === -1) return { moves: [], expanded: 0 };
  if (startCost === Infinity) return { moves: null, expanded: 0 };

  const nodes: Node[] = [{ board: start, parent: -1, move: -1 }];
  let frontier: number[] = [0];
  const visited = new Set<string>([canonicalKey(start)]);
  const twisted = new Uint8Array(CELLS);
  let expanded = 0;

  for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
    const candidates: Candidate[] = [];
    const seenAtDepth = new Set<string>();
    for (const index of frontier) {
      const parent = nodes[index].board;
      expanded++;
      for (const twist of legalTwists(parent)) {
        applyTwist(parent, twist, twisted);
        for (let down = 0; down < DOWNS; down++) {
          const child = twisted.slice();
          resolve(child, down);
          const key = boardKey(child);
          if (seenAtDepth.has(key)) continue;
          seenAtDepth.add(key);
          const cost = evaluate(child, pairWeight);
          if (cost === -1) return { moves: pathTo(nodes, index, makeMove(twist, down)), expanded };
          if (cost === Infinity) continue;
          candidates.push({ board: child, parent: index, move: makeMove(twist, down), cost });
        }
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);
    const next: number[] = [];
    for (const cand of candidates) {
      if (next.length >= beam) break;
      const canon = canonicalKey(cand.board);
      if (visited.has(canon)) continue;
      visited.add(canon);
      nodes.push({ board: cand.board, parent: cand.parent, move: cand.move });
      next.push(nodes.length - 1);
    }
    frontier = next;
  }
  return { moves: null, expanded };
}

/**
 * Run the beam search at several widths and keep the shortest solution.
 * Wider beams usually (not always) find shorter solutions.
 */
export function solveBest(start: Board, beams: number[] = [30, 120, 400], maxDepth = 40): SolveResult {
  let best: number[] | null = null;
  let expanded = 0;
  for (const beam of beams) {
    for (const pairWeight of [0.35, 0.8]) {
      const cap = best ? best.length - 1 : maxDepth;
      if (cap < 1) break;
      const r = solve(start, { beam, maxDepth: cap, pairWeight });
      expanded += r.expanded;
      if (r.moves && (!best || r.moves.length < best.length)) best = r.moves;
    }
  }
  return { moves: best, expanded };
}

/**
 * Exact shortest solution by breadth-first search with symmetry-reduced visited set.
 * Returns moves: null if there is no solution within maxDepth or the node limit was hit
 * (check `exhausted` to tell the two apart).
 */
export function solveExact(
  start: Board,
  maxDepth: number,
  nodeLimit = 200_000,
): SolveResult & { exhausted: boolean } {
  const startCost = evaluate(start, 0);
  if (startCost === -1) return { moves: [], expanded: 0, exhausted: true };
  if (startCost === Infinity) return { moves: null, expanded: 0, exhausted: true };

  const nodes: Node[] = [{ board: start, parent: -1, move: -1 }];
  let frontier: number[] = [0];
  const visited = new Set<string>([canonicalKey(start)]);
  const twisted = new Uint8Array(CELLS);
  let expanded = 0;

  for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
    const next: number[] = [];
    for (const index of frontier) {
      const parent = nodes[index].board;
      if (++expanded > nodeLimit) return { moves: null, expanded, exhausted: false };
      const seenHere = new Set<string>();
      for (const twist of legalTwists(parent)) {
        applyTwist(parent, twist, twisted);
        for (let down = 0; down < DOWNS; down++) {
          const child = twisted.slice();
          resolve(child, down);
          const key = boardKey(child);
          if (seenHere.has(key)) continue;
          seenHere.add(key);
          const cost = evaluate(child, 0);
          if (cost === -1) return { moves: pathTo(nodes, index, makeMove(twist, down)), expanded, exhausted: true };
          if (cost === Infinity) continue;
          const canon = canonicalKey(child);
          if (visited.has(canon)) continue;
          visited.add(canon);
          nodes.push({ board: child, parent: index, move: makeMove(twist, down) });
          next.push(nodes.length - 1);
        }
      }
    }
    frontier = next;
  }
  return { moves: null, expanded, exhausted: true };
}
