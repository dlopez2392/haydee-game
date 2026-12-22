/** Playtest report: how long runs last and how often something good happens. `npm run bots` */
import { Bot, SKILLS } from '../src/core/bot';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';

const RUNS = Number(process.argv[2] ?? 24), CAP = 240;
const GOOD = new Set(['pearl', 'ring', 'rescue', 'near', 'perfect', 'rush', 'smash', 'biome']);
const BIG = new Set(['ring', 'rescue', 'near', 'perfect', 'rush', 'smash', 'biome']);
const med = (a: number[]): number => a.sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
for (const [name, skill] of Object.entries(SKILLS)) {
  if (process.argv[3] && process.argv[3] !== name) continue;
  const life: number[] = [], score: number[] = [], pod: number[] = [], dry: number[] = [], big: number[] = [], leaps: number[] = [], firstHit: number[] = [], pearls: number[] = [], rushes: number[] = [];
  for (let k = 0; k < RUNS; k++) {
    const run = new Run(1000 + k), rnd = new Rng(k + 5), bot = new Bot(run, skill, () => rnd.next());
    let lastGood = 0, gap = 0, bigs = 0, outs = 0, first = -1;
    while (!run.over && run.time < CAP) {
      bot.update(); run.step(1 / 60);
      for (const e of run.events) {
        if (GOOD.has(e.type)) { gap = Math.max(gap, run.time - lastGood); lastGood = run.time; }
        if (BIG.has(e.type)) bigs++;
        if (e.type === 'out') outs++;
        if (e.type === 'hit' && first < 0) first = run.time;
      }
      run.events.length = 0;
    }
    life.push(run.time); score.push(run.score); pod.push(run.stats.maxPod); dry.push(gap); big.push(bigs / run.time * 60); leaps.push(outs / run.time * 60); pearls.push(run.stats.pearls / run.time * 60); rushes.push(run.stats.rushes / run.time * 60);
    if (first >= 0) firstHit.push(first);
  }
  const q = [...life].sort((a, b) => a - b);
  console.log(`${name.padEnd(7)} run ${med(life).toFixed(0)}s (quartiles ${q[RUNS >> 2]!.toFixed(0)}-${q[(RUNS * 3) >> 2]!.toFixed(0)}) | first hit ${med(firstHit).toFixed(0)}s | score ${med(score).toFixed(0)} | best pod ${med(pod)} | per minute: ${med(leaps).toFixed(0)} leaps, ${med(pearls).toFixed(0)} pearls, ${med(big).toFixed(0)} big rewards, ${med(rushes).toFixed(1)} rushes | longest gap with nothing good ${med(dry).toFixed(1)}s`);
}
