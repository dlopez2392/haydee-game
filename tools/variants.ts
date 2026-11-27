/**
 * Design experiment (not shipped rules): compares the specified rules against a variant in which
 * the last 1-2 blobs of a colour "fizzle" away instead of stranding the level.
 *
 * Usage: npx tsx tools/variants.ts [boards]
 */
import { CELLS, DOWNS } from '../src/core/lattice';
import { balancedCounts, randomBoard } from '../src/core/generator';
import { makeRng, type Rng } from '../src/core/rng';
import {
  type Board,
  applyTwist,
  blobCount,
  boardKey,
  canonicalKey,
  colourCounts,
  isDead,
  legalTwists,
  resolve,
} from '../src/core/rules';

type Step = (board: Board, twist: number, down: number) => { board: Board; popped: number; fizzled: number; steps: number };

const specStep: Step = (board, twist, down) => {
  const next = applyTwist(board, twist);
  const r = resolve(next, down);
  return { board: next, popped: r.popped, fizzled: 0, steps: r.steps };
};

/** After each resolve, colours left with 1-2 blobs vanish, then the board resolves again. */
const fizzleStep: Step = (board, twist, down) => {
  const next = applyTwist(board, twist);
  let { popped, steps } = resolve(next, down);
  let fizzled = 0;
  for (;;) {
    const counts = colourCounts(next);
    let removed = 0;
    for (let i = 0; i < CELLS; i++) {
      if (next[i] !== 0 && counts[next[i]] < 3) {
        next[i] = 0;
        removed++;
      }
    }
    if (removed === 0) break;
    fizzled += removed;
    const r = resolve(next, down);
    popped += r.popped;
    steps += r.steps;
  }
  return { board: next, popped, fizzled, steps };
};

function beamSolve(start: Board, step: Step, beam: number, maxDepth = 30): number | null {
  let frontier: Board[] = [start];
  const visited = new Set<string>([canonicalKey(start)]);
  for (let depth = 1; depth <= maxDepth && frontier.length > 0; depth++) {
    const cands: { board: Board; cost: number }[] = [];
    const seen = new Set<string>();
    for (const parent of frontier) {
      for (const twist of legalTwists(parent)) {
        for (let down = 0; down < DOWNS; down++) {
          const { board } = step(parent, twist, down);
          const key = boardKey(board);
          if (seen.has(key)) continue;
          seen.add(key);
          const blobs = blobCount(board);
          if (blobs === 0) return depth;
          if (isDead(board)) continue;
          cands.push({ board, cost: blobs });
        }
      }
    }
    cands.sort((a, b) => a.cost - b.cost);
    frontier = [];
    for (const c of cands) {
      if (frontier.length >= beam) break;
      const canon = canonicalKey(c.board);
      if (visited.has(canon)) continue;
      visited.add(canon);
      frontier.push(c.board);
    }
  }
  return null;
}

function play(start: Board, step: Step, rng: Rng, greedy: boolean) {
  let board = start;
  let fizzled = 0;
  for (let twists = 0; twists < 60; twists++) {
    if (blobCount(board) === 0) return { cleared: true, twists, fizzled };
    if (isDead(board)) return { cleared: false, twists, fizzled };
    let options: ReturnType<Step>[] = [];
    const quiet: ReturnType<Step>[] = [];
    for (const twist of legalTwists(board)) {
      for (let down = 0; down < DOWNS; down++) {
        const r = step(board, twist, down);
        if (r.popped === 0) quiet.push(r);
        else if (!greedy) options.push(r);
        else if (!options[0] || r.popped > options[0].popped) options = [r];
        else if (r.popped === options[0].popped) options.push(r);
      }
    }
    const choice = rng.pick(options.length ? options : quiet);
    fizzled += choice.fizzled;
    board = choice.board;
  }
  return { cleared: blobCount(board) === 0, twists: 60, fizzled };
}

const n = Number(process.argv[2] ?? 40);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

for (const [name, step] of [['spec (strays strand the level)', specStep], ['variant (strays fizzle)', fizzleStep]] as const) {
  for (const colours of [4, 5, 6]) {
    const rng = makeRng(777 + colours);
    const pars: number[] = [];
    const g = { clears: 0, runs: 0, twists: [] as number[], fizzled: [] as number[], flawless: 0 };
    const c = { clears: 0, runs: 0, twists: [] as number[], fizzled: [] as number[], flawless: 0 };
    for (let i = 0; i < n; i++) {
      const board = randomBoard(rng, balancedCounts(colours, 26))!;
      const par = beamSolve(board, step, 150);
      if (par !== null) pars.push(par);
      for (let k = 0; k < 4; k++) {
        for (const [stats, greedy] of [[g, true], [c, false]] as const) {
          const r = play(board, step, makeRng(i * 100 + k), greedy);
          stats.runs++;
          if (r.cleared) {
            stats.clears++;
            stats.twists.push(r.twists);
            stats.fizzled.push(r.fizzled);
            if (r.fizzled === 0) stats.flawless++;
          }
        }
      }
    }
    const line = (s: typeof g): string =>
      `clears ${((100 * s.clears) / s.runs).toFixed(0)}% in ${mean(s.twists).toFixed(1)} twists, ` +
      `${mean(s.fizzled).toFixed(1)} blobs fizzled, flawless ${((100 * s.flawless) / s.runs).toFixed(0)}%`;
    console.log(
      `${name} | ${colours} colours x 26 | par avg ${mean(pars).toFixed(1)} (${Math.min(...pars)}-${Math.max(...pars)}) ` +
        `solved ${pars.length}/${n}\n    greedy: ${line(g)}\n    casual: ${line(c)}`,
    );
  }
}
