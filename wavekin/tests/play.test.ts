import { describe, expect, it } from 'vitest';
import type { Item } from '../src/core/course';
import { NO_PERKS, PATH, TOOLS, type Perks } from '../src/core/meta';
import { Run } from '../src/core/run';
import { Thumb } from '../src/core/thumb';

const dt = 1 / 60;
/** A run with an empty sea, so that only what a test puts there can matter. */
const calm = (perks: Partial<Perks> = {}): Run => { const r = new Run(7, 3, { ...NO_PERKS, ...perks }); return r; };
const swim = (r: Run, secs: number, each?: () => void): string[] => { const seen: string[] = []; for (let i = 0; i < secs * 60; i++) { for (const q of r.course.items) if (!q.mine) q.done = true; each?.(); r.step(dt); for (const e of r.events) seen.push(e.type); r.events.length = 0; } return seen; };
declare module '../src/core/course' { interface Item { mine?: boolean } }
const put = (r: Run, o: Partial<Item>): Item => { r.course.extend(r.body.s + 200); const i = { ...r.course.items[0]!, x: 0, y: 0.4, s: r.body.s + 14, r: 2, half: 1, look: 0.1, phase: 6, done: false, mine: true, ...o } as Item; r.course.items.push(i); r.course.items.sort((a, b) => a.s - b.s); return i; };
/** Moves a thumb in a straight line over some frames while the run plays. */
const drag = (r: Run, th: Thumb, from: [number, number], to: [number, number], frames: number, t0: number): string[] => { const seen: string[] = []; for (let i = 1; i <= frames; i++) { th.move(from[0] + ((to[0] - from[0]) * i) / frames, from[1] + ((to[1] - from[1]) * i) / frames, t0 + i * dt, 390, r); seen.push(...swim(r, dt)); } return seen; };

describe('one thumb', () => {
  it('jumps on a swipe up from the surface, with no dive first', () => {
    const r = calm(), th = new Thumb(); swim(r, 0.5); expect(r.body.air).toBe(false); const low = r.body.y; expect(low).toBeGreaterThan(-1);
    th.down(200, 600, 0, r); drag(r, th, [200, 600], [200, 520], 5, 0); let top = -9; const seen = swim(r, 0.9, () => { top = Math.max(top, r.body.y); });
    expect(top).toBeGreaterThan(2.5); expect(r.stats.tricks).toBe(0); expect(seen).not.toContain('hit');
  });
  it('jumps from the deep too, and higher', () => {
    const r = calm(), th = new Thumb(); swim(r, 0.3); th.down(200, 400, 0, r); drag(r, th, [200, 400], [200, 580], 30, 0); swim(r, 0.5); expect(r.body.y).toBeLessThan(-5);
    drag(r, th, [200, 580], [200, 490], 5, 1.2); let top = -9; swim(r, 1.4, () => { top = Math.max(top, r.body.y); }); expect(top).toBeGreaterThan(5);
  });
  it('a slow lift only rises', () => { const r = calm(), th = new Thumb(); swim(r, 0.3); th.down(200, 600, 0, r); const seen = drag(r, th, [200, 600], [200, 520], 60, 0); expect(seen).not.toContain('jump'); });
  it('steers sideways without jumping', () => { const r = calm(), th = new Thumb(); swim(r, 0.3); th.down(200, 600, 0, r); const seen = drag(r, th, [200, 600], [280, 590], 6, 0); swim(r, 0.4); expect(seen).not.toContain('jump'); expect(r.body.x).toBeGreaterThan(2.5); });
  it('a tap uses the tool in hand', () => { const r = calm({ bag: true }), th = new Thumb(); expect(r.bag).toHaveLength(1); th.down(200, 600, 0, r); th.up(0.08, r); expect(r.bag).toHaveLength(0); expect(r.stats.tools).toBe(1); });
});

describe('things to touch', () => {
  it('every tool can be picked up and used', () => {
    TOOLS.forEach((t, k) => { const r = calm(); put(r, { kind: 'gift', look: (k + 0.5) / 4 }); expect(swim(r, 1.5)).toContain('gift'); expect(r.bag).toEqual([t.id]); r.use(); expect(r.bag).toEqual([]); if (t.id !== 'storm') expect(r.on[t.id]).toBeCloseTo(t.secs); });
  });
  it('thunder clears the way and pays for it', () => { const r = calm(); const m = put(r, { kind: 'mine', s: r.body.s + 40 }); r.bag.push('storm'); r.use(); expect(m.done).toBe(true); expect(r.stats.pearls).toBeGreaterThan(0); });
  it('a bubble takes the hit', () => { const r = calm(); put(r, { kind: 'mine' }); r.bag.push('bubble'); r.use(); const pod = r.pod; swim(r, 1.5); expect(r.pod).toBe(pod); expect(r.over).toBe(false); });
  it('barrels and chests burst into pearls, more with a treasure nose', () => {
    const haul = (kind: 'barrel' | 'chest', luck: number): number => { const r = calm({ levels: { luck } }); put(r, { kind }); expect(swim(r, 1.5)).toContain(kind); return r.stats.pearls; };
    expect(haul('barrel', 0)).toBeGreaterThan(4); expect(haul('chest', 0)).toBeGreaterThan(25); expect(haul('chest', 5)).toBeGreaterThan(haul('chest', 0) * 1.8);
  });
  it('a manta carries you above the water, then lets you go', () => {
    const r = calm(); put(r, { kind: 'manta', r: 3 }); const seen = swim(r, 2.5); expect(seen).toContain('manta'); expect(r.body.ride).toBeGreaterThan(0); expect(r.body.y).toBeGreaterThan(1.5); expect(swim(r, 7)).toContain('dismount');
  });
});

describe('friends', () => {
  it('Shelby takes a hit', () => { const r = calm({ mate: 'turtle' }); put(r, { kind: 'mine' }); const pod = r.pod; swim(r, 1.5); expect(r.pod).toBe(pod); });
  it('Pop bursts what is in the way', () => { const r = calm({ mate: 'puffer' }); swim(r, 9.5); put(r, { kind: 'mine', s: r.body.s + 20 }); const pod = r.pod; expect(swim(r, 1.5)).toContain('mate'); expect(r.pod).toBe(pod); });
  it('the path always asks for more than the step before', () => { PATH.forEach((p, i) => expect(p.at).toBeGreaterThan(PATH[i - 1]?.at ?? 0)); });
});
