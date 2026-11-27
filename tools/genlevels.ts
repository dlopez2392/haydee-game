/**
 * Generates the greybox level pack: src/levels/pack.json.
 * Deterministic: the same script always produces the same file.
 *
 * Usage: npm run gen:levels
 */
import { writeFileSync } from 'node:fs';
import { botPlay } from '../src/core/bot';
import { type Level, generateLevel } from '../src/core/generator';
import { makeRng } from '../src/core/rng';
import { boardFromString } from '../src/core/rules';

/** The ramp walks through the colour-count regimes measured by `npm run bots`. */
const ramp: { counts: number[]; levels: number }[] = [
  { counts: [3, 3, 3], levels: 1 },
  { counts: [4, 4, 4], levels: 1 },
  { counts: [6, 6, 6], levels: 1 },
  { counts: [7, 7, 6, 6], levels: 7 },
  { counts: [8, 6, 6, 3, 3], levels: 5 },
  { counts: [6, 6, 6, 4, 4], levels: 5 },
  { counts: [6, 5, 5, 5, 5], levels: 5 },
  { counts: [5, 5, 4, 4, 4, 4], levels: 5 },
];

const levels: Level[] = [];
for (const stage of ramp) {
  for (let k = 0; k < stage.levels; k++) {
    const n = levels.length + 1;
    const t = performance.now();
    const level = generateLevel(1000 + n, { counts: stage.counts }, { beams: [50, 200, 800], proveUpTo: 4 });
    // Sanity: a careful bot (refuses pops that strand a colour) should be able to finish it.
    const bot = botPlay(boardFromString(level.board), makeRng(n), 'careful');
    levels.push(level);
    console.log(
      `level ${String(n).padStart(2)}  ${stage.counts.join('-').padEnd(12)} par ${level.par}${level.parProven ? ' (proven)' : ''}` +
        `  careful bot: ${bot.outcome} in ${bot.twists}  [${(performance.now() - t).toFixed(0)} ms]`,
    );
  }
}
writeFileSync(new URL('../src/levels/pack.json', import.meta.url), JSON.stringify(levels, null, 1) + '\n');
console.log(`wrote ${levels.length} levels`);
