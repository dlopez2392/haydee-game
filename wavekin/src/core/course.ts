import { BOONS, type Boon } from './boons';
import { cruise, FLOOR, LANE, newBody, OPEN, RIDE, stepBody, type Body } from './physics';
import { Rng } from './rng';

export type Kind = 'pearl' | 'kin' | 'ring' | 'pillar' | 'mine' | 'jelly' | 'bar'
  | 'whirl' | 'geyser' | 'bell' | 'plate' // each world's own toy
  | 'star' | 'gate'
  | 'gift' | 'barrel' | 'chest' | 'manta' // things to use, open and ride
  | 'swing' | 'shark' | 'rock' | 'bolt' | 'arc' | 'net' | 'arm' | 'fang' // the Voyage's own dangers, most of them on the move
  | 'topple' | 'press' | 'pour' | 'surf' | 'ridge' // the great ones: felled columns, closing gates, falls of fire, rogue waves, and the rock that splits the way
  | 'charge' | 'whale' // fuel for a surge, and company
  | 'flow' // one step of a slipstream: a ribbon of fast water to stay inside
  | 'orb'; // what a duel is won with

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
  /** A Tide Gate's powers in the order they are offered. */
  boons?: Boon[];
  /**
   * How a danger moves: how far, and how fast for every metre you come closer. Tying the motion to your
   * distance rather than to the clock means it is always in the same place when you get there, whatever your speed.
   */
  sway?: number; rate?: number;
  /** A star prize shut in crystal: only a surge breaks it out. */
  shell?: boolean;
  /** For a slipstream: which one this is a step of, which step, and how many there are. */
  run?: number; nth?: number; of?: number;
}

export const HAZARDS: ReadonlySet<Kind> = new Set<Kind>(['pillar', 'mine', 'jelly', 'bar', 'swing', 'shark', 'rock', 'bolt', 'arc', 'net', 'arm', 'fang', 'topple', 'press', 'pour', 'surf', 'ridge']);
/** A net ends this high above the water; so does the reach of a tentacle. */
export const NET_TOP = 4.4, ARM_TOP = 7.5, BOLT_DEPTH = -1.7, SURF_DEPTH = -3;
/** A felled thing starts to go this far ahead of you, and lies still from this close. */
const FALL = 72, FELL = 20;
/** How far over it leans, 0 to just short of flat. */
export const lean = (ds: number): number => 1.47 * Math.max(0, Math.min(1, (FALL - ds) / (FALL - FELL))) ** 2.2;

/** World themes, each this many metres long, in a loop. */
export const BIOME_LENGTH = 620;
export const BIOMES = ['lagoon', 'ember', 'glow', 'frost'] as const;
/** A Tide Gate stands under the arch in the middle of every world. */
export const GATE_X = 4.2;
export const gateNear = (s: number): number => { const h = BIOME_LENGTH; return Math.max(0, Math.round((s - h / 2) / h)) * h + h / 2; };
/** Launch speeds the player and the ghost share. */
export const GEYSER_V = 22, BELL_V = 15.5;
/** A stretch where the great serpent coils around the lane. */
export interface Coil { from: number; to: number; stars: number }
export const biomeAt = (s: number): number => Math.floor(Math.max(0, s) / BIOME_LENGTH);

export function itemY(i: Item, t: number): number {
  return i.amp ? i.y + Math.sin(t * 1.7 + i.phase) * i.amp : i.y;
}

