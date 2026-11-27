/**
 * Bot playtest report. For each configuration it generates N random start boards and reports:
 *   solvability, par (solver twists), cascade depth, greedy-play outcomes, and estimated level length.
 *
 * Usage: npm run bots -- [boardsPerConfig]
 */
import { type BotPolicy, botPlay, solutionCascades, trapRate } from '../src/core/bot';
import { randomBoard } from '../src/core/generator';
import { makeRng } from '../src/core/rng';
import { solveBest } from '../src/core/solver';

/** Assumed human pace: seconds per twist (orbit, read, drag, watch the resolve). */
export const SECONDS_PER_TWIST = 4.5;
/** Humans are less efficient than the solver; assumed twists = par * this. */
export const HUMAN_INEFFICIENCY = 1.6;

const n = Number(process.argv[2] ?? 100);
const greedyRuns = 5;

// Each config is a blobs-per-colour profile, e.g. 7-7-6-6.
const configs: number[][] = process.argv.slice(3).map((arg) => arg.split('-').map(Number));
if (configs.length === 0) {
  configs.push([9, 9, 8], [7, 7, 6, 6], [8, 6, 6, 3, 3], [6, 6, 6, 4, 4], [6, 5, 5, 5, 5], [5, 5, 4, 4, 4, 4]);
  configs.push([4, 4, 4], [6, 6, 6]);
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (x: number): string => `${(100 * x).toFixed(0)}%`;
const f = (x: number, d = 1): string => (Number.isNaN(x) ? '-' : x.toFixed(d));

const rows: Record<string, string>[] = [];
for (const cfg of configs) {
  const rng = makeRng(20261127 + cfg.reduce((a, b) => a * 7 + b, 0));
  const pars: number[] = [];
  const solCascades: number[] = [];
  const solMaxCascade: number[] = [];
  let boards = 0;
  let solved = 0;
  const policies: BotPolicy[] = ['greedy', 'careful', 'casual'];
  const play = Object.fromEntries(
    policies.map((p) => [p, { runs: 0, cleared: 0, dead: 0, stalled: 0, twists: [] as number[], cascades: [] as number[] }]),
  );
  let fusing = 0;
  let traps = 0;
  const histogram = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const board = randomBoard(rng, cfg);
    if (!board) continue;
    boards++;
    const { moves } = solveBest(board);
    if (moves) {
      solved++;
      pars.push(moves.length);
      histogram.set(moves.length, (histogram.get(moves.length) ?? 0) + 1);
      const c = solutionCascades(board, moves);
      solCascades.push(...c);
      solMaxCascade.push(Math.max(...c));
    }
    const t = trapRate(board);
    fusing += t.fusing;
    traps += t.traps;
    for (const policy of policies) {
      for (let g = 0; g < greedyRuns; g++) {
        const r = botPlay(board, makeRng(i * 1000 + g), policy);
        const p = play[policy];
        p.runs++;
        p[r.outcome]++;
        p.cascades.push(...r.cascades);
        if (r.outcome === 'cleared') p.twists.push(r.twists);
      }
    }
  }
  const par = mean(pars);
  rows.push({
    config: `${cfg.join('-')}  (${cfg.length} colours, ${cfg.reduce((a, b) => a + b, 0)} blobs)`,
    solvable: `${solved}/${boards}`,
    'par avg': f(par),
    'par range': pars.length ? `${Math.min(...pars)}-${Math.max(...pars)}` : '-',
    'par histogram': [...histogram.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}:${v}`).join(' '),
    'cascade avg (solver)': f(mean(solCascades), 2),
    'deepest cascade avg': f(mean(solMaxCascade), 2),
    'first-move traps': `${pct(traps / fusing)} of ${f(fusing / boards, 0)} fusing twists strand a colour`,
    ...Object.fromEntries(
      policies.map((p) => [
        `${p} bot`,
        `clears ${pct(play[p].cleared / play[p].runs)}, dead-ends ${pct(play[p].dead / play[p].runs)}, stalls ${pct(
          play[p].stalled / play[p].runs,
        )}; ${f(mean(play[p].twists))} twists when it clears; cascade avg ${f(mean(play[p].cascades), 2)}`,
      ]),
    ),
    'est. length at par': `${f(par * SECONDS_PER_TWIST, 0)} s`,
    'est. length human': `${f(par * HUMAN_INEFFICIENCY * SECONDS_PER_TWIST, 0)} s`,
  });
}

for (const row of rows) {
  console.log(`\n## ${row.config}`);
  for (const [k, v] of Object.entries(row)) if (k !== 'config') console.log(`  ${k.padEnd(24)} ${v}`);
}
console.log(
  `\nAssumptions: ${SECONDS_PER_TWIST} s per twist; human twists = par x ${HUMAN_INEFFICIENCY}; ` +
    `bots: greedy = biggest immediate pop; careful = greedy but refuses pops that strand a colour; casual = random fusing twist. Random twist when no pop is available, ${greedyRuns} runs per board, cap 60 twists.`,
);
