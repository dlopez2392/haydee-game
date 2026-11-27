import { describe, expect, it } from 'vitest';
import {
  CELLS,
  CORE,
  DOWNS,
  DOWN_NEG_Y,
  FALL_SEGMENTS,
  NEIGHBOURS,
  SYMMETRIES,
  TWISTS,
  TWIST_CELLS,
  TWIST_PERM,
  cellCoords,
  cellIndex,
  inverseTwist,
  twistId,
} from '../src/core/lattice';
import { hashSeed, makeRng } from '../src/core/rng';
import {
  type Board,
  STONE,
  type TraceEvent,
  applyMove,
  applyTwist,
  boardFromString,
  boardKey,
  blobCount,
  boardToString,
  canonicalKey,
  emptyBoard,
  fuse,
  hasFusableGroup,
  isCleared,
  isDead,
  legalTwists,
  makeMove,
  poppedOrigins,
  previewMove,
  resolve,
  settle,
  strandedColours,
} from '../src/core/rules';
import { solve, solveBest, solveExact } from '../src/core/solver';
import { balancedCounts, generateLevel, generateStage, randomBoard, verifySolution } from '../src/core/generator';
import { CHAPTERS, chapterOf, dailyKey, dailyStage, daysBetween, journeyStage, shareString, starsFor } from '../src/core/journey';
import { greedyPlay, solutionCascades } from '../src/core/bot';

const DOWN_POS_Y = 3;
const DOWN_NEG_X = 0;

function board(cells: Record<string, number>): Board {
  const b = emptyBoard();
  for (const [k, colour] of Object.entries(cells)) {
    const [x, y, z] = k.split(',').map(Number);
    b[cellIndex(x, y, z)] = colour;
  }
  return b;
}

function randomFill(seed: number, colours = 4, density = 0.7): Board {
  const rng = makeRng(seed);
  const b = emptyBoard();
  for (let i = 0; i < CELLS; i++) if (i !== CORE && rng.next() < density) b[i] = 1 + rng.int(colours);
  return b;
}