export interface Spot { s: number; x: number; y: number }
/** Where a thing is at time t, for a swimmer who has come as far as `at`. */
export function where(i: Item, t: number, at: number, o: Spot): Spot {
  const ds = i.s - at; o.s = i.s; o.x = i.x; o.y = itemY(i, t);
  switch (i.kind) {
    case 'swing': { const a = i.phase + ds * i.rate!; o.x += i.sway! * Math.sin(a); o.y += i.sway! * 0.22 * Math.sin(a) ** 2; break; }
    case 'arm': o.x += i.sway! * Math.sin(i.phase + ds * i.rate!); break;
    case 'arc': o.y += i.sway! * Math.sin(i.phase + ds * i.rate!); break;
    case 'mine': if (i.sway) { const a = i.phase + ds * i.rate!; o.x += i.sway * Math.cos(a); o.y += i.sway * Math.sin(a); } break;
    case 'shark': o.s += Math.max(-60, ds) * 1.05; break; // it swims at you as fast as you swim at it
    case 'topple': { const a = lean(ds); o.x = i.x - Math.sign(i.x) * i.half * Math.sin(a); o.y = i.half * Math.cos(a); break; } // where its tip is
    case 'press': o.y += i.sway! * Math.sin(i.phase + ds * i.rate!); break;
    case 'surf': o.s += Math.max(-60, ds) * 0.9; break;
    case 'rock': o.y += Math.max(-9, Math.min(46, ds)) * i.rate!; break;
  }
  return o;
}
/** Metres of clear water between a swimmer's middle and a danger that stands at `o`. */
export function room(i: Item, o: Spot, x: number, y: number, s: number): number {
  const dx = Math.abs(o.x - x), dy = o.y - y, ds = o.s - s;
  switch (i.kind) {
    case 'bar': return Math.hypot(Math.max(0, dx - i.half), dy, ds) - i.r;
    case 'pillar': return Math.hypot(dx, y > 8 ? 9 : 0, ds) - i.r;
    case 'arm': return Math.hypot(dx, Math.max(0, y - ARM_TOP), ds) - i.r;
    case 'swing': return Math.min(Math.hypot(dx, dy, ds) - i.r, Math.hypot(dx, Math.max(0, dy), ds) - 0.35); // the anchor, and the chain above it
    case 'arc': return Math.hypot(Math.max(0, dx - i.half), dy, ds) - i.r;
    case 'net': return Math.hypot(Math.max(0, i.r - Math.hypot(dx, dy), y - NET_TOP), ds) - 0.15; // inside the hole, or over the top
    case 'bolt': return Math.hypot(dx, Math.max(0, BOLT_DEPTH - y), ds) - i.r;
    case 'fang': return Math.hypot(Math.max(0, dx - i.half), i.look < 0.5 ? Math.max(0, dy) : Math.max(0, -dy), ds) - i.r; // hangs from the roof, or stands on the bed
    case 'topple': { const ax = o.x - i.x, ay = o.y, k = Math.max(0, Math.min(1, ((x - i.x) * ax + y * ay) / (ax * ax + ay * ay))); return Math.hypot(x - i.x - ax * k, y - ay * k, ds) - i.r; }
    case 'press': return Math.hypot(Math.max(0, i.half - Math.abs(dy)), Math.max(0, Math.abs(ds) - i.r)); // two blocks with a gap that moves
    case 'pour': return Math.hypot(Math.max(0, dx - i.half), Math.max(0, i.y - y), ds) - i.r; // it cools to nothing in the deep
    case 'surf': return Math.hypot(Math.max(0, SURF_DEPTH - y, y - 10), ds) - i.r;
    case 'ridge': return Math.hypot(dx, Math.max(0, y - 9), Math.max(0, Math.abs(ds) - i.half)) - i.r;
    default: return Math.hypot(dx, dy, ds) - i.r;
  }
}

export type Sample = Spot;
type Beat = 'leap' | 'slalom' | 'deep' | 'double' | 'gap' | 'mines' | 'feast' | 'whirl' | 'geyser' | 'bell' | 'plate' | 'coil' | 'manta';
const TOY: Beat[] = ['whirl', 'geyser', 'bell', 'plate'];

/**
 * Lays the course by letting a ghost swim it first. The ghost obeys the same physics as the player,
 * pearls and rings go on its path, and hazards only go where they leave that path clear.
 */
export class Course {
  items: Item[] = [];
  readonly path: Sample[] = [];
  protected ghost: Body = newBody(0);
  protected tx = 0;
  protected nextId = 1;
  private last: Beat = 'feast';
  private sinceKin = 60;
  private beats = 0;
  protected rng: Rng;
  readonly coils: Coil[] = [];
  private nextCoil = BIOME_LENGTH * 2 - 235;
  private nextGate = BIOME_LENGTH / 2;
  private toyIn = -1;
  /** Extras draw from their own dice so that adding to them never changes the course beneath. */
  private dice: Rng;
  private giftAt = 95; private chestAt = 210; private rideAt = 420;

  constructor(seed: number, blank = false) {
    this.rng = new Rng(seed); this.dice = new Rng(seed ^ 0x5bd1e995); if (blank) return; // a level lays its own
    // the opening teaches by layout: a trail at the surface, one dive, one leap through a ring
    this.swim(1.5, () => false);
    this.trail(0, 1, 2.6);
    this.leap(4.6, 0, true);
    this.leap(6, 1, false);
  }

  /** 0 at the start, approaching 1 after a few kilometres. */
  difficulty(s: number): number { return 1 - Math.exp(-s / 1150); }

  /** How high there is water or air to swim in; levels put rock overhead. */
  roofAt(_s: number): number { return OPEN; }

