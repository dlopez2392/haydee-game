import { BELL_V, Course, GEYSER_V, HAZARDS, room, where, type Item, type Kind, type Sample, type Spot } from './course';
import type { Level } from './levels';
import { FLOOR, LANE, newBody, OPEN, RADIUS, RIDE } from './physics';

/** Under rock the swimmer stays below this. */
export const ROOF = -1.9;
export interface Cave { from: number; to: number }
/** One piece of a landmark: a model, and where it stands. */
export interface Mark { m: string; s: number; x: number; y: number; turn: number }
const TAU = Math.PI * 2, CALM: ReadonlySet<string> = new Set(['rest', 'in', 'out', 'gift', 'chest', 'finale', 'whale', 'surf', 'fork', '*fork', '*geode', 'bones', 'galleon', 'colossus', 'roots', 'fleet']);
const fit = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * One level, laid from start to finish by the same ghost that lays the endless sea. Its plan is a list of words:
 *
 *   rest hop:N bar slalom wall dip weave    swimming, leaping (from N metres down) and steering between fixed things
 *   drift spin swing net arc shark rock bolt arm shot fang    the dangers, one kind at a time
 *   whirl geyser bell plate manta coil    the sea's toys
 *   in tunnel out    rock overhead
 *   gift chest    a tool, and treasure on the bed
 *   *high *low *wide *spin    a star prize, off the easy line
 *   *geode    a star shut in crystal, with a charge on the way to it
 *   fork *fork    the way splits: calm on one side, danger and reward on the other
 *   topple cascade press pour surf swarm:N pack    the great dangers
 *   whale    company
 *   stream jet    a slipstream to stay inside: winding under water, or thrown over it
 *   bones:N galleon:N colossus roots:N fleet:N    a landmark to swim through, with a slipstream showing the way (N pieces)
 *   finale    from here on the level throws all it has
 */
export class Stage extends Course {
  finish = 0;
  readonly caves: Cave[] = [];
  /** What stands along the way to be looked at; none of it can be touched. */
  readonly marks: Mark[] = [];
  private runs = 0;
  /** The three star prizes, in order. */
  prizes: number[] = [];
  /** Where the last act begins. */
  finale = 0;
  /** The other way through each fork, and the one being laid now. */
  readonly alt: Sample[] = [];
  private side: Sample[] | null = null;
  private o: Spot = { s: 0, x: 0, y: 0 };

  constructor(readonly level: Level) {
    super(level.id * 7919 + 17, true);
    this.ghost = newBody(0, level.pace);
    const words = level.plan.split(' '), g = level.goal, beats = words.filter((w) => !CALM.has(w)).length;
    this.begin(); this.go(-0.5, 1.7); this.line(0.3, 1, 4);
    const total = 'of' in g && !words.includes('coil') ? g.of : 0; let laid = 0, done = 0;
    for (const w of words) {
      const [name, arg] = w.split(':'); const from = this.ghost.s; this.begin(); this.beat1(name!, Number(arg) || 5);
      if (level.heat && !CALM.has(name!) && name !== 'coil') this.pepper1(from, this.ghost.s, level.heat);
      if (total && !CALM.has(name!)) { done++; while (laid < Math.round((done / beats) * total)) { this.token(from, laid); laid++; } }
    }
    this.begin(); this.go(-0.6, 0.9); this.finish = this.ghost.s + 26; this.go(-0.6, 2.4);
    for (const c of this.caves) c.to ||= this.finish - 60;
    this.finale ||= this.finish * 0.8;
    this.items.sort((a, b) => a.s - b.s); this.prizes = this.items.filter((i) => i.kind === 'star').map((i) => i.id);
  }

  override extend(): void { /* all of it is already there */ }
  override roofAt(s: number): number {
    for (const c of this.caves) if (s > c.from - 18 && s < (c.to || Infinity)) return s > c.from ? ROOF : ROOF + (c.from - s) * 0.62;
    return OPEN;
  }

