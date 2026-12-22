import { boonInfo, type Boon } from './boons';
import { BELL_V, biomeAt, Course, GATE_X, GEYSER_V, HAZARDS, itemY, type Coil, type Item } from './course';
import { newBody, RADIUS, stepBody, type Body } from './physics';

export type GameEvent =
  | { type: 'pearl'; x: number; y: number; s: number; chain: number }
  | { type: 'ring'; x: number; y: number; s: number }
  | { type: 'rescue'; x: number; y: number; s: number; pod: number }
  | { type: 'near'; x: number; y: number; s: number }
  | { type: 'hit'; x: number; y: number; s: number; lost: number }
  | { type: 'smash'; x: number; y: number; s: number; item: Item }
  | { type: 'perfect'; streak: number; tricks: number }
  | { type: 'trick'; kind: Flick; n: number }
  | { type: 'boon'; boon: Boon; level: number; lane: number; s: number }
  | { type: 'shield'; x: number; y: number; s: number }
  | { type: 'whirl'; x: number; y: number; s: number; n: number }
  | { type: 'geyser' | 'plate'; x: number; y: number; s: number }
  | { type: 'bell'; x: number; y: number; s: number; n: number }
  | { type: 'coil'; coil: Coil } | { type: 'star'; x: number; y: number; s: number; got: number } | { type: 'coilEnd'; bond: boolean }
  | { type: 'out'; vy: number } | { type: 'in'; vy: number }
  | { type: 'rush' } | { type: 'rushEnd' }
  | { type: 'biome'; index: number }
  | { type: 'over' };

export type Flick = 'left' | 'right' | 'up';
export const MAX_POD = 12;
export const RUSH_TIME = 6.5;
const EARLY = 0.24, LATE = 0.13; // perfect-dive window around the moment you touch the water

export interface Stats { pearls: number; rings: number; near: number; perfect: number; bestStreak: number; rescued: number; rushes: number; peak: number; maxPod: number; smashed: number; tricks: number; bonds: number; boons: number }

/** One run: the swimmer, the course, scoring and rules. Knows nothing about graphics or input devices. */
export class Run {
  body: Body = newBody(0);
  course: Course;
  time = 0;
  hold = false;
  /** True while the thumb is sliding sideways: in the air that steers without slamming you down. */
  glide = false;
  targetX = 0;
  pod = 1;
  score = 0;
  flow = 0;
  rush = 0;
  safe = 0;
  over = false;
  revived = false;
  chain = 0;
  streak = 0;
  events: GameEvent[] = [];
  stats: Stats = { pearls: 0, rings: 0, near: 0, perfect: 0, bestStreak: 0, rescued: 0, rushes: 0, peak: 0, maxPod: 1, smashed: 0, tricks: 0, bonds: 0, boons: 0 };
  boons: Partial<Record<Boon, number>> = {};
  /** Hits the Guardian Shell can still take. */
  shells = 0;
  /** Burning through the air with Comet Leap. */
  comet = false;
  /** Rolls and flutters since leaving the water. */
  tricks = 0;
  coil: Coil | null = null;
  stars = 0;
  private hops = 0;
  private rode = 0;
  private rodeAt = -9;
  private trickAt = -9;
  private fluttered = false;
  private pressAt = -9;
  private entryAt = -9;
  private entryOk = false;
  private chainT = 0;
  private biome = 0;
  private cursor = 0;

  constructor(readonly seed: number, pod = 1) {
    this.course = new Course(seed);
    this.course.extend(260);
    this.pod = pod;
    this.stats.maxPod = pod;
  }

  get mult(): number { return (1 + this.pod) * (this.rush > 0 ? 2 : 1); }

  press(): void {
    if (this.hold) return;
    this.hold = true;
    this.pressAt = this.time;
    if (this.entryOk && this.time - this.entryAt < LATE) this.perfect();
  }
  release(): void { this.hold = false; }

