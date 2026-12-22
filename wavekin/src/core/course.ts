import { cruise, FLOOR, LANE, newBody, stepBody, type Body } from './physics';
import { Rng } from './rng';

export type Kind = 'pearl' | 'kin' | 'ring' | 'pillar' | 'mine' | 'jelly' | 'bar';

export interface Item {
  id: number; kind: Kind; s: number; x: number; y: number;
  /** Collision radius. A bar also has a half length along x. */
  r: number; half: number;
  /** Vertical bobbing. */
  amp: number; phase: number;
  /** Picks a model variant and a rotation. */
  look: number;
  /** Gone from play: collected, smashed or already passed. */
  done: boolean;
}

export const HAZARDS: ReadonlySet<Kind> = new Set<Kind>(['pillar', 'mine', 'jelly', 'bar']);

/** World themes, each this many metres long, in a loop. */
export const BIOME_LENGTH = 620;
export const BIOMES = ['lagoon', 'ember', 'glow', 'frost'] as const;
export const biomeAt = (s: number): number => Math.floor(Math.max(0, s) / BIOME_LENGTH);

export function itemY(i: Item, t: number): number {
  return i.amp ? i.y + Math.sin(t * 1.7 + i.phase) * i.amp : i.y;
}

interface Sample { s: number; x: number; y: number }
type Beat = 'leap' | 'slalom' | 'deep' | 'double' | 'gap' | 'mines' | 'feast';

/**
 * Lays the course by letting a ghost swim it first. The ghost obeys the same physics as the player,
 * pearls and rings go on its path, and hazards only go where they leave that path clear.
 */
export class Course {
  items: Item[] = [];
  readonly path: Sample[] = [];
  private ghost: Body = newBody(0);
  private tx = 0;
  private nextId = 1;
  private last: Beat = 'feast';
  private sinceKin = 60;
  private beats = 0;
  private rng: Rng;

  constructor(seed: number) {
    this.rng = new Rng(seed);
    // the opening teaches by layout: a trail at the surface, one dive, one leap through a ring
    this.swim(1.5, () => false);
    this.trail(0, 1, 2.6);
    this.leap(4.6, 0, true);
    this.leap(6, 1, false);
  }

  /** 0 at the start, approaching 1 after a few kilometres. */
  difficulty(s: number): number { return 1 - Math.exp(-s / 1150); }

  extend(until: number): void { while (this.ghost.s < until) this.beat(); }

  prune(before: number): void {
    if (this.items.length && this.items[0]!.s < before) this.items = this.items.filter((i) => i.s >= before);
    let n = 0;
    while (n < this.path.length && this.path[n]!.s < before) n++;
    if (n > 200) this.path.splice(0, n);
  }

  private add(kind: Kind, s: number, x: number, y: number, r: number, extra: Partial<Item> = {}): Item {
    const it: Item = { id: this.nextId++, kind, s, x, y, r, half: 0, amp: 0, phase: this.rng.next() * 6.28, look: this.rng.next(), done: false, ...extra };
    this.items.push(it);
    return it;
  }

