import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bot, SKILLS } from '../src/core/bot';
import { HAZARDS, NET_TOP } from '../src/core/course';
import { CHAPTERS, goalText, LEVELS, PER_CHAPTER, type Level } from '../src/core/levels';
import { HEARTS, Run } from '../src/core/run';
import { ROOF, Stage } from '../src/core/stage';
import { LOOKS } from '../src/render/biomes';

const DT = 1 / 60;
const swim = (l: Level, seed: number): Run => { let q = seed; const rnd = (): number => ((q = (q * 16807) % 2147483647) - 1) / 2147483646; const r = Run.voyage(l), b = new Bot(r, SKILLS.expert, rnd); while (!r.over && r.time < 200) { b.update(); r.step(DT); r.events.length = 0; } return r; };
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined }); });

describe('the Voyage', () => {
  it('has four levels to a chapter, each with a name, a goal and a place of its own', () => {
    expect(LEVELS).toHaveLength(CHAPTERS.length * PER_CHAPTER); expect(new Set(LEVELS.map((l) => l.name)).size).toBe(LEVELS.length);
    for (const l of LEVELS) { expect(LOOKS[l.look], l.name).toBeDefined(); expect(goalText(l)).not.toBe(''); } expect(new Set(LEVELS.map((l) => l.look)).size).toBeGreaterThanOrEqual(17);
  });
  it('never sends you to the same place twice running', () => { LEVELS.forEach((l, i) => { const n = LEVELS[i + 1]; if (n) expect([l.look, l.goal.kind]).not.toEqual([n.look, n.goal.kind]); }); });
  it('every level ends, holds three stars and enough of what it asks for', () => {
    for (const l of LEVELS) {
      const s = new Stage(l); expect(s.finish, l.name).toBeGreaterThan(600); expect(s.finish, l.name).toBeLessThan(2200); expect(s.prizes, l.name).toHaveLength(3); expect(new Set(s.prizes).size).toBe(3);
      if ('need' in l.goal) { const k = { rescue: 'kin', hoops: 'ring', orbs: 'orb' }[l.goal.kind]; expect(s.items.filter((i) => i.kind === k).length, l.name).toBeGreaterThanOrEqual(l.goal.need + 2); }
      for (const i of s.items) { expect(i.s, l.name).toBeLessThan(s.finish); if (HAZARDS.has(i.kind)) expect(i.s, `${l.name}: ${i.kind}`).toBeGreaterThan(30); }
      for (const c of s.caves) expect(c.to).toBeLessThan(s.finish);
    }
  });
  it.each(LEVELS.map((l) => [l.id + 1, l.name, l] as const))('level %i, %s, can be finished by a good player', (_, __, l) => { const n = [3, 4, 5].filter((q) => swim(l, q * 7919).won).length; expect(n).toBeGreaterThanOrEqual(2); });
  it('punishes sleeping: nobody finishes past the first level without steering', () => { for (const l of LEVELS.slice(1)) { const r = Run.voyage(l); while (!r.over && r.time < 200) { r.step(DT); r.events.length = 0; } expect(r.won, l.name).toBe(false); } });
  it('takes a heart a hit, then ends, and carries on once with two', () => {
    const r = Run.voyage(LEVELS[0]!), hit = (): void => { r.safe = 0; r.course.items.push({ ...r.course.items[0]!, id: 9e6 + r.hearts, kind: 'mine', x: r.body.x, y: r.body.y, s: r.body.s + 0.6, r: 1, half: 1, done: false }); r.course.items.sort((a, b) => a.s - b.s); for (let i = 0; i < 12; i++) r.step(DT); };
    expect(r.hearts).toBe(HEARTS); hit(); expect(r.hearts).toBe(HEARTS - 1); hit(); hit(); expect(r.over).toBe(true); expect(r.lost).toBe('hearts'); r.revive(); expect(r.over).toBe(false); expect(r.hearts).toBe(2);
  });
  it('a chaser catches whoever dawdles', () => { const r = Run.voyage(LEVELS[3]!); while (!r.over && r.time < 60) { r.body.y = -3; r.safe = 1; r.course.items.length = 0; r.step(DT); } expect(r.lost).toBe('caught'); });
  it('rock overhead keeps you down', () => { const l = LEVELS.find((q) => q.look === 'halls')!, r = Run.voyage(l), c = r.stage!.caves[0]!; r.body.s = c.from + 20; r.course.items.length = 0; r.release(); for (let i = 0; i < 90; i++) { r.flick(); r.step(DT); expect(r.body.y).toBeLessThan(ROOF + 1.2); } });
  it('nets can be leapt over', () => { expect(NET_TOP).toBeLessThan(5); });
});

describe('the map', async () => {
  const S = await import('../src/save');
  it('opens one level at a time, and a chapter when there are stars enough', () => {
    const s = S.load(); expect(S.levelOpen(s, 0)).toBe(true); expect(S.levelOpen(s, 1)).toBe(false); expect(S.nextLevel(s)).toBe(0); expect(S.endlessOpen(s)).toBe(false);
    for (let i = 0; i < 4; i++) S.finishLevel(s, i, [], 40); expect(S.endlessOpen(s)).toBe(true); expect(S.chapterOpen(s, 1)).toBe(false); expect(S.levelOpen(s, 4)).toBe(false); expect(S.nextLevel(s)).toBe(0);
    S.finishLevel(s, 0, [0, 1, 2], 40); expect(S.finishLevel(s, 1, [2], 40).opened).toBe(1); expect(S.starTotal(s)).toBe(4); expect(S.nextLevel(s)).toBe(4);
  });
  it('adds up stars over tries, pays for each once and keeps the best time', () => {
    const s = S.load(), a = S.finishLevel(s, 0, [0], 50); expect(a).toMatchObject({ fresh: 1, first: true }); const b = S.finishLevel(s, 0, [0, 2], 60); expect(b).toMatchObject({ fresh: 1, first: false, pay: 25 }); expect(S.finishLevel(s, 0, [0, 2], 45).pay).toBe(0);
    expect(S.starsOf(s, 0)).toBe(2); expect(s.voyage[0]!.time).toBe(45); expect(s.earned).toBe(s.pearls);
  });
  it('an old save starts the Voyage at the beginning and keeps Endless', () => { vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ v: 1, pearls: 500, best: 9000 }), setItem: () => undefined }); const s = S.load(); expect(S.nextLevel(s)).toBe(0); expect(S.endlessOpen(s)).toBe(true); expect(s.pearls).toBe(500); });
});