  // ---- the ghost's strokes
  private go(y: number, secs: number): void { this.swim(secs, () => y); }
  private hop(depth: number, spread = 0.8): Sample {
    this.steer(spread); this.swim(1.5, () => true, (g) => g.y < -depth); this.swim(3, () => false, (g) => g.air); const n = this.path.length - this.mark;
    this.swim(3.5, () => false, (g) => !g.air); let top = this.path[this.mark + n]!; for (let k = this.mark + n; k < this.path.length; k++) if (this.path[k]!.y > top.y) top = this.path[k]!; return top;
  }
  /** Turns the way swum since sample `from` into a slipstream. */
  private flow(from: number): void {
    const a = this.path[from]!.s + 2, n = Math.floor((this.ghost.s - a) / 3.2), run = ++this.runs;
    for (let k = 0; k < n; k++) { const p = this.near(a + k * 3.2); this.add('flow', p.s, p.x, p.y, 2.5 + 0.12 * Math.max(0, Math.min(6, p.y)), { run, nth: k, of: n }); }
  }
  /** Swims in and out and up and down for so many metres, staying in the lane between the pieces of a landmark. */
  private thread(metres: number, low = -6.8, high = -1.4): void {
    const R = this.rng, legs = Math.max(2, Math.round(metres / this.level.pace / 1.1)), t = metres / this.level.pace, y0 = this.ghost.y, x0 = this.ghost.x, side = x0 > 0 ? -1 : 1, wide = R.range(2.6, 4), mid = (low + high) / 2, deep = R.range(0.6, 0.9) * (high - low) * 0.5;
    this.swim(t, (_, q) => { const u = Math.min(1, q / 0.9), a = (q / t) * legs * Math.PI; this.tx = x0 * (1 - u) + side * wide * Math.sin(a) * u; return y0 * (1 - u) + (mid + deep * Math.sin(a * 0.5 + 0.6)) * u; });
  }
  private near(s: number): Sample { const w = this.side ?? this.path; let a = 0, b = w.length - 1; while (a < b) { const m = (a + b) >> 1; if (w[m]!.s < s) a = m + 1; else b = m; } return w[a]!; }