  // ---- ghost driving
  private mark = 0;
  private swim(seconds: number, hold: (g: Body, t: number) => boolean, until?: (g: Body, t: number) => boolean): void {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      stepBody(this.ghost, hold(this.ghost, t), this.tx, dt);
      this.path.push({ s: this.ghost.s, x: this.ghost.x, y: this.ghost.y });
      if (until?.(this.ghost, t)) break;
    }
  }
  private begin(): void { this.mark = this.path.length; }
  private seg(a: number, b: number): Sample[] {
    const n = this.path.length - this.mark;
    return this.path.slice(this.mark + Math.floor(a * n), this.mark + Math.ceil(b * n));
  }
  private at(f: number): Sample { return this.path[Math.min(this.path.length - 1, this.mark + Math.floor(f * (this.path.length - this.mark)))]!; }
  private steer(spread = 1): void {
    const reach = 3.2 + 3 * this.rng.next();
    let t = this.ghost.x + (this.rng.chance(0.5) ? 1 : -1) * reach * spread;
    if (Math.abs(t) > LANE - 1) t = this.ghost.x - Math.sign(t) * reach * spread;
    this.tx = Math.max(1 - LANE, Math.min(LANE - 1, t));
  }

  // ---- placing
  private trail(a: number, b: number, gap: number): void {
    let next = -1;
    for (const p of this.seg(a, b)) if (p.s >= next) { this.add('pearl', p.s, p.x, p.y, 1.25); next = p.s + gap; }
  }
  private clear(s: number, x: number, y: number, kind: Kind, r: number, half = 0, amp = 0): boolean {
    const m = r + 1.5 - 0.35 * this.difficulty(s);
    for (const i of this.items) if (HAZARDS.has(i.kind) && Math.abs(i.s - s) < 6 && Math.abs(i.x - x) < 4) return false;
    for (let k = this.path.length - 1; k >= 0; k--) {
      const p = this.path[k]!;
      if (p.s < s - 14) break;
      const ds = Math.abs(p.s - s);
      if (ds > r + 5) continue;
      const dx = kind === 'bar' ? Math.max(0, Math.abs(p.x - x) - half) : p.x - x;
      const dy = kind === 'pillar' ? 0 : Math.max(0, Math.abs(p.y - y) - amp);
      if (Math.hypot(dx, dy, Math.max(0, ds - 2.5)) < m) return false;
    }
    return true;
  }
  private hazard(kind: Kind, s: number, x: number, y: number): boolean {
    const r = kind === 'pillar' ? 1.55 : kind === 'bar' ? 0.7 : kind === 'mine' ? 0.95 : 0.9;
    const half = kind === 'bar' ? 4.2 : 0;
    const amp = kind === 'jelly' ? this.rng.range(0.6, 1.4) : 0;
    if (Math.abs(x) > LANE + 1.8 || !this.clear(s, x, y, kind, r, half, amp)) return false;
    this.add(kind, s, x, y, r, { half, amp });
    return true;
  }
  private floater(s: number): Kind { return biomeAt(s) % 4 === 2 || this.rng.chance(0.3) ? 'jelly' : 'mine'; }

  /** Threats beside the ghost's line; more of them, and closer, as the run goes on. */
  private pepper(a: number, b: number, count: number): void {
    for (let n = 0, tries = 0; n < count && tries < count * 9; tries++) {
      const p = this.at(this.rng.range(a, b));
      const side = this.rng.chance(0.5) ? 1 : -1;
      const roll = this.rng.next();
      let ok: boolean;
      if (roll < 0.42) ok = this.hazard('pillar', p.s, p.x + side * this.rng.range(3.1, 6.5), 0);
      else if (roll < 0.62 && Math.abs(p.y) > 2.2) ok = this.hazard('bar', p.s, p.x + this.rng.range(-2, 2), 0);
      else {
        const y = Math.max(FLOOR + 1, Math.min(-1.2, p.y + this.rng.range(-4.5, 4.5)));
        ok = this.hazard(this.floater(p.s), p.s, p.x + side * this.rng.range(0, 4.5), y);
      }
      if (ok) n++;
    }
  }

  private rescue(p: Sample, off = 0): void { this.add('kin', p.s, Math.max(-LANE, Math.min(LANE, p.x + off)), p.y, 1.9); this.sinceKin = 0; }

  // ---- beats
  private leap(depth: number, spread: number, ring: boolean): void {
    this.begin();
    if (spread) this.steer(spread);
    this.swim(1.6, () => true, (g) => g.y < -depth);
    this.swim(3, () => false, (g) => g.air);
    const out = (this.path.length - this.mark);
    this.swim(3.5, () => false, (g) => !g.air);
    const n = this.path.length - this.mark;
    const f = out / n;
    this.trail(f * 0.45, 0.985, 2.5);
    const apex = this.at(f + (1 - f) * 0.5);
    if (ring) this.add('ring', apex.s, apex.x, apex.y, 2.15);
  }

  private beat(): void {
    const s0 = this.ghost.s;
    const d = this.difficulty(s0);
    const pool: Beat[] = ['leap', 'leap', 'slalom', 'deep', 'double', 'mines'];
    if (s0 > 400) pool.push('gap', 'gap');
    if (d > 0.4) pool.push('gap', 'mines', 'slalom');
    this.beats++;
    let b = this.beats % 6 === 0 ? 'feast' : this.rng.pick(pool);
    if (b === this.last) b = this.rng.pick(pool);
    this.last = b;
    const heat = Math.round(this.rng.range(0.6, 1.4) + d * 2.6 + (s0 > 90 ? 0.6 : 0));
    this.begin();
    switch (b) {
      case 'leap': {
        this.leap(this.rng.range(4.5, 8), 1, this.rng.chance(0.6));
        this.pepper(0.05, 0.92, heat + 1);
        break;
      }
      case 'double': {
        const m = this.mark;
        this.leap(3.4, 0.6, false);
        this.leap(4.4, 0.8, true);
        this.mark = m;
        this.pepper(0.1, 0.9, heat);
        break;
      }
      case 'slalom': {
        const legs = 3;
        for (let i = 0; i < legs; i++) { this.steer(0.85); this.swim(0.85 - 0.15 * d, () => false); }
        this.trail(0, 0.97, 2.9);
        for (let i = 0; i < legs; i++) {
          const p = this.at((i + 0.8) / legs);
          this.hazard('pillar', p.s, p.x + (p.x > 0 ? -1 : 1) * this.rng.range(3.2, 4.4), 0);
        }
        this.pepper(0.1, 0.9, Math.max(1, heat - 1));
        break;
      }
      case 'deep': {
        const deep = this.rng.range(-7.4, -4.6);
        this.steer(0.9);
        this.swim(0.9, () => true, (g) => g.y < deep);
        const hold = (g: Body): boolean => g.y + g.vy * 0.13 > deep;
        this.swim(0.8, hold); this.steer(0.8); this.swim(0.9, hold);
        this.trail(0.2, 0.96, 2.6);
        const p = this.at(0.65);
        this.hazard('bar', p.s, p.x, 0);
        this.pepper(0.2, 0.95, heat + 1);
        break;
      }
      case 'gap': { // a wall with one way through, marked by a ring
        this.steer(1);
        const dive = this.rng.chance(0.5);
        if (dive) { this.swim(0.9, () => true, (g) => g.y < -5); this.swim(0.5, (g) => g.y + g.vy * 0.13 > -5); } else this.swim(1.25, () => false);
        const p = this.at(0.97);
        this.swim(0.35, (g) => dive && g.y + g.vy * 0.13 > -5);
        for (let x = -LANE - 1; x <= LANE + 1.2; x += 3.5) this.hazard('pillar', p.s, x, 0);
        this.add('ring', p.s, p.x, Math.min(p.y, dive ? 9 : 0.6), 2.15);
        this.trail(0.1, 0.9, 2.8);
        break;
      }
      case 'mines': { // a long porpoising line through floating threats
        for (let i = 0; i < 3; i++) { this.steer(0.6); this.swim(0.42, () => true); this.swim(0.62, () => false); }
        this.trail(0, 0.98, 2.8);
        this.pepper(0.05, 0.95, heat + 3);
        break;
      }
      case 'feast': { // breather: a big arc thick with pearls
        this.leap(8, 0.8, true);
        const seg = this.seg(0.5, 0.96);
        for (let i = 0; i < seg.length; i += 7) for (const q of [0, Math.PI]) {
          const a = i * 0.16 + q, p = seg[i]!;
          this.add('pearl', p.s, p.x + Math.cos(a) * 1.7, p.y + Math.sin(a) * 1.7, 1.25);
        }
        break;
      }
    }
    this.sinceKin += this.ghost.s - s0;
    // rescues thin out the further you get, so every good run eventually has a last stand
    if (this.sinceKin > 100 + 110 * d + Math.min(320, Math.max(0, s0 - 1500) * 0.09)) this.rescue(this.at(this.rng.range(0.45, 0.8)), this.rng.range(-1.2, 1.2));
    this.items.sort((a, c) => a.s - c.s);
  }

  /** Expected seconds to cover a stretch at cruising speed; used by tools. */
  static seconds(s0: number, s1: number): number { return (s1 - s0) / cruise((s0 + s1) / 2); }
}
