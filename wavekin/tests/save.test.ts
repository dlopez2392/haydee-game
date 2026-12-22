import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Stats } from '../src/core/run';
const stats = (o: Partial<Stats> = {}): Stats => ({ pearls: 0, rings: 0, rescued: 0, near: 0, perfect: 0, bestStreak: 0, rushes: 0, maxPod: 1, ...o }) as Stats;
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }); });

describe('progress', async () => {
  const { load, store, settle, goalView, startPod, daySeed, GOALS } = await import('../src/save');
  it('works when storage is blocked', () => { const s = load(); expect(s.goals).toHaveLength(3); expect(() => store(s)).not.toThrow(); });
  it('adds up totals across runs, pays out and deals a new goal', () => {
    const s = load(), end = { score: 0, metres: 0, biome: 0 }; const g = s.goals.find((x) => x.id === 'pearls')!; const { need, pay } = goalView(g);
    expect(settle(s, stats({ pearls: need - 1 }), end)).toHaveLength(0); const won = settle(s, stats({ pearls: 1 }), end);
    expect(won).toHaveLength(1); expect(s.pearls).toBe(pay); expect(s.goals).toHaveLength(3); expect(new Set(s.goals.map((x) => x.id)).size).toBe(3);
  });
  it('always has a next goal until every tier is done, then stops cleanly', () => {
    const s = load(), all = stats({ pearls: 1e6, rings: 1e6, rescued: 1e6, near: 1e6, perfect: 1e6, bestStreak: 99, rushes: 1e6, maxPod: 12 }); let n = 0;
    while (s.goals.length && n++ < 200) settle(s, all, { score: 1e9, metres: 1e6, biome: 0 });
    expect(s.goals).toHaveLength(0); expect(s.done).toBe(GOALS.length * 5); expect(startPod(s)).toBe(4);
  });
  it('gives everyone the same daily seed', () => { expect(daySeed('2026-12-22')).toBe(daySeed('2026-12-22')); expect(daySeed('2026-12-22')).not.toBe(daySeed('2026-12-23')); });
});