  has(b: Boon): number { return this.boons[b] ?? 0; }
  get rushTime(): number { return RUSH_TIME * (1 + 0.25 * this.has('tide')); }
  /** The Tide Gate coming up, if one is close enough to choose from. */
  get gate(): Item | null { for (const i of this.course.items) { if (i.s > this.body.s + 95) break; if (i.kind === 'gate' && !i.done && i.s > this.body.s) return i; } return null; }
  /** The three powers at a gate, left to right; ones you already hold in full are skipped. */
  offers(g: Item): Boon[] { return g.boons!.filter((b) => this.has(b) < boonInfo(b).max).slice(0, 3); }
  static lane(x: number): number { return x < -GATE_X / 2 ? 0 : x > GATE_X / 2 ? 2 : 1; }

  /** A flick in the air: sideways rolls, up flutters once per leap for extra height. */
  trick(kind: Flick): boolean {
    const b = this.body;
    if (this.over || !b.air || b.airTime < 0.06 || this.time - this.trickAt < 0.34 || (kind === 'up' && this.fluttered)) return false;
    this.trickAt = this.time; this.tricks++; this.stats.tricks++;
    if (kind === 'up') { this.fluttered = true; b.vy = Math.max(b.vy + 3, 8.5); }
    this.score += 20 * Math.min(4, this.tricks) * this.mult; this.fill(0.015);
    this.events.push({ type: 'trick', kind, n: this.tricks });
    return true;
  }

  private perfect(): void {
    this.entryOk = false;
    this.streak++;
    this.stats.perfect++;
    this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
    this.body.boost = Math.min(15, this.body.boost + 7);
    this.body.vy -= 3;
    this.score += (60 * Math.min(5, this.streak) + 50 * Math.min(6, this.tricks)) * this.mult;
    this.fill(0.13 + 0.03 * Math.min(4, this.tricks));
    this.events.push({ type: 'perfect', streak: this.streak, tricks: this.tricks });
    this.tricks = 0;
    const razor = this.has('razor'), b = this.body;
    if (razor) for (const i of this.course.items) if (!i.done && HAZARDS.has(i.kind) && i.s > b.s && i.s < b.s + 16 + 9 * razor && Math.abs(i.x - b.x) < 3.2 + razor) this.smash(i);
  }

  private smash(i: Item): void {
    i.done = true; this.stats.smashed++; this.score += 80 * this.mult;
    this.events.push({ type: 'smash', x: i.x, y: itemY(i, this.time), s: i.s, item: i });
  }

  private fill(n: number): void {
    if (this.rush > 0) return;
    this.flow = Math.min(1, this.flow + (n >= 1 ? 1 : n / (1 + 0.16 * Math.min(8, this.stats.rushes)))); // each rush takes a little more earning
    if (this.flow >= 1) { this.flow = 0; this.rush = this.rushTime; this.stats.rushes++; this.events.push({ type: 'rush' }); }
  }

  step(dt: number): void {
    if (this.over) return;
    const n = Math.max(1, Math.ceil(dt / 0.0085));
    for (let i = 0; i < n && !this.over; i++) this.tick(dt / n);
  }

  private tick(dt: number): void {
    const b = this.body;
    this.time += dt;
    const from = b.s;
    const vy = b.vy;
    const crossed = stepBody(b, this.hold && !(b.air && this.glide), this.targetX, dt, this.rush > 0);
    if (crossed === 'out') { this.events.push({ type: 'out', vy: b.vy }); this.launch(); this.hops = 0; }
    this.comet = b.air && this.has('comet') > 0 && b.peak > 6.4 - this.has('comet');
    if (crossed === 'in') {
      this.events.push({ type: 'in', vy });
      this.stats.peak = Math.max(this.stats.peak, b.peak);
      this.entryOk = b.airTime > 0.45;
      this.entryAt = this.time;
      if (this.entryOk && this.hold && this.time - this.pressAt < EARLY) this.perfect();
    }
    if (this.entryOk && !b.air && this.time - this.entryAt > LATE) { this.entryOk = false; this.streak = 0; this.tricks = 0; }
    if (this.rush > 0) {
      this.rush -= dt;
      if (this.rush <= 0) { this.rush = 0; this.safe = Math.max(this.safe, 1); this.events.push({ type: 'rushEnd' }); }
    }
    this.safe = Math.max(0, this.safe - dt);
    this.chainT -= dt;
    if (this.chainT <= 0) this.chain = 0;
    this.score += (b.s - from) * this.mult * 0.5;

    const bi = biomeAt(b.s);
    if (bi !== this.biome) { this.biome = bi; this.score += 500 * this.mult; this.events.push({ type: 'biome', index: bi }); }
    if (!this.coil) { const c = this.course.coils[0]; if (c && b.s > c.from - 45) { this.course.coils.shift(); if (b.s < c.from + 20) { this.coil = c; this.stars = 0; this.events.push({ type: 'coil', coil: c }); } } }
    else if (b.s > this.coil.to) this.endCoil();
    this.course.extend(b.s + 260);
    this.touch(from, dt);
    if (this.cursor++ % 240 === 0) this.course.prune(b.s - 30);
  }

