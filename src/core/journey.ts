/**
 * Journey and Daily Cube definitions. Pure functions of the level number or the date, so the
 * same stage is produced everywhere: by the build-time pack generator and on the device.
 *
 * Difficulty is tuned by blobs per colour (see `npm run bots`), not by colour count alone:
 * a colour with 3-5 blobs has to be gathered whole, a colour with 6+ can be taken in pieces.
 */

import { type StageConfig } from './generator';
import { hashSeed } from './rng';

export interface Chapter {
  /** Short name of the wrinkle this chapter introduces. */
  name: string;
  /** One line shown when the chapter starts. */
  intro: string;
  /** Stage configurations to cycle through within the chapter. */
  stages: StageConfig[];
}

const one = (counts: number[], stones = 0): StageConfig => ({ shells: [{ counts, stones }] });

/** A new wrinkle every ten levels. */
export const CHAPTERS: Chapter[] = [
  {
    name: 'First melts',
    intro: 'Twist a slice. Three of a colour touching melt away.',
    stages: [one([3, 3, 3]), one([4, 4, 4]), one([6, 6, 6]), one([6, 6, 6, 6]), one([7, 7, 6, 6])],
  },
  {
    name: 'Triplets',
    intro: 'Some colours have only three blobs. They must melt together.',
    stages: [one([8, 6, 6, 3, 3]), one([9, 7, 7, 3]), one([8, 6, 6, 3, 3])],
  },
  {
    name: 'Double shell',
    intro: 'The Core has two shells. Crack one and the next forms.',
    stages: [{ shells: [{ counts: [6, 6, 6] }, { counts: [7, 7, 6, 6] }] }, { shells: [{ counts: [7, 7, 6, 6] }, { counts: [7, 7, 6, 6] }] }],
  },
  {
    name: 'Stones',
    intro: 'Stones never melt. Work around them: they crumble when the colours are gone.',
    stages: [one([6, 6, 6, 6], 2), one([7, 7, 6, 3], 3), one([6, 6, 6, 6], 2)],
  },
  {
    name: 'Fours',
    intro: 'Colours of four melt all at once, or not at all.',
    stages: [one([6, 6, 6, 4, 4]), one([7, 6, 5, 4, 4]), one([6, 6, 6, 4, 4])],
  },
  {
    name: 'Triple shell',
    intro: 'Three shells stand between you and the Core.',
    stages: [
      { shells: [{ counts: [6, 6, 6] }, { counts: [7, 7, 6, 6] }, { counts: [8, 6, 6, 3, 3] }] },
      { shells: [{ counts: [7, 7, 6, 6] }, { counts: [6, 6, 6, 6], stones: 2 }, { counts: [6, 6, 6, 4, 4] }] },
    ],
  },
  {
    name: 'Purists',
    intro: 'Five colours, almost no slack. Count before you melt.',
    stages: [one([6, 5, 5, 5, 5]), one([6, 6, 5, 5, 4]), one([6, 5, 5, 5, 5])],
  },
  {
    name: 'Six',
    intro: 'All six colours. Every one melts whole.',
    stages: [one([5, 5, 4, 4, 4, 4]), one([6, 5, 4, 4, 4, 3]), one([5, 5, 4, 4, 4, 4])],
  },
];

export const LEVELS_PER_CHAPTER = 10;

/** Chapter number (0-based) for a 1-based level number. It keeps counting past the last chapter. */
export const chapterIndex = (level: number): number => Math.floor((level - 1) / LEVELS_PER_CHAPTER);

/**
 * The chapter a level belongs to. Past the last chapter the wrinkles repeat, skipping the
 * opening tutorial chapter so an experienced player is never sent back to three-colour cubes.
 */
export function chapterOf(level: number): Chapter {
  const index = chapterIndex(level);
  if (index < CHAPTERS.length) return CHAPTERS[index];
  return CHAPTERS[1 + ((index - CHAPTERS.length) % (CHAPTERS.length - 1))];
}

/** The stage configuration and seed for a 1-based journey level. */
export function journeyStage(level: number): { seed: number; config: StageConfig } {
  const chapter = chapterOf(level);
  const within = (level - 1) % LEVELS_PER_CHAPTER;
  // Walk the chapter's configurations in order, easing in: early levels use the earlier ones.
  const index = Math.min(chapter.stages.length - 1, Math.floor((within * chapter.stages.length) / LEVELS_PER_CHAPTER));
  return { seed: hashSeed(`journey-${level}`), config: chapter.stages[index] };
}

/** "2026-11-27" for a date, in UTC so the Daily Cube changes at the same instant for everyone. */
export function dailyKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The Daily Cube: two shells, identical for everyone on a given UTC date. */
export function dailyStage(key: string): { seed: number; config: StageConfig } {
  const seed = hashSeed(`daily-${key}`);
  const first: StageConfig['shells'][number][] = [{ counts: [7, 7, 6, 6] }, { counts: [8, 6, 6, 3, 3] }, { counts: [6, 6, 6, 6], stones: 2 }];
  const second: StageConfig['shells'][number][] = [{ counts: [6, 6, 6, 4, 4] }, { counts: [8, 6, 6, 3, 3] }, { counts: [7, 6, 5, 4, 4] }];
  return { seed, config: { shells: [first[seed % first.length], second[(seed >>> 8) % second.length]] } };
}

/** Number of whole days between two daily keys (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Stars for a result: 3 at or under par, 2 within two twists per shell, otherwise 1. */
export function starsFor(twists: number, par: number, shells = 1): number {
  if (twists <= par) return 3;
  if (twists <= par + 2 * shells) return 2;
  return 1;
}

/**
 * The shareable Daily Cube result: no spoilers, just how it went.
 * `chain` holds the cascade depth of each twist (0 = nothing melted).
 */
export function shareString(key: string, twists: number, par: number, stars: number, chain: number[]): string {
  const marks = chain.map((depth) => (depth === 0 ? '▫️' : depth === 1 ? '🟡' : depth === 2 ? '🟠' : '🔴')).join('');
  return `MELTCUBE Daily ${key}\n${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${twists} twists (par ${par})\n${marks}`;
}
