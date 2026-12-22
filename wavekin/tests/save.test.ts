import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Stats } from '../src/core/run';
const stats = (o: Partial<Stats> = {}): Stats => ({ pearls: 0, rings: 0, rescued: 0, near: 0, perfect: 0, bestStreak: 0, rushes: 0, maxPod: 1, barrels: 0, chests: 0, rides: 0, tools: 0, ...o }) as Stats;
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }); });

describe('progress', async () => {
  const { load, store, settle, goalView, startPod, daySeed, GOALS, bank, buyLevel, pickMate, claim, canClaim, perksOf, nextCost } = await import('../src/save');
  it('works when storage is blocked', () => { const s = load(); expect(s.goals).toHaveLength(3); expect(() => store(s)).not.toThrow(); });
  it('adds up totals across runs, pays out and deals a new goal', () => {
    const s = load(), end = { score: 0, metres: 0, biome: 0 }; const g = s.goals.find((x) => x.id === 'pearls')!; const { need, pay } = goalView(g);
    expect(settle(s, stats({ pearls: need - 1 }), end)).toHaveLength(0); const won = settle(s, stats({ pearls: 1 }), end);
    expect(won).toHaveLength(1); expect(s.pearls).toBe(pay); expect(s.goals).toHaveLength(3); expect(new Set(s.goals.map((x) => x.id)).size).toBe(3);
  });
  it('always has a next goal until every tier is done, then stops cleanly', () => {
    const s = load(), all = stats({ pearls: 1e6, rings: 1e6, rescued: 1e6, near: 1e6, perfect: 1e6, bestStreak: 99, rushes: 1e6, maxPod: 12, barrels: 1e6, chests: 1e6, rides: 1e6, streams: 1e6 }); let n = 0;
    while (s.goals.length && n++ < 200) settle(s, all, { score: 1e9, metres: 1e6, biome: 0 });
    expect(s.goals).toHaveLength(0); expect(s.done).toBe(GOALS.length * 5); expect(startPod(s)).toBe(4);
  });
  it('gives everyone the same daily seed', () => { expect(daySeed('2026-12-22')).toBe(daySeed('2026-12-22')); expect(daySeed('2026-12-22')).not.toBe(daySeed('2026-12-23')); });
  it('upgrades cost pearls, stop at the top and never go into debt', () => {
    const s = load(); expect(buyLevel(s, 'reach')).toBe(false); bank(s, 1e5); for (let i = 0; i < 9; i++) buyLevel(s, 'reach'); expect(s.up.reach).toBe(5); expect(nextCost(s, 'reach')).toBeNull(); expect(s.pearls).toBe(1e5 - 3430);
  });
  it('friends are bought once, then come and go for free', () => {
    const s = load(); bank(s, 400); expect(pickMate(s, 'turtle')).toBe(false); expect(pickMate(s, 'puffer')).toBe(true); expect(s.pearls).toBe(0); pickMate(s, 'puffer'); expect(s.mate).toBeNull(); expect(pickMate(s, 'puffer')).toBe(true); expect(s.mate).toBe('puffer');
  });
  it('the Pearl Path pays out every step once, and spending does not set it back', () => {
    const s = load(); expect(claim(s)).toBeNull(); bank(s, 30000); s.pearls = 0; let n = 0; while (canClaim(s)) { claim(s); n++; } expect(n).toBe(14); expect(claim(s)).toBeNull();
    expect(s.mates.sort()).toEqual(['drake', 'turtle']); expect(s.skins).toEqual(expect.arrayContaining(['sunset', 'nebula', 'leviathan'])); expect(s.worlds).toBe(3); expect(perksOf(s)).toMatchObject({ bag: true, slots: 2, levels: { reach: 1, spring: 1 } }); expect(perksOf(s, true)).toMatchObject({ bag: false, slots: 1, mate: null });
  });
  it('an old save keeps its pearls and is credited for what it spent', () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ v: 1, pearls: 500, best: 9, skins: ['coral', 'reef'], skin: 'reef' }), setItem: () => {} }); const s = load(); expect(s.pearls).toBe(500); expect(s.earned).toBeGreaterThan(500); expect(s.up).toEqual({}); expect(s.goals).toHaveLength(3);
  });
});