describe('rng', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = makeRng(7);
    const b = makeRng(7);
    const c = makeRng(8);
    const sa = Array.from({ length: 20 }, () => a.next());
    const sb = Array.from({ length: 20 }, () => b.next());
    const sc = Array.from({ length: 20 }, () => c.next());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    expect(sa.every((v) => v >= 0 && v < 1)).toBe(true);
  });
  it('hashes strings stably', () => {
    expect(hashSeed('2026-11-27')).toBe(hashSeed('2026-11-27'));
    expect(hashSeed('2026-11-27')).not.toBe(hashSeed('2026-11-28'));
  });
  it('shuffle keeps the same elements', () => {
    const items = makeRng(1).shuffle([1, 2, 3, 4, 5, 6]);
    expect(items.slice().sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('lattice', () => {
  it('has 18 twists that are bijections fixing the Core', () => {
    expect(TWIST_PERM.length).toBe(TWISTS);
    for (const perm of TWIST_PERM) {
      expect(new Set(perm).size).toBe(CELLS);
      expect(perm[CORE]).toBe(CORE);
    }
  });
  it('each slice has 9 cells and a twist only moves cells within its slice', () => {
    for (let t = 0; t < TWISTS; t++) {
      expect(TWIST_CELLS[t].length).toBe(9);
      for (let i = 0; i < CELLS; i++) {
        if (!TWIST_CELLS[t].includes(i)) expect(TWIST_PERM[t][i]).toBe(i);
        else expect(TWIST_CELLS[t]).toContain(TWIST_PERM[t][i]);
      }
    }
  });
  it('four identical twists are the identity, and a twist then its inverse is too', () => {
    const b = randomFill(3);
    for (let t = 0; t < TWISTS; t++) {
      let x = b;
      for (let k = 0; k < 4; k++) x = applyTwist(x, t);
      expect(boardKey(x)).toBe(boardKey(b));
      expect(boardKey(applyTwist(applyTwist(b, t), inverseTwist(t)))).toBe(boardKey(b));
    }
  });
  it('+Z twist of the top layer sends +X to +Y', () => {
    const perm = TWIST_PERM[twistId(2, 2, 1)];
    expect(perm[cellIndex(2, 1, 2)]).toBe(cellIndex(1, 2, 2));
    expect(perm[cellIndex(2, 1, 1)]).toBe(cellIndex(2, 1, 1)); // other layer untouched
  });
  it('adjacency is symmetric, never includes the Core, and has the right degrees', () => {
    expect(NEIGHBOURS[CORE]).toEqual([]);
    let edges = 0;
    for (let i = 0; i < CELLS; i++) {
      for (const j of NEIGHBOURS[i]) {
        expect(j).not.toBe(CORE);
        expect(NEIGHBOURS[j]).toContain(i);
        const a = cellCoords(i);
        const c = cellCoords(j);
        expect(Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2])).toBe(1);
        edges++;
      }
    }
    // 54 lattice edges in a 3x3x3 grid, minus the 6 touching the centre = 48.
    expect(edges / 2).toBe(48);
    expect(NEIGHBOURS[cellIndex(0, 0, 0)].length).toBe(3); // corner
    expect(NEIGHBOURS[cellIndex(1, 0, 0)].length).toBe(4); // edge
    expect(NEIGHBOURS[cellIndex(1, 1, 0)].length).toBe(4); // face centre (5th would be the Core)
  });
  it('has 48 symmetries, 24 proper, all distinct bijections', () => {
    expect(SYMMETRIES.length).toBe(48);
    expect(SYMMETRIES.filter((s) => s.proper).length).toBe(24);
    expect(new Set(SYMMETRIES.map((s) => Array.from(s.perm).join(','))).size).toBe(48);
    for (const s of SYMMETRIES) expect(s.perm[CORE]).toBe(CORE);
  });
  it('gravity tables cover every non-Core-column cell exactly once', () => {
    for (let d = 0; d < DOWNS; d++) {
      expect(FALL_SEGMENTS[d].length).toBe(24);
      expect(new Set(FALL_SEGMENTS[d]).size).toBe(24);
    }
  });
});

describe('settle', () => {
  it('drops a blob to the floor along -Y', () => {
    const b = board({ '0,2,0': 1 });
    expect(settle(b, DOWN_NEG_Y)).toBe(true);
    expect(b[cellIndex(0, 0, 0)]).toBe(1);
    expect(b[cellIndex(0, 2, 0)]).toBe(0);
  });
  it('drops along +Y and -X too', () => {
    const b = board({ '0,0,0': 2 });
    settle(b, DOWN_POS_Y);
    expect(b[cellIndex(0, 2, 0)]).toBe(2);
    const c = board({ '2,1,0': 3 });
    settle(c, DOWN_NEG_X);
    expect(c[cellIndex(0, 1, 0)]).toBe(3);
  });
  it('stacks blobs in order', () => {
    const b = board({ '0,1,0': 1, '0,2,0': 2 });
    settle(b, DOWN_NEG_Y);
    expect(b[cellIndex(0, 0, 0)]).toBe(1);
    expect(b[cellIndex(0, 1, 0)]).toBe(2);
    expect(b[cellIndex(0, 2, 0)]).toBe(0);
  });
  it('the Core blocks the blob above it', () => {
    const b = board({ '1,2,1': 4 });
    expect(settle(b, DOWN_NEG_Y)).toBe(false);
    expect(b[cellIndex(1, 2, 1)]).toBe(4);
    expect(b[cellIndex(1, 0, 1)]).toBe(0);
  });
  it('is idempotent and conserves blobs', () => {
    for (let seed = 0; seed < 30; seed++) {
      for (let d = 0; d < DOWNS; d++) {
        const b = randomFill(seed, 4, 0.5);
        const before = Array.from(b).sort().join('');
        settle(b, d);
        expect(Array.from(b).sort().join('')).toBe(before);
        expect(settle(b, d)).toBe(false);
        expect(b[CORE]).toBe(0);
      }
    }
  });
  it('reports the falls it made', () => {
    const b = board({ '0,2,0': 1 });
    const falls: [number, number][] = [];
    settle(b, DOWN_NEG_Y, falls);
    expect(falls).toEqual([[cellIndex(0, 2, 0), cellIndex(0, 0, 0)]]);
  });
});

describe('fuse', () => {
  it('pops a line of three', () => {
    const b = board({ '0,0,0': 1, '1,0,0': 1, '2,0,0': 1 });
    expect(fuse(b)).toBe(3);
    expect(isCleared(b)).toBe(true);
  });
  it('pops an L of three and leaves a pair alone', () => {
    const b = board({ '0,0,0': 1, '1,0,0': 1, '0,1,0': 1, '2,2,2': 2, '2,2,1': 2 });
    expect(fuse(b)).toBe(3);
    expect(b[cellIndex(2, 2, 2)]).toBe(2);
    expect(b[cellIndex(2, 2, 1)]).toBe(2);
  });
  it('does not connect through the Core', () => {
    const b = board({ '1,0,1': 1, '1,2,1': 1, '0,1,1': 1, '2,1,1': 1 });
    expect(fuse(b)).toBe(0);
  });
  it('does not connect diagonally or across colours', () => {
    const b = board({ '0,0,0': 1, '1,1,0': 1, '2,2,0': 1, '1,0,0': 2 });
    expect(fuse(b)).toBe(0);
  });
  it('pops whole groups larger than three and several groups at once', () => {
    const b = board({
      '0,0,0': 1, '1,0,0': 1, '2,0,0': 1, '2,1,0': 1, '2,2,0': 1,
      '0,2,2': 2, '1,2,2': 2, '2,2,2': 2,
      '0,0,2': 3,
    });
    const groups: number[][] = [];
    expect(fuse(b, groups)).toBe(8);
    expect(groups.map((g) => g.length).sort()).toEqual([3, 5]);
    expect(b[cellIndex(0, 0, 2)]).toBe(3);
  });
});

describe('resolve', () => {
  it('cascades: a pop lets blobs fall into a second pop', () => {
    // Reds line the floor row. Two blues rest on them; a third blue sits on the floor one row back.
    // The blues only touch once the reds are gone and the pair drops.
    const b = board({
      '0,0,0': 1, '1,0,0': 1, '2,0,0': 1,
      '0,1,0': 2, '1,1,0': 2,
      '1,0,1': 2,
    });
    const trace: TraceEvent[] = [];
    const r = resolve(b, DOWN_NEG_Y, trace);
    expect(r.steps).toBe(2);
    expect(r.popped).toBe(6);
    expect(r.score).toBe(3 * 1 + 3 * 2);
    expect(isCleared(b)).toBe(true);
    expect(trace.map((e) => e.type)).toEqual(['fuse', 'settle', 'fuse']);
  });
  it('a pair plus a stray of the same colour does not fuse without contact', () => {
    const b = board({ '0,1,0': 2, '1,1,0': 2, '1,0,1': 2, '0,0,0': 3, '1,0,0': 4 });
    expect(resolve(b, DOWN_NEG_Y).popped).toBe(0);
  });
  it('settles before the first fuse', () => {
    const b = board({ '0,0,0': 1, '1,0,0': 1, '2,2,0': 1 });
    const r = resolve(b, DOWN_NEG_Y);
    expect(r.popped).toBe(3);
  });
  it('gravity direction changes the outcome', () => {
    const start = board({ '0,0,0': 1, '1,0,0': 1, '2,2,0': 1 });
    const a = start.slice();
    expect(resolve(a, DOWN_NEG_Y).popped).toBe(3);
    // Along -X the pair stays put and the stray slides along the top: no contact.
    const b = start.slice();
    expect(resolve(b, DOWN_NEG_X).popped).toBe(0);
  });
  it('trace replays to the same board as the fast path', () => {
    for (let seed = 0; seed < 200; seed++) {
      const start = randomFill(seed, 3, 0.8);
      const move = makeRng(seed + 999).int(TWISTS * DOWNS);
      const trace: TraceEvent[] = [];
      const traced = applyMove(start, move, trace);
      const fast = applyMove(start, move);
      expect(boardKey(traced.board)).toBe(boardKey(fast.board));
      expect(traced.result).toEqual(fast.result);
      // Replay the trace by hand.
      let b: Board = start.slice();
      let popped = 0;
      for (const ev of trace) {
        if (ev.type === 'twist') b = applyTwist(b, ev.twist);
        else if (ev.type === 'settle') {
          for (const [from, to] of ev.falls) {
            expect(b[from]).not.toBe(0);
            expect(b[to]).toBe(0);
            b[to] = b[from];
            b[from] = 0;
          }
        } else {
          for (const group of ev.groups) {
            expect(group.length).toBeGreaterThanOrEqual(3);
            expect(new Set(group.map((c) => b[c])).size).toBe(1);
            for (const cell of group) {
              b[cell] = 0;
              popped++;
            }
          }
        }
      }
      expect(boardKey(b)).toBe(boardKey(fast.board));
      expect(popped).toBe(fast.result.popped);
      expect(poppedOrigins(trace).length).toBe(popped);
    }
  });
  it('a resolved board is stable under the same gravity', () => {
    for (let seed = 0; seed < 100; seed++) {
      const b = randomFill(seed, 3, 0.8);
      const d = seed % DOWNS;
      resolve(b, d);
      const again = b.slice();
      expect(resolve(again, d).popped).toBe(0);
      expect(boardKey(again)).toBe(boardKey(b));
    }
  });
  it('poppedOrigins names blobs by their pre-move cell with the right colour', () => {
    for (let seed = 0; seed < 100; seed++) {
      const start = randomFill(seed, 3, 0.9);
      const move = makeRng(seed + 5).int(TWISTS * DOWNS);
      const trace: TraceEvent[] = [];
      const { board: end } = applyMove(start, move, trace);
      const origins = poppedOrigins(trace);
      expect(new Set(origins.map((o) => o.origin)).size).toBe(origins.length);
      for (const o of origins) expect(start[o.origin]).not.toBe(0);
      const startCounts = [0, 0, 0, 0];
      const endCounts = [0, 0, 0, 0];
      for (let i = 0; i < CELLS; i++) {
        startCounts[start[i]]++;
        endCounts[end[i]]++;
      }
      for (const o of origins) startCounts[start[o.origin]]--;
      expect(startCounts.slice(1)).toEqual(endCounts.slice(1));
    }
  });
});

describe('previewMove', () => {
  it('flags the blobs a move would strand, by their pre-move cell', () => {
    // Four reds: two on the floor, one above the gap that completes the row, and one far away.
    const b = board({ '0,0,0': 1, '1,0,0': 1, '2,2,0': 1, '0,0,2': 1 });
    // The middle z slice holds none of them, so the twist itself moves nothing: gravity does the work.
    const p = previewMove(b, makeMove(twistId(2, 1, 1), DOWN_NEG_Y));
    // Gravity drops (2,2,0) to (2,0,0): reds line up and pop, leaving the red at (0,0,2) stranded.
    expect(p.popped.map((x) => x.origin).sort((x, y) => x - y)).toEqual(
      [cellIndex(0, 0, 0), cellIndex(1, 0, 0), cellIndex(2, 2, 0)].sort((x, y) => x - y),
    );
    expect(p.stranded).toEqual([cellIndex(0, 0, 2)]);
    expect(isDead(p.board)).toBe(true);
  });
  it('agrees with applyMove and reports no strands on a clean move', () => {
    const b = board({ '0,0,0': 1, '1,0,0': 1, '2,2,0': 1 });
    const move = makeMove(twistId(2, 2, 1), DOWN_NEG_Y);
    const p = previewMove(b, move);
    expect(boardKey(p.board)).toBe(boardKey(applyMove(b, move).board));
    expect(p.stranded).toEqual([]);
    expect(p.popped.length).toBe(3);
  });
});

describe('symmetry', () => {
  it('the rules commute with every cube symmetry', () => {
    // For each symmetry, find how it maps twists and downs, then check equivariance of full moves.
    const sym = (b: Board, perm: Uint8Array): Board => {
      const out = emptyBoard();
      for (let i = 0; i < CELLS; i++) out[perm[i]] = b[i];
      return out;
    };
    const probe = randomFill(42, 6, 1);
    for (const s of SYMMETRIES) {
      const twistMap: number[] = [];
      for (let t = 0; t < TWISTS; t++) {
        const want = boardKey(sym(applyTwist(probe, t), s.perm));
        const base = sym(probe, s.perm);
        const hits = [];
        for (let u = 0; u < TWISTS; u++) if (boardKey(applyTwist(base, u)) === want) hits.push(u);
        expect(hits.length).toBe(1);
        twistMap.push(hits[0]);
      }
      const downMap: number[] = [];
      for (let d = 0; d < DOWNS; d++) {
        const v: [number, number, number] = [0, 0, 0];
        v[d >> 1] = d & 1 ? 1 : -1;
        const r = s.apply(v);
        const axis = r.findIndex((c) => c !== 0);
        downMap.push(axis * 2 + (r[axis] > 0 ? 1 : 0));
      }
      for (let seed = 0; seed < 6; seed++) {
        const b = randomFill(seed * 31 + 1, 3, 0.75);
        const t = (seed * 7) % TWISTS;
        const d = (seed * 5) % DOWNS;
        const lhs = sym(applyMove(b, makeMove(t, d)).board, s.perm);
        const rhs = applyMove(sym(b, s.perm), makeMove(twistMap[t], downMap[d])).board;
        expect(boardKey(lhs)).toBe(boardKey(rhs));
      }
      expect(canonicalKey(sym(probe, s.perm))).toBe(canonicalKey(probe));
    }
  });
});

describe('state inspection', () => {
  it('detects stranded colours', () => {
    const b = board({ '0,0,0': 1, '1,0,0': 1, '2,2,2': 2, '2,2,1': 2, '2,2,0': 2 });
    expect(strandedColours(b)).toEqual([1]);
    expect(isDead(b)).toBe(true);
    expect(isDead(board({ '2,2,2': 2, '2,2,1': 2, '0,0,0': 2 }))).toBe(false);
    expect(isDead(emptyBoard())).toBe(false);
  });
  it('round-trips the string form', () => {
    const b = randomFill(9);
    expect(boardKey(boardFromString(boardToString(b)))).toBe(boardKey(b));
    expect(boardToString(b)[CORE]).toBe('C');
  });
  it('only offers twists of slices that hold a blob', () => {
    const b = board({ '0,0,0': 1 });
    const twists = legalTwists(b);
    expect(twists.length).toBe(6); // three slices through the corner, two directions each
    for (const t of twists) expect(TWIST_CELLS[t]).toContain(cellIndex(0, 0, 0));
    expect(legalTwists(emptyBoard())).toEqual([]);
  });
});

describe('solver', () => {
  it('solves a one-move board', () => {
    const b = board({ '0,0,0': 1, '1,0,0': 1, '2,2,0': 1 });
    const r = solve(b);
    expect(r.moves?.length).toBe(1);
    expect(verifySolution(b, r.moves!)).toBe(true);
  });
  it('returns [] for a cleared board and null for a dead one', () => {
    expect(solve(emptyBoard()).moves).toEqual([]);
    expect(solve(board({ '0,0,0': 1, '1,0,0': 1 })).moves).toBeNull();
    expect(solveExact(board({ '0,0,0': 1, '1,0,0': 1 }), 5).moves).toBeNull();
  });
  it('beam solutions always verify, and never beat the exact optimum', () => {
    let compared = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const b = randomBoard(makeRng(seed), [4, 4, 4])!;
      const beam = solveBest(b);
      expect(beam.moves).not.toBeNull();
      expect(verifySolution(b, beam.moves!)).toBe(true);
      const exact = solveExact(b, beam.moves!.length, 20_000);
      if (exact.moves) {
        expect(verifySolution(b, exact.moves)).toBe(true);
        expect(exact.moves.length).toBeLessThanOrEqual(beam.moves!.length);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(0);
  });
});

describe('generator', () => {
  it('is deterministic per seed', () => {
    const a = generateLevel(101, { counts: [7, 7, 6, 6] }, { beams: [30] });
    const b = generateLevel(101, { counts: [7, 7, 6, 6] }, { beams: [30] });
    const c = generateLevel(102, { counts: [7, 7, 6, 6] }, { beams: [30] });
    expect(a).toEqual(b);
    expect(a.board).not.toBe(c.board);
  });
  it('proves par optimal for short levels', () => {
    const level = generateLevel(11, { counts: [4, 4, 4] }, { beams: [30], proveUpTo: 3 });
    expect(level.parProven).toBe(true);
    const b = boardFromString(level.board);
    expect(solveExact(b, level.par - 1, 40_000).moves).toBeNull();
  });
  it('ships solvable boards with balanced colours and no free fuse at the start', () => {
    for (let seed = 1; seed <= 8; seed++) {
      for (const counts of [[7, 7, 6, 6], balancedCounts(5, 26), [5, 5, 5], [9, 6, 3]]) {
        const level = generateLevel(seed, { counts }, { beams: [30] });
        const b = boardFromString(level.board);
        expect(hasFusableGroup(b)).toBe(false);
        expect(level.par).toBe(level.solution.length);
        expect(verifySolution(b, level.solution)).toBe(true);
        const tally = new Map<number, number>();
        for (const c of b) if (c) tally.set(c, (tally.get(c) ?? 0) + 1);
        expect([...tally.values()].sort()).toEqual(counts.slice().sort());
        // Partial fills must already be settled for the default down.
        const settled = b.slice();
        expect(settle(settled, DOWN_NEG_Y)).toBe(false);
      }
    }
  });
});

describe('bots', () => {
  it('greedy play is deterministic per seed and ends in a legal outcome', () => {
    const b = randomBoard(makeRng(5), [7, 7, 6, 6])!;
    const a = greedyPlay(b, makeRng(1));
    const c = greedyPlay(b, makeRng(1));
    expect(a).toEqual(c);
    expect(['cleared', 'dead', 'stalled']).toContain(a.outcome);
  });
  it('balancedCounts splits evenly', () => {
    expect(balancedCounts(4, 26)).toEqual([7, 7, 6, 6]);
    expect(balancedCounts(6, 26)).toEqual([5, 5, 4, 4, 4, 4]);
  });
  it('reports cascade depth along a solution', () => {
    const level = generateLevel(3, { counts: [7, 7, 6, 6] }, { beams: [30] });
    const cascades = solutionCascades(boardFromString(level.board), level.solution);
    expect(cascades.length).toBeGreaterThan(0);
    expect(Math.min(...cascades)).toBeGreaterThanOrEqual(1);
  });
});

describe('stones', () => {
  it('never fuse, even three in a row', () => {
    const b = board({ '0,0,0': STONE, '1,0,0': STONE, '2,0,0': STONE });
    expect(fuse(b)).toBe(0);
    expect(b[cellIndex(1, 0, 0)]).toBe(STONE);
  });
  it('fall and block like blobs', () => {
    const b = board({ '0,2,0': STONE, '0,1,0': 1 });
    settle(b, DOWN_NEG_Y);
    expect(b[cellIndex(0, 0, 0)]).toBe(1);
    expect(b[cellIndex(0, 1, 0)]).toBe(STONE);
  });
  it('do not separate or join colours they are not', () => {
    // A stone between two reds: the reds are not connected through it.
    const b = board({ '0,0,0': 1, '1,0,0': STONE, '2,0,0': 1, '2,1,0': 1 });
    expect(fuse(b)).toBe(0);
  });
  it('are ignored by the win and dead-state checks', () => {
    const b = board({ '0,0,0': STONE, '2,2,2': STONE });
    expect(blobCount(b)).toBe(0);
    expect(isCleared(b)).toBe(true);
    expect(isDead(b)).toBe(false);
    expect(solve(b).moves).toEqual([]);
  });
  it('round-trip through the string form and survive symmetric keys', () => {
    const b = board({ '0,0,0': STONE, '1,0,0': 2 });
    expect(boardKey(boardFromString(boardToString(b)))).toBe(boardKey(b));
    expect(canonicalKey(b)).toBe(canonicalKey(applyTwist(applyTwist(b, 0), 1)));
  });
  it('generated levels with stones are solvable and keep their stones out of the count', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const level = generateLevel(seed, { counts: [6, 6, 6, 6], stones: 2 }, { beams: [30] });
      const b = boardFromString(level.board);
      expect([...b].filter((c) => c === STONE).length).toBe(2);
      expect(blobCount(b)).toBe(24);
      expect(level.stones).toBe(2);
      expect(verifySolution(b, level.solution)).toBe(true);
    }
  });
});

