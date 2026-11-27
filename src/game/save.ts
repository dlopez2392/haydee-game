/**
 * Local saves: journey stars, Daily Cube results and streak, and settings.
 * Everything lives in localStorage on this device. Storage can be missing or full (private
 * windows, embedded frames), so every access is guarded and the game works without it.
 */

import { daysBetween } from '../core/journey';

const KEY = 'meltcube.save.v1';

export type QualitySetting = 'auto' | 'high' | 'low';

export interface Settings {
  sound: boolean;
  haptics: boolean;
  /** null = follow the system's prefers-reduced-motion. */
  reduceMotion: boolean | null;
  quality: QualitySetting;
}

export interface DailyResult {
  stars: number;
  twists: number;
  par: number;
  chain: number[];
  rewinds: number;
}

interface SaveData {
  /** stars[level] for 1-based journey levels; best result kept. */
  journey: Record<string, { stars: number; twists: number }>;
  daily: Record<string, DailyResult>;
  streak: { current: number; best: number; last: string | null };
  settings: Settings;
}

const defaults = (): SaveData => ({
  journey: {},
  daily: {},
  streak: { current: 0, best: 0, last: null },
  settings: { sound: true, haptics: true, reduceMotion: null, quality: 'auto' },
});

export class Save {
  private data: SaveData;

  constructor() {
    this.data = defaults();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveData>;
        const base = defaults();
        this.data = {
          journey: parsed.journey ?? base.journey,
          daily: parsed.daily ?? base.daily,
          streak: { ...base.streak, ...parsed.streak },
          settings: { ...base.settings, ...parsed.settings },
        };
      }
    } catch {
      // Unreadable or unavailable: start fresh in memory.
    }
  }

  private write(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Could not persist; progress lasts for this visit only.
    }
  }

  // ---------------------------------------------------------- settings

  get settings(): Settings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<Settings>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.write();
  }

  // ----------------------------------------------------------- journey

  journeyStars(level: number): number {
    return this.data.journey[level]?.stars ?? 0;
  }

  /** The furthest level the player may start: one past the highest level cleared. */
  get unlocked(): number {
    let highest = 0;
    for (const key of Object.keys(this.data.journey)) highest = Math.max(highest, Number(key));
    return highest + 1;
  }

  get totalStars(): number {
    return Object.values(this.data.journey).reduce((sum, r) => sum + r.stars, 0);
  }

  /** Record a cleared journey level, keeping the best result. Returns true if it is a new best. */
  recordJourney(level: number, stars: number, twists: number): boolean {
    const old = this.data.journey[level];
    if (old && (old.stars > stars || (old.stars === stars && old.twists <= twists))) return false;
    this.data.journey[level] = { stars, twists };
    this.write();
    return true;
  }

  // ------------------------------------------------------------- daily

  dailyResult(key: string): DailyResult | null {
    return this.data.daily[key] ?? null;
  }

  /**
   * Record today's Daily Cube. The first clear of a day extends the streak; replays can only
   * improve the stored result. A streak survives only if yesterday was also played.
   */
  recordDaily(key: string, result: DailyResult): void {
    const old = this.data.daily[key];
    if (!old) {
      const streak = this.data.streak;
      const gap = streak.last ? daysBetween(streak.last, key) : Infinity;
      if (gap === 1) streak.current += 1;
      else if (gap !== 0) streak.current = 1;
      streak.best = Math.max(streak.best, streak.current);
      streak.last = key;
    }
    if (!old || result.stars > old.stars || (result.stars === old.stars && result.twists < old.twists)) {
      this.data.daily[key] = result;
    }
    this.write();
  }

  /** The streak as of a given day: it lapses if neither that day nor the day before was played. */
  streakOn(key: string): number {
    const { current, last } = this.data.streak;
    if (!last) return 0;
    return daysBetween(last, key) <= 1 ? current : 0;
  }

  get bestStreak(): number {
    return this.data.streak.best;
  }

  /** Cache for generated stages (the Daily Cube and levels beyond the built-in pack). */
  cached<T>(name: string): T | null {
    try {
      const raw = localStorage.getItem(`meltcube.cache.${name}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  cache(name: string, value: unknown): void {
    try {
      localStorage.setItem(`meltcube.cache.${name}`, JSON.stringify(value));
    } catch {
      // Not cached; it will be generated again next time.
    }
  }

  reset(): void {
    const settings = this.data.settings;
    this.data = defaults();
    this.data.settings = settings;
    this.write();
  }
}