  private launch(): void { this.tricks = 0; this.fluttered = false; }
  private endCoil(): void {
    const bond = this.stars >= 4; this.coil = null;
    if (bond) { this.stats.bonds++; this.score += 1500 * this.mult; this.pod = Math.min(MAX_POD, this.pod + 1); this.stats.maxPod = Math.max(this.stats.maxPod, this.pod); }
    this.events.push({ type: 'coilEnd', bond });
    if (bond) this.fill(1);
  }

  private touch(from: number, dt: number): void {
    const b = this.body;
    for (const i of this.course.items) {
      if (i.done || i.s < from - 4) continue;
      if (i.s > b.s + 16) break;
      const y = itemY(i, this.time), ds = i.s - b.s, dx = i.x - b.x, dy = y - b.y;
      if (i.kind === 'pearl') {
        const reach = Math.max(this.rush > 0 ? 7 : 2.4, 2.4 + 2.1 * this.has('moon'));
        const d = Math.hypot(dx, dy, ds);
        if (d < reach) { const k = Math.min(1, dt * (reach > 2.4 ? 14 : 9)); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.3 && Math.hypot(dx, dy) < i.r) {
          i.done = true; this.chain++; this.chainT = 1.5; this.stats.pearls += 1 + this.has('gold');
          this.score += 5 * (1 + this.has('gold')) * this.mult; this.fill(0.0055);
          this.events.push({ type: 'pearl', x: i.x, y: i.y, s: i.s, chain: this.chain });
        }
      } else if (i.kind === 'kin') {
        if (Math.hypot(dx, dy, ds) < 5) { const k = Math.min(1, dt * 3.5); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.6 && Math.hypot(dx, dy) < i.r + (this.rush > 0 ? 3 : 0)) {
          const n = 1 + this.has('song'); i.done = true; this.pod = Math.min(MAX_POD, this.pod + n);
          this.stats.rescued += n; this.stats.maxPod = Math.max(this.stats.maxPod, this.pod);
          this.score += 100 * this.mult; this.fill(0.08);
          this.events.push({ type: 'rescue', x: i.x, y: i.y, s: i.s, pod: this.pod });
        }
      } else if (i.kind === 'ring') {
        if (from < i.s && b.s >= i.s) {
          i.done = true;
          if (Math.hypot(dx, dy) < i.r + 0.25) {
            this.stats.rings++; b.boost = Math.min(15, b.boost + 5);
            this.score += 40 * this.mult; this.fill(0.11);
            this.events.push({ type: 'ring', x: i.x, y: i.y, s: i.s });
          }
        }
      } else if (i.kind === 'star') {
        if (Math.hypot(dx, dy, ds) < 5) { const k = Math.min(1, dt * 5); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.8 && Math.hypot(dx, dy) < i.r) { i.done = true; this.stars++; this.score += 200 * this.mult; this.fill(0.06); this.events.push({ type: 'star', x: i.x, y: i.y, s: i.s, got: this.stars }); }
      } else if (i.kind === 'whirl') {
        if (from < i.s && b.s >= i.s) {
          i.done = true;
          if (Math.hypot(dx, dy) < i.r) { this.rode = this.time - this.rodeAt < 0.8 ? this.rode + 1 : 1; this.rodeAt = this.time; b.boost = Math.min(15, b.boost + 2.2); this.score += 15 * this.rode * this.mult; this.fill(0.011); this.events.push({ type: 'whirl', x: i.x, y: i.y, s: i.s, n: this.rode }); }
        }
      } else if (i.kind === 'geyser') {
        if (Math.abs(ds) < 1.7 && Math.abs(dx) < i.r && b.y > -2.2 && b.y < 2.5) {
          i.done = true; b.y = Math.max(0.2, b.y); b.vy = GEYSER_V; b.air = true; b.airTime = 0; b.peak = 0; this.launch();
          this.score += 80 * this.mult; this.fill(0.06); this.events.push({ type: 'geyser', x: i.x, y: 0, s: i.s });
        }
      } else if (i.kind === 'bell') {
        if (b.air && b.vy < 0 && b.y < 1.5 && Math.hypot(dx, ds) < i.r) {
          i.done = true; b.y = Math.max(0.6, b.y); b.vy = BELL_V; b.airTime = 0; b.peak = 0; this.fluttered = false; this.hops++;
          this.score += 60 * this.hops * this.mult; this.fill(0.05); this.events.push({ type: 'bell', x: i.x, y: i.y, s: i.s, n: this.hops });
        }
      } else if (i.kind === 'plate') {
        if (Math.abs(b.y) < 0.9 && Math.abs(dx) < i.r && Math.abs(ds) < i.r) { i.done = true; b.boost = Math.min(15, b.boost + 3); this.score += 60 * this.mult; this.fill(0.045); this.events.push({ type: 'plate', x: i.x, y: 0, s: i.s }); }
      } else if (i.kind === 'gate') {
        if (b.s >= i.s) {
          i.done = true; const lane = Run.lane(b.x), id = this.offers(i)[lane]!; this.boons[id] = this.has(id) + 1; this.stats.boons++;
          if (id === 'shell') this.shells++;
          this.safe = Math.max(this.safe, 0.8); this.events.push({ type: 'boon', boon: id, level: this.has(id), lane, s: i.s });
        }
      } else if (HAZARDS.has(i.kind)) {
        const hx = i.kind === 'bar' ? Math.max(0, Math.abs(dx) - i.half) : Math.abs(dx);
        const hy = i.kind === 'pillar' ? (b.y > 8 ? 9 : 0) : dy;
        const gap = Math.hypot(hx, hy, ds) - i.r - RADIUS;
        if (gap < 0) {
          if (this.rush > 0 || this.comet) this.smash(i);
          else if (this.safe <= 0) { i.done = true; this.hit(i, y); if (this.over) return; }
        } else if (from < i.s && b.s >= i.s) {
          const side = Math.hypot(hx, hy) - i.r - RADIUS;
          i.done = true;
          if (side < 1.15 && this.safe <= 0 && this.rush <= 0) {
            const n = 1 + 2 * this.has('nerve'); this.stats.near++; this.score += 30 * n * this.mult; this.fill(0.05 * (1 + this.has('nerve')));
            this.events.push({ type: 'near', x: i.x, y, s: i.s });
          }
        }
      }
    }
  }

  private hit(i: Item, y: number): void {
    if (this.shells > 0) { this.shells--; this.safe = 1.4; this.events.push({ type: 'shield', x: this.body.x, y: this.body.y, s: this.body.s }); return; }
    const lost = Math.ceil(this.pod / 2);
    const b = this.body;
    this.streak = 0; this.chain = 0; b.boost = 0; b.pace = 0.45; this.safe = 1.7;
    this.flow *= 0.5;
    this.events.push({ type: 'hit', x: i.x, y, s: i.s, lost });
    if (this.pod === 0) { this.over = true; this.events.push({ type: 'over' }); return; }
    this.pod -= lost;
  }

  /** Second wind: once per run, with a small pod and clear water ahead. */
  revive(): void {
    this.over = false; this.revived = true; this.pod = 2; this.safe = 2.6; this.body.pace = 0.7;
    for (const i of this.course.items) if (HAZARDS.has(i.kind) && i.s < this.body.s + 45) i.done = true;
  }
}