describe('stages, journey and daily', () => {
  it('a stage sums the par of its shells and is deterministic', () => {
    const config = { shells: [{ counts: [6, 6, 6] }, { counts: [7, 7, 6, 6] }] };
    const a = generateStage(77, config, { beams: [30] });
    const b = generateStage(77, config, { beams: [30] });
    expect(a).toEqual(b);
    expect(a.shells.length).toBe(2);
    expect(a.par).toBe(a.shells[0].par + a.shells[1].par);
    expect(a.shells[0].board).not.toBe(a.shells[1].board);
  });
  it('every chapter configuration is valid and introduces a wrinkle every ten levels', () => {
    expect(chapterOf(1).name).toBe(CHAPTERS[0].name);
    expect(chapterOf(10).name).toBe(CHAPTERS[0].name);
    expect(chapterOf(11).name).toBe(CHAPTERS[1].name);
    // Past the last chapter the wrinkles repeat without the tutorial chapter.
    expect(chapterOf(CHAPTERS.length * 10 + 1).name).toBe(CHAPTERS[1].name);
    expect(chapterOf(CHAPTERS.length * 10 + (CHAPTERS.length - 1) * 10 + 1).name).toBe(CHAPTERS[1].name);
    expect(journeyStage(CHAPTERS.length * 10 + 1).config.shells[0].counts.length).toBeGreaterThanOrEqual(4);
    for (const chapter of CHAPTERS) {
      for (const stage of chapter.stages) {
        for (const shell of stage.shells) {
          expect(shell.counts.every((n) => n >= 3)).toBe(true);
          expect(shell.counts.reduce((x, y) => x + y, 0) + (shell.stones ?? 0)).toBeLessThanOrEqual(26);
          expect(shell.counts.length).toBeLessThanOrEqual(6);
        }
      }
    }
  });
  it('journey stages are stable per level and differ between levels', () => {
    expect(journeyStage(12)).toEqual(journeyStage(12));
    expect(journeyStage(12).seed).not.toBe(journeyStage(13).seed);
    expect(journeyStage(1).config.shells[0].counts).toEqual([3, 3, 3]);
    expect(journeyStage(25).config.shells.length).toBe(2);
  });
  it('the Daily Cube depends only on the UTC date', () => {
    expect(dailyKey(new Date('2026-11-27T23:59:59Z'))).toBe('2026-11-27');
    expect(dailyKey(new Date('2026-11-28T00:00:00Z'))).toBe('2026-11-28');
    expect(dailyStage('2026-11-27')).toEqual(dailyStage('2026-11-27'));
    expect(dailyStage('2026-11-27').seed).not.toBe(dailyStage('2026-11-28').seed);
    expect(dailyStage('2026-11-27').config.shells.length).toBe(2);
    const stage = generateStage(dailyStage('2026-11-27').seed, dailyStage('2026-11-27').config, { beams: [30] });
    expect(stage).toEqual(generateStage(dailyStage('2026-11-27').seed, dailyStage('2026-11-27').config, { beams: [30] }));
  });
  it('counts days for streaks', () => {
    expect(daysBetween('2026-11-27', '2026-11-28')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-11-27', '2026-11-27')).toBe(0);
  });
  it('awards stars against par', () => {
    expect(starsFor(5, 5)).toBe(3);
    expect(starsFor(4, 5)).toBe(3);
    expect(starsFor(7, 5)).toBe(2);
    expect(starsFor(8, 5)).toBe(1);
    expect(starsFor(9, 5, 2)).toBe(2);
  });
  it('builds a spoiler-free share string', () => {
    const text = shareString('2026-11-27', 4, 4, 3, [0, 1, 2, 3]);
    expect(text).toContain('MELTCUBE Daily 2026-11-27');
    expect(text).toContain('★★★ 4 twists (par 4)');
    expect(text.split('\n')[2]).toBe('▫️🟡🟠🔴');
  });
});
