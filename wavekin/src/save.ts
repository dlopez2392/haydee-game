import { LEVEL_COST, MATES, MAX_LEVEL, NO_PERKS, PATH, UPGRADES, type Mate, type Perks, type Step, type Upgrade } from './core/meta';
import { CHAPTERS, chapterOf, LEVELS, PER_CHAPTER } from './core/levels';
import type { Stats } from './core/run';
import { SKINS } from './render/kin';

export interface Settings { sound: boolean; music: boolean; haptics: boolean; calm: boolean; touch: 'calm' | 'normal' | 'quick'; quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra' }
export interface Save { v: 1; best: number; pearls: number; runs: number; skins: string[]; skin: string; goals: { id: string; tier: number; got: number }[]; done: number; daily: { day: string; best: number }; seen: string[]; settings: Settings;
  /** Every pearl ever collected, spent or not, and how many Pearl Path rewards have been claimed. */
  earned: number; path: number;
  up: Partial<Record<Upgrade, number>>; mates: Mate[]; mate: Mate | null;
  /** Levels finished: which of the three stars are home (one bit each), and the best time in seconds. */
  voyage: Record<number, { stars: number; time: number }>;
  /** Unlocked by the path: a tool at the start, pockets, the furthest world to start in, and the one chosen. */
  bag: boolean; slots: number; worlds: number; start: number }

const KEY = 'wavekin.save';
const fresh = (): Save => ({ v: 1, best: 0, pearls: 0, runs: 0, skins: ['coral'], skin: 'coral', goals: [], done: 0, daily: { day: '', best: 0 }, seen: [], earned: -1, path: 0, up: {}, mates: [], mate: null, voyage: {}, bag: false, slots: 1, worlds: 0, start: 0, settings: { sound: true, music: true, haptics: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, touch: 'normal', quality: 'auto' } });

export function load(): Save {
  const f = fresh();
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw) as Partial<Save>; Object.assign(f, s, { settings: { ...f.settings, ...s.settings } }); } } catch { /* storage may be blocked; play on without it */ }
  // saves from before the path existed: count what was banked and what was spent on kin
  if (f.earned < 0) f.earned = f.pearls + f.skins.reduce((n, id) => n + Math.max(0, SKINS.find((k) => k.id === id)?.cost ?? 0), 0);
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
  { id: 'barrels', text: (n) => `Burst ${n} barrels`, tiers: [5, 25, 80, 200, 500], total: true, of: (s) => s.barrels },
  { id: 'rings', text: (n) => `Fly through ${n} rings`, tiers: [5, 20, 50, 120, 300], total: true, of: (s) => s.rings },
  { id: 'perfect', text: (n) => `Land ${n} perfect dives`, tiers: [2, 10, 30, 80, 200], total: true, of: (s) => s.perfect },
  { id: 'metres', text: (n) => `Swim ${n} m in one run`, tiers: [700, 1300, 2000, 3200, 5000], total: false, of: (_, e) => e.metres },
  { id: 'chests', text: (n) => (n === 1 ? 'Open a treasure chest' : `Open ${n} treasure chests`), tiers: [1, 6, 20, 60, 150], total: true, of: (s) => s.chests },
  { id: 'near', text: (n) => `Get ${n} close calls`, tiers: [5, 20, 60, 150, 400], total: true, of: (s) => s.near },
  { id: 'rush', text: (n) => `Trigger ${n} Tide Rushes`, tiers: [1, 5, 15, 40, 100], total: true, of: (s) => s.rushes },
  { id: 'rides', text: (n) => (n === 1 ? 'Ride a manta' : `Ride ${n} mantas`), tiers: [1, 5, 20, 50, 120], total: true, of: (s) => s.rides },
  { id: 'streak', text: (n) => `Chain ${n} perfect dives in a row`, tiers: [2, 3, 5, 7, 10], total: false, of: (s) => s.bestStreak },
  { id: 'rescue', text: (n) => `Rescue ${n} babies`, tiers: [5, 20, 60, 150, 400], total: true, of: (s) => s.rescued },
  { id: 'tricks', text: (n) => `Do ${n} tricks in the air`, tiers: [5, 40, 120, 300, 800], total: true, of: (s) => s.tricks },
  { id: 'bonds', text: (n) => (n === 1 ? 'Befriend the Great Serpent' : `Befriend the Serpent ${n} times`), tiers: [1, 3, 8, 16, 30], total: true, of: (s) => s.bonds },
  { id: 'streams', text: (n) => (n === 1 ? 'Ride a slipstream perfectly' : `Ride ${n} slipstreams perfectly`), tiers: [1, 6, 20, 60, 150], total: true, of: (s) => s.streams ?? 0 },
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
  for (const g of s.goals) { const d = goal(g.id), v = d.of(st, e); g.got = d.total ? g.got + v : Math.max(g.got, v); const w = goalView(g); if (w.got >= w.need) { out.push({ text: w.text, pay: w.pay }); bank(s, w.pay); } }
  s.goals = s.goals.filter((g) => goalView(g).got < goalView(g).need); s.done += out.length; ensureGoals(s);
  return out;
}
// ---- pearls and what they buy
export function bank(s: Save, n: number): void { s.pearls += n; s.earned += n; }
export const levelOf = (s: Save, u: Upgrade): number => s.up[u] ?? 0;
export const nextCost = (s: Save, u: Upgrade): number | null => LEVEL_COST[levelOf(s, u)] ?? null;
export function buyLevel(s: Save, u: Upgrade): boolean { const c = nextCost(s, u); if (c === null || s.pearls < c) return false; s.pearls -= c; s.up[u] = levelOf(s, u) + 1; return true; }
export function pickMate(s: Save, m: Mate): boolean {
  if (s.mate === m) { s.mate = null; return true; }
  if (!s.mates.includes(m)) { const c = MATES.find((x) => x.id === m)!.cost; if (!c || s.pearls < c) return false; s.pearls -= c; s.mates.push(m); }
  s.mate = m; return true;
}
// ---- the Voyage
const bits = (n: number): number => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
export const ENDLESS_AT = 4;
export const wonLevel = (s: Save, id: number): boolean => !!s.voyage[id];
export const starsOf = (s: Save, id: number): number => bits(s.voyage[id]?.stars ?? 0);
export const starTotal = (s: Save): number => LEVELS.reduce((n, l) => n + starsOf(s, l.id), 0);
export const chapterOpen = (s: Save, c: number): boolean => c <= 0 || (chapterOpen(s, c - 1) && wonLevel(s, c * PER_CHAPTER - 1) && starTotal(s) >= CHAPTERS[c]!.stars);
export const levelOpen = (s: Save, id: number): boolean => chapterOpen(s, chapterOf(id)) && (id % PER_CHAPTER === 0 || wonLevel(s, id - 1));
/** Where Play takes you: the first open level not yet finished, or else the one with the most stars still to find. */
export function nextLevel(s: Save): number {
  const open = LEVELS.filter((l) => levelOpen(s, l.id)), n = open.find((l) => !wonLevel(s, l.id)); if (n) return n.id;
  return open.reduce((a, l) => (starsOf(s, l.id) < starsOf(s, a.id) ? l : a), open[0]!).id;
}
/** Endless swimming opens after the first chapter; anyone who already had a best keeps it. */
export const endlessOpen = (s: Save): boolean => s.best > 0 || wonLevel(s, ENDLESS_AT - 1);
export interface Haul { fresh: number; first: boolean; pay: number; opened: number | null }
/** Writes down a finished level. Stars add up over tries. */
export function finishLevel(s: Save, id: number, prizes: readonly number[], time: number): Haul {
  const was = s.voyage[id], had = was?.stars ?? 0, now = prizes.reduce((n, k) => (k < 0 ? n : n | (1 << k)), had), fresh = bits(now) - bits(had), closed = CHAPTERS.map((_, c) => chapterOpen(s, c));
  s.voyage[id] = { stars: now, time: was ? Math.min(was.time, time) : time };
  const pay = (was ? 0 : 40 + 8 * id) + fresh * 25; bank(s, pay); const opened = CHAPTERS.findIndex((_, c) => !closed[c] && chapterOpen(s, c));
  return { fresh, first: !was, pay, opened: opened < 0 ? null : opened };
}
/** Is there anything new worth opening the shops for? */
export const canUpgrade = (s: Save): boolean => UPGRADES.some((u) => { const c = nextCost(s, u.id); return c !== null && c <= s.pearls; });
export const canBefriend = (s: Save): boolean => MATES.some((m) => m.cost > 0 && m.cost <= s.pearls && !s.mates.includes(m.id));
export const nextStep = (s: Save): Step | null => PATH[s.path] ?? null;
export const canClaim = (s: Save): boolean => { const n = nextStep(s); return !!n && s.earned >= n.at; };
/** Hands over the next reward on the path, if it has been reached. */
export function claim(s: Save): Step | null {
  if (!canClaim(s)) return null; const p = PATH[s.path++]!, g = p.give;
  if ('pearls' in g) s.pearls += g.pearls;
  else if ('mate' in g) { if (!s.mates.includes(g.mate)) s.mates.push(g.mate); s.mate ??= g.mate; }
  else if ('skin' in g) { if (!s.skins.includes(g.skin)) s.skins.push(g.skin); s.skin = g.skin; }
  else if ('level' in g) { if (levelOf(s, g.level) < MAX_LEVEL) s.up[g.level] = levelOf(s, g.level) + 1; else s.pearls += 1000; }
  else if ('start' in g) s.worlds = Math.max(s.worlds, g.start);
  else if ('bag' in g) s.bag = true;
  else s.slots = 2;
  return p;
}
/** The daily tide is a fair race: everyone swims it without extras. */
export const perksOf = (s: Save, fair = false): Perks => (fair ? NO_PERKS : { levels: s.up, mate: s.mate, bag: s.bag, slots: s.slots });
/** Every five goals you begin with one more baby, up to four. */
export const startPod = (s: Save): number => Math.min(4, 1 + Math.floor(s.done / 5));
export const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const daySeed = (day: string): number => [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
