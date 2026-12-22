import type { Stats } from './core/run';

export interface Settings { sound: boolean; music: boolean; haptics: boolean; calm: boolean; quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra' }
export interface Save { v: 1; best: number; pearls: number; runs: number; skins: string[]; skin: string; goals: { id: string; tier: number; got: number }[]; done: number; daily: { day: string; best: number }; seen: string[]; settings: Settings }

const KEY = 'wavekin.save';
const fresh = (): Save => ({ v: 1, best: 0, pearls: 0, runs: 0, skins: ['coral'], skin: 'coral', goals: [], done: 0, daily: { day: '', best: 0 }, seen: [], settings: { sound: true, music: true, haptics: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'auto' } });

export function load(): Save {
  const f = fresh();
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw) as Partial<Save>; Object.assign(f, s, { settings: { ...f.settings, ...s.settings } }); } } catch { /* storage may be blocked; play on without it */ }
  ensureGoals(f);
  return f;
}
export function store(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* as above */ } }

// ---- goals: three at a time, each with rising tiers
interface Goal { id: string; text: (n: number) => string; tiers: number[]; total: boolean; of: (s: Stats, e: RunEnd) => number }
export interface RunEnd { score: number; metres: number; biome: number }
export const GOALS: Goal[] = [
  { id: 'pearls', text: (n) => `Collect ${n} pearls`, tiers: [80, 300, 800, 2000, 5000], total: true, of: (s) => s.pearls },
  { id: 'pod', text: (n) => `Lead a pod of ${n}`, tiers: [3, 5, 7, 9, 12], total: false, of: (s) => s.maxPod },
  { id: 'rings', text: (n) => `Fly through ${n} rings`, tiers: [5, 20, 50, 120, 300], total: true, of: (s) => s.rings },
  { id: 'perfect', text: (n) => `Land ${n} perfect dives`, tiers: [2, 10, 30, 80, 200], total: true, of: (s) => s.perfect },
  { id: 'metres', text: (n) => `Swim ${n} m in one run`, tiers: [700, 1300, 2000, 3200, 5000], total: false, of: (_, e) => e.metres },
  { id: 'near', text: (n) => `Get ${n} close calls`, tiers: [5, 20, 60, 150, 400], total: true, of: (s) => s.near },
  { id: 'rush', text: (n) => `Trigger ${n} Tide Rushes`, tiers: [1, 5, 15, 40, 100], total: true, of: (s) => s.rushes },
  { id: 'streak', text: (n) => `Chain ${n} perfect dives in a row`, tiers: [2, 3, 5, 7, 10], total: false, of: (s) => s.bestStreak },
  { id: 'rescue', text: (n) => `Rescue ${n} babies`, tiers: [5, 20, 60, 150, 400], total: true, of: (s) => s.rescued },
  { id: 'tricks', text: (n) => `Do ${n} tricks in the air`, tiers: [5, 40, 120, 300, 800], total: true, of: (s) => s.tricks },
  { id: 'bonds', text: (n) => (n === 1 ? 'Befriend the Great Serpent' : `Befriend the Serpent ${n} times`), tiers: [1, 3, 8, 16, 30], total: true, of: (s) => s.bonds },
  { id: 'score', text: (n) => `Score ${n.toLocaleString('en')}`, tiers: [10000, 40000, 120000, 300000, 1000000], total: false, of: (_, e) => e.score },
];
const goal = (id: string): Goal => GOALS.find((g) => g.id === id)!;
export function ensureGoals(s: Save): void {
  s.goals = s.goals.filter((g) => GOALS.some((x) => x.id === g.id));
  let k = s.done;
  for (let guard = 0; s.goals.length < 3 && guard < 200; guard++, k++) {
    const g = GOALS[k % GOALS.length]!, tier = Math.floor(k / GOALS.length);
    if (tier < g.tiers.length && !s.goals.some((x) => x.id === g.id)) s.goals.push({ id: g.id, tier, got: 0 });
    if (tier >= 5) break;
  }
}
export const goalView = (g: { id: string; tier: number; got: number }): { text: string; got: number; need: number; pay: number } => {
  const d = goal(g.id), need = d.tiers[g.tier]!; return { text: d.text(need), got: Math.min(need, g.got), need, pay: 60 * (g.tier + 1) };
};
/** Banks a run. Returns the goals it finished. */
export function settle(s: Save, st: Stats, e: RunEnd): { text: string; pay: number }[] {
  const out: { text: string; pay: number }[] = [];
  for (const g of s.goals) { const d = goal(g.id), v = d.of(st, e); g.got = d.total ? g.got + v : Math.max(g.got, v); const w = goalView(g); if (w.got >= w.need) { out.push({ text: w.text, pay: w.pay }); s.pearls += w.pay; } }
  s.goals = s.goals.filter((g) => goalView(g).got < goalView(g).need); s.done += out.length; ensureGoals(s);
  return out;
}
/** Every five goals you begin with one more baby, up to four. */
export const startPod = (s: Save): number => Math.min(4, 1 + Math.floor(s.done / 5));
export const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const daySeed = (day: string): number => [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
