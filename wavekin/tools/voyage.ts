/** Playtest of every level: who gets through, how hurt, how long, how many stars. `npm run voyage [tries] [level numbers]` */
import { Bot, SKILLS } from '../src/core/bot';
import { HAZARDS } from '../src/core/course';
import { LEVELS } from '../src/core/levels';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { Stage } from '../src/core/stage';

const N = Number(process.argv[2] ?? 12), only = (process.argv[3] ?? '').split(',').filter(Boolean).map(Number), who = (process.argv[4] ?? 'novice,casual,expert').split(',');
for (const l of LEVELS) {
  if (only.length && !only.includes(l.id + 1)) continue;
  const st = new Stage(l), n = (f: (k: string) => boolean): number => st.items.filter((i) => f(i.kind)).length, line = [`${String(l.id + 1).padStart(2)} ${l.name.padEnd(20)} ${st.finish.toFixed(0)}m ${n((k) => HAZARDS.has(k as 'mine'))} dangers ${n((k) => k === 'pearl')} pearls`];
  for (const w of who) {
    const skill = SKILLS[w as 'casual']; let won = 0, rides = 0, hearts = 0, time = 0, stars = 0, pearls = 0, far = 0; const why: Record<string, number> = {};
    for (let k = 0; k < N; k++) { const r = Run.voyage(l), rnd = new Rng(k * 31 + 7), b = new Bot(r, skill, () => rnd.next()); while (!r.over && r.time < 240) { b.update(); r.step(1 / 60); r.events.length = 0; } rides += r.stats.streams; if (r.won) { won++; hearts += r.hearts; time += r.time; } else { why[r.lost ?? '?'] = (why[r.lost ?? '?'] ?? 0) + 1; far += r.progress; } stars += r.prizes.length; pearls += r.stats.pearls; }
    line.push(`${w} ${Math.round((won / N) * 100)}% (${won ? `${(hearts / won).toFixed(1)}h ${(time / won).toFixed(0)}s ` : ''}${(stars / N).toFixed(1)}* ${(pearls / N).toFixed(0)}p ${(rides / N).toFixed(1)}~${won < N ? ` lost at ${Math.round((far / (N - won)) * 100)}% ${Object.entries(why).map(([a, b]) => `${a}:${b}`).join(' ')}` : ''})`);
  }
  console.log(line.join(' | '));
}