  // ---- laying things down
  private line(a: number, b: number, n: number): void { const q = this.seg(a, b); for (let k = 0; k < n; k++) { const p = q[Math.floor(((k + 0.5) / n) * q.length)]; if (p) this.add('pearl', p.s, p.x, p.y, 1.25); } }
  /** Does it leave the ghost's line open, and everything worth reaching? */
  private fits(i: Item, slack = 0): boolean {
    const m = RADIUS + 1.65 - 1.15 * this.level.tight + slack + (i.sway ? 0 : i.amp);
    for (let k = this.path.length - 1; k >= 0; k--) { const p = this.path[k]!; if (p.s < i.s - 15) break; if (p.s > i.s + 15) continue; if (room(i, where(i, 0, p.s, this.o), p.x, p.y, p.s) < m) return false; }
    for (const p of this.alt) if (Math.abs(p.s - i.s) < 15 && room(i, where(i, 0, p.s, this.o), p.x, p.y, p.s) < m) return false;
    for (const q of this.items) {
      if (q === i || Math.abs(q.s - i.s) > 7) continue;
      if (q.kind === 'star' || q.kind === 'kin' || q.kind === 'orb' || q.kind === 'bell' || q.kind === 'geyser' || q.kind === 'manta' || q.kind === 'charge') { if (room(i, where(i, 0, q.s, this.o), q.x, q.y, q.s) < RADIUS + 0.7) return false; }
      else if (HAZARDS.has(q.kind) && Math.abs(q.s - i.s) < 5 && Math.abs(q.x - i.x) < 3.2 && q.kind !== 'bolt' && q.kind !== 'ridge' && !(q.kind === i.kind && i.kind === 'topple')) return false;
    }
    return true;
  }
  private try(kind: Kind, s: number, x: number, y: number, r: number, extra: Partial<Item> = {}, slack = 0): boolean {
    const i = this.add(kind, s, x, y, r, extra); if (this.fits(i, slack)) return true; this.items.pop(); return false;
  }
  /** One danger of a kind close to the line at s; many tries, since most places are taken by the line itself. */
  private danger(kind: Kind, s: number, tries = 14): boolean {
    const R = this.rng, under = (y: number): number => fit(y, FLOOR + 1, -1.2), cave = this.roofAt(s) < 0;
    for (let n = 0; n < tries; n++) {
      const at = s + R.range(-4, 4), p = this.near(at), side = R.chance(0.5) ? 1 : -1; let ok = false;
      switch (kind) {
        case 'pillar': ok = !cave && this.try('pillar', p.s, p.x + side * R.range(2.7, 6), 0, 1.55); break;
        case 'bar': ok = !cave && Math.abs(p.y) > 2 && this.try('bar', p.s, p.x + R.range(-2, 2), 0, 0.7, { half: 4.2 }); break;
        case 'mine': ok = this.try('mine', p.s, fit(p.x + side * R.range(0, 4.2), -LANE, LANE), under(p.y + R.range(-4, 4)), 0.95); break;
        case 'jelly': ok = this.try('jelly', p.s, fit(p.x + side * R.range(0, 4.2), -LANE, LANE), under(p.y + R.range(-4, 4)), 0.9, { amp: R.range(0.7, 1.5) }); break;
        case 'swing': ok = !cave && this.try('swing', p.s, R.range(-1.6, 1.6), fit(p.y + R.range(-1.5, 1.5), -6, 5), 1.2, { sway: R.range(3.8, 5.2), rate: (side * TAU) / R.range(42, 56), phase: R.next() * TAU }); break;
        case 'arm': ok = !cave && this.try('arm', p.s, p.x + side * R.range(1.5, 4), 0, 1.1, { sway: R.range(2, 3.6), rate: (side * TAU) / R.range(46, 62), phase: R.next() * TAU }); break;
        case 'arc': { const up = R.chance(0.5) ? 1 : -1; ok = this.try('arc', p.s, 0, fit(p.y + up * R.range(1.8, 4.6), FLOOR + 1.4, cave ? -2 : 6), 0.4, { half: LANE + 2, sway: R.range(0.8, 2.4), rate: TAU / R.range(38, 54), phase: R.next() * TAU }); break; }
        case 'shark': { const q = this.near(p.s - R.range(9, 16)); ok = this.try('shark', p.s, q.x + R.range(-1, 1), fit(q.y + R.range(-1, 1), FLOOR + 1.2, cave ? -2.6 : 0), 1.05); break; } // it goes for where you just were
        case 'rock': { const q = this.near(p.s - R.range(8, 15)); ok = this.try('rock', p.s, q.x + R.range(-1.4, 1.4), p.y + R.range(-2, 2), cave ? 1.15 : 1.45, { rate: cave ? 0.2 : 0.82 }); break; }
        case 'bolt': ok = !cave && this.try('bolt', p.s, fit(p.x + side * (p.y < -3.4 ? R.range(0, 1.6) : R.range(3, 6)), -LANE, LANE), 0, 1.5); break;
        case 'fang': { if (!cave) { ok = this.danger('mine', s, 1); break; } const hang = p.y < -5.6 ? true : p.y > -4.2 ? false : R.chance(0.5); ok = this.try('fang', p.s, p.x + R.range(-1.6, 1.6), fit(p.y + (hang ? 1 : -1) * R.range(1.7, 2.6), FLOOR + 0.6, -2.4), 0.45, { half: R.range(1, 1.9), look: hang ? R.next() * 0.49 : 0.51 + R.next() * 0.48 }); break; }
        case 'topple': ok = !cave && this.try('topple', p.s, side * (LANE + 2.4), 0, 1.2, { half: R.range(9.5, 14.6) }); break;
        case 'pour': { const half = R.range(2.4, 5); ok = !cave && this.try('pour', p.s, p.y < -6.4 ? p.x + R.range(-2, 2) : p.x + side * (half + R.range(1.8, 4.5)), -4.4, 0.6, { half }); break; }
        default: return false;
      }
      if (ok) return true;
    }
    return false;
  }
  private pepper1(a: number, b: number, heat: number): void { let n = Math.floor(heat) + (this.rng.chance(heat % 1) ? 1 : 0); while (n--) this.danger(this.rng.pick(this.level.mix), this.rng.range(a + 4, b)); }
  /** What the level is about: a baby to rescue, a hoop to thread, a spark to take. */
  private token(from: number, n: number): void {
    const g = this.level.goal, R = this.rng, to = this.ghost.s;
    for (let k = 0; k < 30; k++) {
      const p = this.near(R.range(from + (to - from) * 0.25, to - 2)), out = (g.kind === 'rescue' ? 1.9 : g.kind === 'hoops' ? 0.9 : 0.8) * (k > 20 ? 0.3 : 1), x = fit(p.x + R.range(-out, out), 0.6 - LANE, LANE - 0.6), y = p.y > 0.3 ? p.y : fit(p.y + R.range(-out, out) * 0.7, FLOOR + 1, this.roofAt(p.s) < 0 ? -2.6 : 0.2);
      if (this.items.some((i) => (i.kind === 'kin' || i.kind === 'ring' || i.kind === 'orb') && Math.abs(i.s - p.s) < 15)) continue;
      if (this.items.some((i) => HAZARDS.has(i.kind) && Math.abs(i.s - p.s) < 9 && room(i, where(i, 0, p.s, this.o), x, y, p.s) < RADIUS + 0.6)) continue;
      if (g.kind === 'rescue') this.add('kin', p.s, x, y, 1.6); else if (g.kind === 'hoops') this.add('ring', p.s, x, y, 2); else this.add('orb', p.s, x, y, 1.7);
      return;
    }
    const p = this.near((from + to) / 2 + n * 0.01); this.add(g.kind === 'rescue' ? 'kin' : g.kind === 'hoops' ? 'ring' : 'orb', p.s, p.x, p.y, 1.7);
  }
  private prize(p: Sample, dx = 0, dy = 0): void {
    for (const k of [1, -1, 0.6, -0.6, 0.3, 0]) {
      const x = fit(p.x + dx * k, 0.5 - LANE, LANE - 0.5), y = p.y + dy * Math.abs(k);
      if (this.items.some((i) => HAZARDS.has(i.kind) && Math.abs(i.s - p.s) < 9 && room(i, where(i, 0, p.s, this.o), x, y, p.s) < RADIUS + 0.45)) continue;
      this.add('star', p.s, x, y, 1.5); return;
    }
    this.add('star', p.s, p.x, p.y, 1.5);
  }

