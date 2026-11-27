/**
 * Generates the built-in journey pack: src/levels/journey.json.
 * Deterministic: the same script always produces the same file. Levels beyond the pack are
 * generated on the device from the same definitions (src/core/journey.ts).
 *
 * Usage: npm run gen:levels [-- count]
 */
import { writeFileSync } from 'node:fs';
import { botPlay } from '../src/core/bot';
import { type Stage, generateStage } from '../src/core/generator';
import { CHAPTERS, LEVELS_PER_CHAPTER, chapterOf, journeyStage } from '../src/core/journey';
import { makeRng } from '../src/core/rng';
import { boardFromString } from '../src/core/rules';

const count = Number(process.argv[2] ?? CHAPTERS.length * LEVELS_PER_CHAPTER);
const stages: Stage[] = [];
for (let level = 1; level <= count; level++) {
  const t = performance.now();
  const { seed, config } = journeyStage(level);
  const stage = generateStage(seed, config, { beams: [50, 200, 800], proveUpTo: 4 });
  // Sanity: a careful bot (refuses pops that strand a colour) should be able to finish every shell.
  const bots = stage.shells.map((shell) => botPlay(boardFromString(shell.board), makeRng(level), 'careful'));
  stages.push(stage);
  const shells = stage.shells
    .map((s) => `${s.counts.join('-')}${s.stones ? `+${s.stones}s` : ''} par ${s.par}${s.parProven ? '' : '*'}`)
    .join(' | ');
  console.log(
    `level ${String(level).padStart(2)}  ${chapterOf(level).name.padEnd(13)} ${shells}` +
      `  careful bot: ${bots.map((b) => `${b.outcome} in ${b.twists}`).join(', ')}  [${(performance.now() - t).toFixed(0)} ms]`,
  );
}
writeFileSync(new URL('../src/levels/journey.json', import.meta.url), JSON.stringify(stages) + '\n');
console.log(`wrote ${stages.length} stages (* = par is the solver's best, not proven minimal)`);