  extend(until: number): void { while (this.ghost.s < until) this.beat(); }

  prune(before: number): void {
    if (this.items.length && this.items[0]!.s < before) this.items = this.items.filter((i) => i.s >= before);
    let n = 0;
    while (n < this.path.length && this.path[n]!.s < before) n++;
    if (n > 200) this.path.splice(0, n);
  }

  protected add(kind: Kind, s: number, x: number, y: number, r: number, extra: Partial<Item> = {}): Item {
    const it: Item = { id: this.nextId++, kind, s, x, y, r, half: 0, amp: 0, phase: this.rng.next() * 6.28, look: this.rng.next(), done: false, ...extra };
    this.items.push(it);
    return it;
  }

  // ---- ghost driving
  protected mark = 0;
  protected swim(seconds: number, hold: (g: Body, t: number) => boolean | number, until?: (g: Body, t: number) => boolean): void {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      this.ghost.roof = this.roofAt(this.ghost.s); stepBody(this.ghost, hold(this.ghost, t), this.tx, dt);
      this.path.push({ s: this.ghost.s, x: this.ghost.x, y: this.ghost.y });
      if (until?.(this.ghost, t)) break;
    }
  }
  protected begin(): void { this.mark = this.path.length; }
  protected seg(a: number, b: number): Sample[] {
    const n = this.path.length - this.mark;
    return this.path.slice(this.mark + Math.floor(a * n), this.mark + Math.ceil(b * n));
  }
  protected at(f: number): Sample { return this.path[Math.min(this.path.length - 1, this.mark + Math.floor(f * (this.path.length - this.mark)))]!; }
  protected steer(spread = 1): void {
    const reach = 3.2 + 3 * this.rng.next();
    let t = this.ghost.x + (this.rng.chance(0.5) ? 1 : -1) * reach * spread;
    if (Math.abs(t) > LANE - 1) t = this.ghost.x - Math.sign(t) * reach * spread;
    this.tx = Math.max(1 - LANE, Math.min(LANE - 1, t));
  }

  // ---- placing
  protected trail(a: number, b: number, gap: number): void {
    let next = -1;
    for (const p of this.seg(a, b)) if (p.s >= next) { this.add('pearl', p.s, p.x, p.y, 1.25); next = p.s + gap; }
  }
  private clear(s: number, x: number, y: number, kind: Kind, r: number, half = 0, amp = 0): boolean {
    if (Math.abs(s - gateNear(s)) < 24) return false; // breathing room to read a Tide Gate
    const m = r + 1.45 - 0.55 * this.difficulty(s);
    for (const i of this.items) if ((HAZARDS.has(i.kind) || i.kind === 'geyser' || i.kind === 'bell') && Math.abs(i.s - s) < 6 && Math.abs(i.x - x) < 4) return false;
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
  protected leap(depth: number, spread: number, ring: boolean): void {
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
    const world = biomeAt(s0), toy = world >= 4 && this.rng.chance(0.5) ? this.rng.pick(TOY) : TOY[world % 4]!;
    pool.push(toy, toy);
    this.beats++;
    let b: Beat = this.beats % 6 === 0 ? 'feast' : this.rng.pick(pool);
    if (b === this.last) b = this.rng.pick(pool);
    if (world !== this.toyIn && s0 > world * BIOME_LENGTH + 50) { b = TOY[world % 4]!; this.toyIn = world; } // every world opens with its own toy
    if (s0 >= this.nextCoil) { b = 'coil'; this.nextCoil += BIOME_LENGTH * 2; }
    if (b !== 'coil' && s0 > this.rideAt && this.nextGate - s0 > 210 && this.nextCoil - s0 > 210) { b = 'manta'; this.rideAt = s0 + 560; }
    this.last = b;
    // powers pile up as you go, so the sea keeps pushing back
    const heat = Math.round(this.rng.range(0.7, 1.4) + d * 5.5 + (s0 > 260 ? 0.7 : 0) + Math.min(11, Math.max(0, s0 - 1100) / 420));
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
        this.pepper(0.1, 0.9, heat);
        break;
      }
      case 'deep': {
        const deep = this.rng.range(-7.4, -4.6);
        this.steer(0.9);
        this.swim(0.9, () => true, (g) => g.y < deep);
        const hold = (g: Body): boolean => g.y + g.vy * 0.13 > deep;
        this.swim(0.8, hold); this.steer(0.8); this.swim(0.9, hold);
        this.trail(0.2, 0.96, 2.6);
        const p = this.at(0.65), q = this.at(0.9);
        this.hazard('bar', p.s, p.x, 0);
        this.add('ring', q.s, q.x, q.y, 2.15);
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
        { const a = this.at(0.7); this.add('ring', a.s, a.x, a.y, 2.15); }
        this.pepper(0.05, 0.95, heat + 2);
        break;
      }
      case 'whirl': { // a current to ride: hoops of fast water, each one quicker
        this.steer(0.8);
        const deep = this.rng.range(-5.4, -3.4);
        this.swim(0.8, () => true, (g) => g.y < deep);
        const hold = (g: Body): boolean => g.y + g.vy * 0.13 > deep, from = this.path.length;
        for (let i = 0; i < 3; i++) { this.steer(0.45); this.swim(0.55, hold); }
        let next = -1;
        for (let i = from; i < this.path.length; i++) { const p = this.path[i]!; if (p.s >= next) { this.add('whirl', p.s, p.x, p.y, 2.3); next = p.s + 6.5; } }
        this.leap(5.5, 0.4, true);
        this.mark = from;
        this.pepper(0.1, 0.9, heat);
        break;
      }
      case 'geyser': { // thrown into the clouds
        this.steer(0.7);
        this.swim(1.0, () => false);
        const g = this.ghost, i0 = this.path.length;
        this.add('geyser', g.s, g.x, 0, 2);
        g.y = Math.max(0.2, g.y); g.vy = GEYSER_V; g.air = true; g.airTime = 0; g.peak = 0;
        this.steer(0.8);
        this.swim(3, () => false, (q) => !q.air);
        this.trail(0, 0.4, 3);
        this.mark = i0;
        this.trail(0.12, 0.97, 2.2);
        const a = this.at(0.5), c = this.at(0.78);
        this.add('ring', a.s, a.x, a.y, 2.3); this.add('ring', c.s, c.x, c.y, 2.3);
        if (this.sinceKin > 110 + 120 * d) this.rescue(this.at(0.62));
        this.pepper(0.1, 0.95, heat);
        break;
      }
      case 'bell': { // hop from bell to bell without touching the sea
        this.leap(5, 0.7, false);
        const g = this.ghost;
        for (let i = 0; i < 3; i++) {
          this.add('bell', g.s, g.x, 0.2, 2.6);
          g.y = 0.6; g.vy = BELL_V; g.air = true; g.airTime = 0; g.peak = 0;
          this.steer(0.55);
          this.begin();
          this.swim(3, () => false, (q) => q.air && q.vy < 0 && q.y < 0.9);
          this.trail(0.12, 0.9, 2.4);
          if (i === 1) { const a = this.at(0.5); this.add('ring', a.s, a.x, a.y, 2.2); }
        }
        this.swim(1, () => false, (q) => !q.air);
        this.pepper(0.05, 0.95, heat);
        break;
      }
      case 'plate': { // sheets of ice to burst through, up and down
        const m = this.mark;
        for (let i = 0; i < 2; i++) {
          this.steer(0.7);
          this.swim(1.6, () => true, (g) => g.y < -5);
          this.swim(3, () => false, (g) => g.air); this.add('plate', this.ghost.s, this.ghost.x, 0.05, 2.6);
          this.swim(3.5, () => false, (g) => !g.air); this.add('plate', this.ghost.s, this.ghost.x, 0.05, 2.6);
        }
        this.mark = m;
        this.trail(0.05, 0.97, 2.6);
        { const a = this.at(0.36); this.add('ring', a.s, a.x, a.y, 2.15); }
        this.pepper(0.05, 0.95, heat);
        break;
      }
      case 'coil': { // down the inside of the great serpent, gathering its five stars
        this.swim(0.7, () => false);
        const from = this.ghost.s - 12, star = (p: Sample): void => { this.add('star', p.s, p.x, p.y, 2.1); };
        for (let i = 0; i < 3; i++) { // deep, high, deep, high, deep
          this.steer(0.6);
          this.swim(1.2, () => true, (g) => g.y < -3.6);
          star(this.ghost);
          this.swim(3, () => false, (g) => g.air);
          this.begin();
          this.swim(3, () => false, (g) => !g.air);
          if (i < 2) star(this.at(0.5));
        }
        this.mark = Math.max(0, this.path.findIndex((p) => p.s >= from));
        this.trail(0.04, 0.97, 3);
        this.pepper(0.1, 0.9, heat + 3);
        this.coils.push({ from, to: this.ghost.s + 14, stars: 5 });
        break;
      }
      case 'manta': { // a ride: climb and swoop along a ribbon of pearls in the sky
        this.steer(0.6); this.swim(0.8, () => false);
        const g = this.ghost; this.add('manta', g.s, g.x, 0.5, 2.7); g.ride = RIDE; g.air = true; g.airTime = 0; g.peak = 0;
        this.begin();
        for (const y of [-1.2, 0.9, -3.4, 0.2]) { this.steer(0.7); this.swim(RIDE / 4, () => y, (q) => q.ride <= 0); }
        this.swim(3, () => false, (q) => !q.air && q.ride <= 0);
        this.trail(0.05, 0.97, 2.1);
        for (const f of [0.32, 0.72]) { const a = this.at(f); this.add('ring', a.s, a.x, a.y, 2.3); }
        this.pepper(0.1, 0.95, heat);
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
    if (this.ghost.s > this.nextGate) {
      const bag = BOONS.map((x) => x.id), boons: Boon[] = []; // all of them, shuffled: the run offers the first three you can still use
      while (bag.length) boons.push(bag.splice(Math.floor(this.rng.next() * bag.length), 1)[0]!);
      this.add('gate', this.nextGate, 0, 0, 3, { boons });
      this.nextGate += BIOME_LENGTH;
    }
    this.sinceKin += this.ghost.s - s0;
    // rescues thin out the further you get, so every good run eventually has a last stand
    if (this.sinceKin > 105 + 150 * d + Math.min(420, Math.max(0, s0 - 1200) * 0.12)) this.rescue(this.at(this.rng.range(0.45, 0.8)), this.rng.range(-1.2, 1.2));
    if (b !== 'coil') this.extras(s0);
    this.items.sort((a, c) => a.s - c.s);
  }

  /** Is there open water here, with nothing else demanding attention? */
  private open(s: number, x: number, ds: number, dx: number): boolean {
    if (s < 60 || Math.abs(s - gateNear(s)) < 16) return false;
    for (const i of this.items) if (i.kind !== 'pearl' && Math.abs(i.s - s) < ds && Math.abs(i.x - x) < dx + (i.kind === 'bar' ? i.half : 0)) return false;
    return true;
  }
  private extra(kind: Kind, s: number, x: number, y: number, r: number): void { this.items.push({ id: this.nextId++, kind, s, x, y, r, half: 0, amp: 0, phase: this.dice.next() * 6.28, look: this.dice.next(), done: false }); }
  /** Things to use, burst and open, laid beside the line once the beat itself is down. */
  private extras(s0: number): void {
    const d = this.dice, s1 = this.ghost.s, near = (s: number): Sample => { for (let k = this.path.length - 1; k > 0; k--) if (this.path[k]!.s <= s) return this.path[k]!; return this.path[0]!; };
    const side = (x: number, a: number, b: number): number => { const o = d.range(a, b), t = x + (d.chance(0.5) ? o : -o); return Math.abs(t) > LANE - 0.6 ? x - Math.sign(t - x) * o : t; };
    if (s1 > this.giftAt) for (let n = 0; n < 8; n++) { const p = near(d.range(Math.max(s0, this.giftAt), s1)), x = side(p.x, 0, 1.5); if (!this.open(p.s, x, 5, 3)) continue; this.extra('gift', p.s, x, p.y, 2); this.giftAt = p.s + d.range(230, 340); break; }
    if (s1 > this.chestAt) for (let n = 0; n < 8; n++) {
      const p = near(d.range(Math.max(s0, this.chestAt), s1)), x = side(p.x, 0, 3); if (!this.open(p.s, x, 7, 3.4)) continue;
      this.extra('chest', p.s, x, FLOOR + 1.1, 2.3); for (let k = 1; k < 6; k++) this.extra('pearl', p.s - k * 2.6, x, FLOOR + 1.2 + k * k * 0.24, 1.25); // a trail that says: down here
      this.chestAt = p.s + d.range(260, 400); break;
    }
    if (d.chance(0.62)) for (let n = 0; n < 6; n++) {
      const p = near(d.range(s0, s1)), x = side(p.x, 1.6, 4.4); let laid = 0;
      for (let k = 0; k < 3; k++) if (this.open(p.s + k * 5.5, x, 4.5, 3)) { this.extra('barrel', p.s + k * 5.5, x, 0.35, 1.9); laid++; }
      if (laid) break;
    }
  }

  /** Expected seconds to cover a stretch at cruising speed; used by tools. */
  static seconds(s0: number, s1: number): number { return (s1 - s0) / cruise((s0 + s1) / 2); }
}