  /** The ghost swims a stretch twice, once down each side of a ridge. Dangers go down the side with the reward. */
  private fork(star: boolean): void {
    const R = this.rng, k = R.chance(0.5) ? 1 : -1, v = this.level.pace; this.tx = 0; this.go(-2.4, 0.9);
    const from = this.path.length, g0 = { ...this.ghost }, s0 = g0.s, down = (side: number, ys: number[]): void => { this.tx = side * 3.8; for (const y of ys) { this.go(y, 0.86); this.tx = side * R.range(3, 5); } };
    down(k, [-R.range(4, 6), -R.range(1.4, 2.6), -R.range(5.5, 7.5)]); const w = this.path.splice(from); this.ghost = g0; down(-k, [-R.range(2, 4), -R.range(2, 4), -R.range(2, 4)]);
    for (let s = s0 + v * 0.62 + 4; s < s0 + v * 2.35; s += 8) this.add('ridge', s, 0, 0, 0.85, { half: 4 });
    const at = (f: number): Sample => w[Math.floor(f * (w.length - 1))]!, pearl = (p: Sample): void => { this.add('pearl', p.s, p.x, p.y, 1.25); };
    for (let n = 0; n < 9; n++) pearl(at(0.2 + n * 0.062)); this.line(0.35, 0.7, 2);
    if (star) this.prize(at(0.8)); else this.add(R.chance(0.6) ? 'charge' : 'gift', at(0.8).s, at(0.8).x, at(0.8).y, 1.7);
    this.alt.push(...w); this.side = w; const mix = this.level.mix.filter((m) => m !== 'swing' && m !== 'bar'); for (const f of [0.36, 0.52, 0.66, 0.9]) this.danger(f < 0.6 && mix.length ? R.pick(mix) : 'mine', at(f).s, 40); this.side = null;
  }

