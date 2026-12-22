import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bot, SKILLS } from '../src/core/bot';
import { HAZARDS, NET_TOP, room, where } from '../src/core/course';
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

describe('surging, forks and finales', () => {
  const idle = (l = LEVELS[0]!): Run => { const r = Run.voyage(l); r.course.items.length = 0; r.body.y = -5; return r; };
  const put = (r: Run, o: object): void => { r.course.items.push({ id: 9e6 + r.course.items.length, kind: 'pillar', x: r.body.x, y: r.body.y, s: r.body.s + 8, r: 1.4, half: 1.4, amp: 0, rate: 0, phase: 0, look: 0, done: false, ...o } as never); };
  const go = (r: Run, t: number): string[] => { const seen: string[] = []; for (let i = 0; i < t * 60; i++) { r.step(DT); seen.push(...r.events.map((e) => e.type)); r.events.length = 0; } return seen; };
  it('a tap in the water spends a surge and breaks what is ahead; without one it hurts', () => {
    const r = idle(); expect(Math.floor(r.surge)).toBe(1); put(r, {}); r.tap(); expect(go(r, 0.8)).toContain('smash'); expect(r.hearts).toBe(HEARTS); expect(r.surge).toBeLessThan(1);
    const q = idle(); q.surge = 0; put(q, {}); q.tap(); expect(q.surging).toBe(0); go(q, 0.8); expect(q.hearts).toBe(HEARTS - 1);
  });
  it('never holds more than three, and a bolt gives a whole one', () => { const r = idle(); r.surge = 0.5; put(r, { kind: 'charge', r: 1.6 }); expect(go(r, 0.8)).toContain('charge'); expect(Math.floor(r.surge)).toBe(1); for (let i = 0; i < 6; i++) { put(r, { kind: 'charge', r: 1.6, x: r.body.x, y: r.body.y }); go(r, 0.7); } expect(r.surge).toBeLessThanOrEqual(3); });
  it('a star in crystal only opens to a surge', () => {
    const at = (surge: boolean): Run => { const r = idle(); r.surge = surge ? 1 : 0; put(r, { kind: 'star', shell: true, look: 0, r: 1.6 }); if (surge) r.tap(); go(r, 0.9); return r; };
    expect(at(true).prizes.length).toBe(1); expect(at(false).prizes.length).toBe(0);
  });
  it('is not part of Endless', () => { const r = new Run(1); r.body.y = -5; r.tap(); expect(r.surging).toBe(0); });
  it('every level has a named finale in its last half, and most ask you to choose a way', () => {
    for (const l of LEVELS) { const s = new Stage(l); expect(l.end.name, l.name).not.toBe(''); expect(s.finale / s.finish, l.name).toBeGreaterThan(0.5); expect(s.finale / s.finish, l.name).toBeLessThan(0.85); }
    expect(LEVELS.filter((l) => new Stage(l).items.some((i) => i.kind === 'ridge')).length).toBeGreaterThanOrEqual(14);
  });
});

describe('slipstreams and landmarks', () => {
  const lay = (r: Run): void => { const b = r.body; for (let k = 0; k < 14; k++) r.course.items.push({ id: 9e6 + k, kind: 'flow', x: b.x, y: -3, s: b.s + 10 + k * 3.2, r: 2.2, half: 1, amp: 0, phase: 0, look: 0, done: false, run: 1, nth: k, of: 14 }); };
  const ride = (y: number): Run & { seen: { type: string; clean?: boolean }[] } => { const r = Run.voyage(LEVELS[0]!); r.course.items.length = 0; r.body.y = -3; lay(r); const seen: { type: string; clean?: boolean }[] = []; r.surge = 0; for (let i = 0; i < 210; i++) { r.body.y = y; r.body.vy = 0; r.step(DT); seen.push(...r.events); r.events.length = 0; } return Object.assign(r, { seen }); };
  it('riding one from end to end fills the surge and counts; ignoring it costs nothing', () => {
    const a = ride(-3), b = ride(-8); expect(a.seen.find((e) => e.type === 'ride')?.clean).toBe(true); expect(a.stats.streams).toBe(1); expect(a.surge).toBeGreaterThan(0.5); expect(a.body.s).toBeGreaterThan(b.body.s);
    expect(b.seen.some((e) => e.type === 'ride')).toBe(false); expect(b.surge).toBe(0); expect(b.hearts).toBe(HEARTS);
  });
  it('every level has at least two whole ones, with nothing dangerous inside', () => {
    for (const l of LEVELS) {
      const s = new Stage(l), f = s.items.filter((i) => i.kind === 'flow'); expect(new Set(f.map((i) => i.run)).size, l.name).toBeGreaterThanOrEqual(2);
      for (const i of f) { expect(f.filter((q) => q.run === i.run)).toHaveLength(i.of!); for (const h of s.items) if (HAZARDS.has(h.kind) && Math.abs(h.s - i.s) < 12) expect(room(h, where(h, 0, i.s, { s: 0, x: 0, y: 0 }), i.x, i.y, i.s), `${l.name}: ${h.kind} at ${h.s}`).toBeGreaterThan(0.5); }
    }
  });
  it('landmarks stand clear of caves, of the last act and of anything that swings or stands', () => {
    const seen = new Set<string>(); for (const l of LEVELS) { const s = new Stage(l); if (!s.marks.length) continue; const a = Math.min(...s.marks.map((m) => m.s)), b = Math.max(...s.marks.map((m) => m.s)); s.marks.forEach((m) => seen.add(m.m)); if (l.id !== 2) expect(b, l.name).toBeLessThan(s.finale); for (const c of s.caves) expect(b < c.from || a > c.to).toBe(true); }
    expect([...seen].sort()).toEqual(['colossus', 'hold', 'mast', 'rib', 'roots', 'skull', 'stern']);
  });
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
