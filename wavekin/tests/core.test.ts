import { describe, expect, it } from 'vitest';
import { Bot, SKILLS } from '../src/core/bot';
import { BIOME_LENGTH, biomeAt, Course, HAZARDS } from '../src/core/course';
import { cruise, FLOOR, LANE, newBody, stepBody } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';

const DT = 1 / 60;
const play = (seed: number, secs: number, skill = SKILLS.expert): Run => { const r = new Run(seed), rnd = new Rng(seed), b = new Bot(r, skill, () => rnd.next()); while (!r.over && r.time < secs) { b.update(); r.step(DT); r.events.length = 0; } return r; };

describe('swimming', () => {
  it('dives while held and leaps clear of the water on release', () => {
    const b = newBody(); let low = 0, high = 0;
    for (let i = 0; i < 45; i++) { stepBody(b, true, 0, DT, false); low = Math.min(low, b.y); }
    for (let i = 0; i < 120; i++) { stepBody(b, false, 0, DT, false); high = Math.max(high, b.y); }
    expect(low).toBeLessThan(-3); expect(high).toBeGreaterThan(2.5);
  });
  it('stays inside the lane and above the seabed whatever the thumb does', () => {
    const b = newBody(), r = new Rng(3);
    for (let i = 0; i < 6000; i++) { stepBody(b, r.next() < 0.7, (r.next() * 2 - 1) * 40, DT, false); expect(Math.abs(b.x)).toBeLessThanOrEqual(LANE + 0.01); expect(b.y).toBeGreaterThanOrEqual(FLOOR - 0.01); expect(Number.isFinite(b.vy)).toBe(true); }
  });
  it('gets faster, but never without limit', () => { expect(cruise(3000)).toBeGreaterThan(cruise(0)); expect(cruise(1e7)).toBeLessThanOrEqual(43.01); });
});

describe('course', () => {
  it('is the same for the same seed and different for another', () => {
    const list = (seed: number): string => { const c = new Course(seed); c.extend(1200); return JSON.stringify(c.items.map((i) => [i.kind, i.s.toFixed(2), i.x.toFixed(2)])); };
    expect(list(5)).toBe(list(5)); expect(list(5)).not.toBe(list(6));
  });
  it('offers hazards, rings, pearls and rescues in every stretch', () => {
    for (const seed of [1, 2, 3, 4]) { const c = new Course(seed); c.extend(4000); for (let s = 600; s < 4000; s += 600) { const k = new Set(c.items.filter((i) => i.s >= s && i.s < s + 600).map((i) => i.kind)); expect(k.has('pearl')).toBe(true); expect(k.has('ring')).toBe(true); expect([...k].some((q) => HAZARDS.has(q))).toBe(true); } expect(c.items.some((i) => i.kind === 'kin')).toBe(true); }
  });
  it('starts gently: nothing dangerous in the first seconds', () => { for (let seed = 1; seed < 20; seed++) { const c = new Course(seed); c.extend(400); expect(Math.min(...c.items.filter((i) => HAZARDS.has(i.kind)).map((i) => i.s))).toBeGreaterThan(90); } });
  it('changes world on schedule', () => { expect(biomeAt(0)).toBe(0); expect(biomeAt(BIOME_LENGTH + 1)).toBe(1); });
});

describe('a run', () => {
  it('can be survived for a long time by a careful player, so the course is fair', () => { for (const seed of [11, 12, 13]) expect(play(seed, 60).time).toBeGreaterThan(55); });
  it('ends quickly when nobody is playing', () => { const r = new Run(9); while (!r.over && r.time < 240) { r.step(DT); r.events.length = 0; } expect(r.over).toBe(true); });
  it('multiplies score by the pod and never loses points', () => { const r = new Run(4), b = new Bot(r, SKILLS.expert, () => 0.5); let last = 0; while (r.time < 30) { b.update(); r.step(DT); r.events.length = 0; expect(r.score).toBeGreaterThanOrEqual(last); last = r.score; } expect(r.mult).toBeGreaterThan(r.pod); });
  it('a hit costs half the pod, a hit with nobody left ends the run', () => {
    const r = new Run(21); const hits: { lost: number; before: number }[] = []; let pod = r.pod;
    while (!r.over && r.time < 240) { pod = r.pod; r.step(DT); for (const e of r.events) if (e.type === 'hit') hits.push({ lost: e.lost, before: pod }); r.events.length = 0; }
    expect(hits.length).toBeGreaterThan(0); for (const h of hits) expect(h.lost).toBe(Math.ceil(h.before / 2)); expect(r.pod).toBe(0);
  });
  it('gives one second wind', () => { const r = new Run(9); while (!r.over) { r.step(DT); r.events.length = 0; } r.revive(); expect(r.over).toBe(false); expect(r.revived).toBe(true); expect(r.safe).toBeGreaterThan(0); });
});