  // ---- the words
  private beat1(w: string, n: number): void {
    const R = this.rng, g = this.ghost, spots = (count: number, a = 0.25, b = 0.95): number[] => { const s0 = this.path[this.mark]!.s; return Array.from({ length: count }, (_, k) => s0 + (g.s - s0) * (a + ((b - a) * (k + 0.5)) / count)); };
    const all = (kind: Kind, count: number): void => { for (const s of spots(count)) this.danger(kind, s, 30); };
    switch (w) {
      case 'rest': this.steer(0.6); this.go(R.range(-2, -0.5), 1.3); this.line(0.15, 0.9, 4); break;
      case 'hop': this.hop(n); this.line(0.5, 0.92, 5); break;
      case 'bar': this.steer(0.8); this.go(-R.range(4.5, 7), 1.5); { const p = this.at(0.75); this.try('bar', p.s, p.x, 0, 0.7, { half: 4.2 }) || this.danger('bar', p.s); } this.line(0.45, 0.95, 4); break;
      case 'slalom': for (let k = 0; k < 3; k++) { this.steer(0.9); this.go(-0.6, 0.72); const p = this.path[this.path.length - 14]!; this.try('pillar', p.s, p.x + (p.x > 0 ? -1 : 1) * R.range(2.8, 3.8), 0, 1.55) || this.danger('pillar', p.s); } this.line(0.1, 0.95, 5); break;
      case 'wall': { // a wall with one way through
        this.steer(1); const deep = R.chance(0.5) ? -R.range(3, 6) : -0.6; this.go(deep, 1.15); const p = { ...g }; this.go(deep, 0.35); for (let x = -LANE - 1; x <= LANE + 1.2; x += 3.2) this.try('pillar', p.s, x, 0, 1.55); this.line(0.55, 1, 3); break;
      }
      case 'dip': this.steer(0.9); this.go(-R.range(6, 8), 1.1); this.steer(0.6); this.go(-R.range(3, 5), 0.8); this.line(0.3, 0.9, 4); break;
      case 'weave': for (let k = 0; k < 3; k++) { this.steer(0.75); this.go(k % 2 ? -R.range(2, 3.5) : -R.range(5.5, 8), 0.75); } this.line(0.1, 0.5, 4); break;
      case 'drift': for (let k = 0; k < 2; k++) { this.steer(0.8); this.go(-R.range(2, 7), 0.9); } all('jelly', 5); this.line(0.5, 0.95, 3); break;
      case 'tunnel': this.steer(0.8); this.go(-R.range(3, 7.5), 0.9); this.steer(0.8); this.go(-R.range(3, 7.5), 0.9); this.line(0.2, 0.95, 5); break;
      case 'spin': case '*spin': { // a wheel of urchins, open in the middle
        this.steer(0.7); this.go(-R.range(4.2, 5.8), 1.25); const p = { s: g.s, x: g.x, y: g.y }, wide = 3.35 - 0.5 * this.level.tight, arms = this.level.tight > 0.4 ? 5 : 4, a = R.next() * TAU, rate = ((R.chance(0.5) ? 1 : -1) * TAU) / R.range(46, 64);
        this.go(p.y, 0.5); for (let k = 0; k < arms; k++) this.add('mine', p.s, p.x, p.y, 0.9, { sway: wide, rate, phase: a + (k * TAU) / arms });
        if (w === '*spin') this.add('star', p.s, p.x, p.y, 1.5); else this.line(0.72, 0.9, 2); break;
      }
      case 'swing': for (const y of [R.range(-3, -0.8), R.range(-5, -0.8)]) { this.steer(0.8); this.go(y, 0.95); } for (const s of spots(2, 0.3, 1)) this.danger('swing', s, 60); this.line(0.35, 0.65, 3); break;
      case 'net': { this.steer(1); const y = R.pick([-0.9, -3.4, -6.4]); this.go(y, 1.15); const p = { ...g }; this.go(y, 0.3); this.add('net', p.s, fit(p.x + R.range(-0.5, 0.5), 1.4 - LANE, LANE - 1.4), p.y + R.range(-0.4, 0.4), 3.7 - 1.3 * this.level.tight); this.line(0.35, 0.7, 3); break; }
      case 'arc': this.steer(0.6); this.go(-R.range(6, 7.8), 0.95); this.go(-R.range(2.6, 4), 0.95); all('arc', 2); this.line(0.55, 0.95, 3); break;
      case 'shark': for (let k = 0; k < 3; k++) { this.steer(0.85); this.go(R.chance(0.35) ? -0.8 : -R.range(2.5, 6.5), 0.8); } all('shark', 3); this.line(0.75, 0.97, 3); break;
      case 'rock': for (let k = 0; k < 3; k++) { this.steer(0.85); this.go(this.roofAt(g.s) < 0 ? -R.range(3, 7) : -R.range(0.5, 4), 0.75); } all('rock', 4); this.line(0.3, 0.6, 3); break;
      case 'bolt': this.steer(0.7); this.go(-R.range(4.2, 6.5), 1); this.steer(0.8); this.go(-R.range(4, 7), 1.2); for (const s of spots(4, 0.35, 1)) this.danger('bolt', s, 30); this.line(0.4, 0.85, 4); break;
      case 'arm': for (let k = 0; k < 2; k++) { this.steer(0.9); this.go(-R.range(0.6, 5), 0.95); } for (const s of spots(3, 0.25, 1)) this.danger('arm', s, 60); this.line(0.4, 0.7, 3); break;
      case 'shot': for (let k = 0; k < 3; k++) { this.steer(0.85); this.go(-R.range(1, 6), 0.7); } all('shark', 4); this.line(0.8, 0.97, 2); break;
      case 'fang': { this.steer(0.5); const low = R.chance(0.5); for (const y of low ? [-7.4, -3.2] : [-3.2, -7.4]) { this.steer(0.45); this.go(y, 0.9); const p = { ...g }; const hang = y < -5; for (let x = -LANE - 0.4; x <= LANE + 0.6; x += 2.7) this.try('fang', p.s + R.range(-1.4, 1.4), x + R.range(-0.3, 0.3), fit(p.y + (hang ? 1 : -1) * (R.range(1.8, 2.7) + 0.9 * (0.6 - this.level.tight)), FLOOR + 0.6, -2.4), 0.45, { half: 1.1, look: hang ? R.next() * 0.49 : 0.51 + R.next() * 0.48 }); } this.line(0.3, 0.7, 3); break; }
      case 'whirl': {
        this.steer(0.8); const deep = -R.range(2.4, 5); this.go(deep, 0.7); const from = this.path.length; for (let k = 0; k < 3; k++) { this.steer(0.5); this.go(deep + R.range(-1, 1), 0.5); }
        let next = -1; for (let k = from; k < this.path.length; k++) { const p = this.path[k]!; if (p.s >= next) { this.add('whirl', p.s, p.x, p.y, 2.1); next = p.s + 8; } } break;
      }
      case 'geyser': {
        this.steer(0.7); this.go(-0.6, 0.95); const i0 = this.path.length; this.add('geyser', g.s, g.x, 0, 2); g.y = Math.max(0.2, g.y); g.vy = GEYSER_V; g.air = true; g.airTime = 0; g.peak = 0; this.steer(0.8); this.swim(3, () => false, (q) => !q.air); this.mark = i0; this.line(0.25, 0.8, 6); break;
      }
      case 'bell': {
        this.hop(5, 0.6); for (let k = 0; k < 3; k++) { this.add('bell', g.s, g.x, 0.2, 2.4); g.y = 0.6; g.vy = BELL_V; g.air = true; g.airTime = 0; g.peak = 0; this.steer(0.55); this.swim(3, () => false, (q) => q.air && q.vy < 0 && q.y < 0.9); } this.swim(1, () => false, (q) => !q.air); this.line(0.4, 0.95, 5); break;
      }
      case 'plate': this.steer(0.7); this.swim(1.6, () => true, (q) => q.y < -5); this.swim(3, () => false, (q) => q.air); this.add('plate', g.s, g.x, 0.05, 2.6); this.swim(3.5, () => false, (q) => !q.air); this.add('plate', g.s, g.x, 0.05, 2.6); this.line(0.5, 0.9, 4); break;
      case 'manta': { this.steer(0.6); this.go(-0.5, 0.8); this.add('manta', g.s, g.x, 0.5, 2.7); g.ride = RIDE; g.air = true; g.airTime = 0; g.peak = 0; this.begin(); for (const y of [-1.2, 0.9, -3.4, 0.2]) { this.steer(0.8); this.swim(RIDE / 4, () => y, (q) => q.ride <= 0); } this.swim(3, () => false, (q) => !q.air && q.ride <= 0); this.line(0.1, 0.9, 10); break; }
      case 'coil': { // three turns down the inside of the serpent, high and low by turns
        this.go(-0.6, 0.8); const from = g.s - 12, s0 = g.s, orb = (p: Sample): void => { this.add('orb', p.s, p.x, p.y, 1.7); };
        for (let k = 0; k < 3; k++) { this.steer(0.8); this.swim(1.2, () => true, (q) => q.y < -4.2); orb(g); this.swim(3, () => false, (q) => q.air); this.begin(); this.swim(3, () => false, (q) => !q.air); if (k < 2) orb(this.at(0.5)); }
        this.pepper1(s0 + 8, g.s, this.level.heat + 5); this.coils.push({ from, to: g.s + 14, stars: 5 }); break;
      }
      case 'in': this.steer(0.5); this.go(-5, 1.5); this.caves.push({ from: g.s, to: 0 }); this.go(-5, 0.8); this.line(0.3, 0.95, 5); break;
      case 'out': { this.go(-6.5, 0.8); this.caves[this.caves.length - 1]!.to = g.s; this.hop(6.8, 0.3); this.line(0.5, 0.95, 6); break; }
      case '*high': this.prize(this.hop(8.4), 0, 0.7); this.line(0.55, 0.72, 2); break;
      case '*low': { this.steer(0.8); this.go(-R.range(2, 4), 1.1); const p = this.at(0.75); this.go(-1.5, 0.4); this.prize({ s: p.s, x: p.x, y: FLOOR + 0.9 }, 1.4); break; }
      case 'chest': { this.steer(0.8); this.go(-R.range(2, 4), 1.2); const p = this.at(0.6), x = fit(p.x + 1.5 * (p.x > 0 ? -1 : 1), 1 - LANE, LANE - 1); this.add('chest', p.s, x, FLOOR + 1.1, 2.1); for (let k = 1; k < 4; k++) this.add('pearl', p.s - k * 3, x, FLOOR + 1.3 + k * k * 0.5, 1.25); break; }
      case 'gift': { this.steer(0.8); this.go(-R.range(1, 5), 1.1); const p = this.at(0.8); this.add('gift', p.s, fit(p.x + R.range(-1.6, 1.6), 1 - LANE, LANE - 1), p.y, 1.7); break; }
      case '*wide': { this.steer(0.9); this.go(this.roofAt(g.s) < 0 ? -5 : -0.8, 1.2); const p = this.at(0.7), far = p.x > 0 ? -4.4 : 4.4; this.try('pillar', p.s, p.x + far * 0.52, 0, 1.3, {}, -0.2); this.prize({ ...p, x: p.x + far }, 0.8, -0.6); break; }
      case 'fork': case '*fork': this.fork(w === '*fork'); break;
      case '*geode': { this.steer(0.8); this.go(-R.range(2.5, 6), 0.9); this.add('charge', g.s, g.x, g.y, 1.7); this.steer(0.5); this.go(this.roofAt(g.s) < 0 ? -4.6 : -R.range(3, 5.5), 1.35); this.add('star', g.s, g.x, g.y, 1.9, { shell: true }); this.go(-3, 0.5); break; }
      case 'topple': for (let k = 0; k < 2; k++) { this.steer(0.8); this.go(-R.range(3, 6.5), 0.95); } all('topple', 2); this.line(0.3, 0.9, 4); break;
      case 'cascade': { for (let k = 0; k < 6; k++) { this.steer(0.8); this.go(k % 2 ? -R.range(5.5, 7.5) : -R.range(3, 3.8), 0.66); } let side = 1; for (const s of spots(6, 0.12, 1)) { const p = this.near(s); side = -side; for (const half of [14, 12, 10]) if (this.try('topple', p.s, side * (LANE + 2.4), 0, 1.2, { half })) break; } this.line(0.1, 0.95, 7); break; }
      case 'press': { // two great blocks and the gap between them, on the move
        this.steer(0.7); const y = -R.range(3.6, 7.4), sway = 2.5, a = Math.asin(fit((y + 5.4) / sway, -1, 1)); this.go(y, 1.12); const p = { ...g }; this.go(y, 0.36); this.line(0.3, 0.7, 3);
        this.add('press', p.s, 0, p.y - sway * Math.sin(a), 1.1, { half: 2.75 - 0.75 * this.level.tight, sway, rate: ((R.chance(0.5) ? 1 : -1) * TAU) / R.range(44, 60), phase: a }); break;
      }
      case 'pour': for (let k = 0; k < 2; k++) { this.steer(0.9); this.go(R.chance(0.5) ? -7.2 : -R.range(1, 4), 1); } for (const s of spots(3, 0.3, 1)) this.danger('pour', s, 50); this.line(0.4, 0.9, 4); break;
      case 'surf': { this.steer(0.7); this.go(-0.6, 0.75); this.line(0.2, 0.9, 3); this.begin(); this.go(-7, 1.1); this.add('surf', g.s, 0, 0, 1.2); this.go(-6.4, 0.42); this.line(0.4, 0.8, 2); break; }
      case 'swarm': for (let k = 0; k < 3; k++) { this.steer(0.85); this.go(-R.range(1.5, 7.5), 0.85); } all('jelly', n * 2); this.line(0.15, 0.95, 5); break;
      case 'pack': for (let k = 0; k < 4; k++) { this.steer(0.95); this.go(k % 2 ? -R.range(1, 3) : -R.range(5, 7), 0.72); } all('shark', 7); this.line(0.7, 0.97, 3); break;
      case 'stream': { this.steer(0.4); const cave = this.roofAt(g.s) < 0; this.go(cave ? -5 : -3, 0.5); const i0 = this.path.length; this.thread(this.level.pace * 3.2, -7.4, cave ? -3 : -1.2); this.flow(i0); break; }
      case 'jet': { this.steer(0.5); this.go(-2, 0.4); const i0 = this.path.length; this.hop(6.2, 0.7); this.go(-4.4, 0.7); this.flow(i0); break; }
      case 'bones': case 'galleon': case 'colossus': case 'roots': case 'fleet': { // a landmark, and the water that runs through it
        this.hop(4, 0.3); this.line(0.5, 0.95, 4); this.begin(); this.go(-3, 0.45); const i0 = this.path.length, s0 = g.s, put = (m: string, s: number, x = 0, turn = 0, y = 0): void => { this.marks.push({ m, s: s0 + s, x, y, turn }); };
        const long = w === 'bones' ? 34 + n * 6.5 : w === 'galleon' ? 22 + n * 9 : w === 'roots' ? 14 + n * 13 : w === 'fleet' ? 10 + n * 14 : 74;
        if (w === 'bones') { put('skull', 20); for (let k = 0; k < n; k++) put('rib', 38 + k * 6.5); }
        else if (w === 'galleon') { for (let k = 0; k < n; k++) { put('hold', 14 + k * 9); if (k % 3 === 1) { const side = k % 2 ? 1 : -1; put('mast', 14 + k * 9, side * 10.4, side > 0 ? Math.PI : 0); } } put('stern', 12 + n * 9); }
        else if (w === 'roots') for (let k = 0; k < n; k++) put('roots', 14 + k * 13, 0, k % 2 ? Math.PI : 0);
        else if (w === 'fleet') for (let k = 0; k < n; k++) { const side = k % 2 ? 1 : -1; put('mast', 10 + k * 14, side * R.range(10.5, 13), side > 0 ? Math.PI : 0); put('mast', 16 + k * 14, -side * R.range(17, 26), R.range(-0.8, 0.8)); if (k % 2) put('hold', 14 + k * 14, side * 30, R.range(-0.5, 0.5), -3); if (k === n - 2) put('stern', 14 + k * 14); }
        else put('colossus', 42);
        this.thread(long); this.flow(i0); if (this.level.tight > 0.05) for (const s of spots(2, 0.35, 0.9)) this.danger('mine', s, 20); this.go(-2.4, 0.5); break;
      }
      case 'whale': this.hop(n, 0.4); this.line(0.45, 0.95, 6); this.add('whale', this.at(0.7).s, 0, 0, 1); break;
      case 'finale': this.go(-1.2, 0.5); this.finale = g.s; this.go(-1.2, 0.9); break;
      default: throw new Error(`no such beat: ${w}`);
    }
  }
}
