import { describe, expect, it } from 'vitest';
import { Bot, SKILLS } from '../src/core/bot';
import { BIOME_LENGTH, biomeAt, Course, gateNear, HAZARDS, type Kind } from '../src/core/course';
import { cruise, FLOOR, LANE, newBody, stepBody } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { Run, type GameEvent } from '../src/core/run';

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
  it('can be survived for a long time by a careful player, so the course is fair', () => { for (const seed of [11, 12, 13]) expect(play(seed, 60).time).toBeGreaterThan(55); }, 30_000);
  it('ends quickly when nobody is playing', () => { const r = new Run(9); while (!r.over && r.time < 240) { r.step(DT); r.events.length = 0; } expect(r.over).toBe(true); });
  it('multiplies score by the pod and never loses points', () => { const r = new Run(4), b = new Bot(r, SKILLS.expert, () => 0.5); let last = 0; while (r.time < 30) { b.update(); r.step(DT); r.events.length = 0; expect(r.score).toBeGreaterThanOrEqual(last); last = r.score; } expect(r.mult).toBeGreaterThan(r.pod); });
  it('a hit costs half the pod, a hit with nobody left ends the run', () => {
    const r = new Run(21); const hits: { lost: number; before: number }[] = []; let pod = r.pod;
    while (!r.over && r.time < 240) { pod = r.pod; r.step(DT); for (const e of r.events) if (e.type === 'hit') hits.push({ lost: e.lost, before: pod }); r.events.length = 0; }
    expect(hits.length).toBeGreaterThan(0); for (const h of hits) expect(h.lost).toBe(Math.ceil(h.before / 2)); expect(r.pod).toBe(0);
  });
  it('gives one second wind', () => { const r = new Run(9); while (!r.over) { r.step(DT); r.events.length = 0; } r.revive(); expect(r.over).toBe(false); expect(r.revived).toBe(true); expect(r.safe).toBeGreaterThan(0); });
});

/** Drops the swimmer just before the first item of a kind, lined up with it, and lets go. */
function meet(kind: Kind, set: (r: Run) => void = () => undefined, seed = 3): { r: Run; ev: GameEvent[] } {
  const r = new Run(seed); r.course.extend(BIOME_LENGTH * 4); const i = r.course.items.find((q) => q.kind === kind)!;
  for (const q of r.course.items) if (HAZARDS.has(q.kind)) q.done = true;
  r.body.s = i.s - 4; r.body.x = r.targetX = i.x; set(r); const ev: GameEvent[] = [];
  for (let k = 0; k < 30; k++) { r.step(DT); ev.push(...r.events.splice(0)); }
  return { r, ev };
}
describe('powers', () => {
  it('stands a Tide Gate with three different offers in the middle of every world, with clear water around it', () => {
    for (const seed of [1, 2, 3]) {
      const c = new Course(seed); c.extend(BIOME_LENGTH * 4); const gates = c.items.filter((i) => i.kind === 'gate').slice(0, 4);
      expect(gates.map((g) => g.s)).toEqual([310, 930, 1550, 2170]);
      for (const g of gates) { expect(new Set(new Run(seed).offers(g)).size).toBe(3); expect(gateNear(g.s)).toBe(g.s); expect(c.items.some((i) => HAZARDS.has(i.kind) && Math.abs(i.s - g.s) < 24)).toBe(false); }
    }
  });
  it('gives the power of the lane you swim through', () => {
    for (const [lane, x] of [[0, -5], [1, 0], [2, 5]] as const) { const { r, ev } = meet('gate', (q) => { q.body.x = q.targetX = x; }); const e = ev.find((q) => q.type === 'boon'); expect(e && e.type === 'boon' && e.lane).toBe(lane); expect(r.stats.boons).toBe(1); }
  });
  it('never offers a power you already hold in full', () => { const { r } = meet('gate'), g = r.course.items.find((i) => i.kind === 'gate')!; r.boons = {}; const first = r.offers(g)[0]!; r.boons[first] = 3; expect(r.offers(g)).not.toContain(first); expect(r.offers(g).length).toBe(3); });
  it('a Guardian Shell takes one hit in place of the pod', () => {
    const r = new Run(21); r.shells = 1; let blocked = 0; const pod = r.pod;
    while (!blocked && r.time < 200) { r.step(DT); for (const e of r.events.splice(0)) { if (e.type === 'shield') blocked++; expect(e.type).not.toBe('hit'); } }
    expect(r.pod).toBeGreaterThanOrEqual(pod); expect(r.shells).toBe(0);
  });
});
describe('toys and tricks', () => {
  it('a geyser throws you high', () => { const { r, ev } = meet('geyser'); expect(ev.some((e) => e.type === 'geyser')).toBe(true); expect(r.body.y).toBeGreaterThan(5); });
  it('a bell bounces you only when you fall on it', () => {
    expect(meet('bell', (r) => { r.body.air = true; r.body.y = 1.6; r.body.vy = -8; }).ev.some((e) => e.type === 'bell')).toBe(true);
    expect(meet('bell', (r) => { r.body.y = -5; }).ev.some((e) => e.type === 'bell')).toBe(false);
  });
  it('a whirl speeds you up', () => { const { r } = meet('whirl', (q) => { q.body.y = q.course.items.find((i) => i.kind === 'whirl')!.y; }); expect(r.body.boost).toBeGreaterThan(1); });
  it('flicks roll and flutter in the air only, and flutter once a leap', () => {
    const r = new Run(2); expect(r.trick('left')).toBe(false);
    r.body.air = true; r.body.airTime = 0.2; r.body.y = 4; r.body.vy = -2; expect(r.trick('up')).toBe(true); expect(r.body.vy).toBeGreaterThan(8);
    r.time += 1; expect(r.trick('up')).toBe(false); expect(r.trick('right')).toBe(true); expect(r.tricks).toBe(2);
  });
  it('the great serpent comes with five stars, and four befriend it', () => {
    for (const seed of [1, 5, 8]) {
      const c = new Course(seed); c.extend(1300); const k = c.coils[0]!; expect(k).toBeTruthy(); expect(c.items.filter((i) => i.kind === 'star').length).toBe(5);
      for (const [n, want] of [[3, false], [4, true]] as const) { const r = new Run(seed); r.coil = k; r.stars = n; r.body.s = k.to - 0.1; r.course.coils.length = 0; for (const i of r.course.items) i.done = true; r.step(0.1); const e = r.events.find((q) => q.type === 'coilEnd'); expect(e && e.type === 'coilEnd' && e.bond).toBe(want); expect(r.rush > 0).toBe(want); }
    }
  });
});
