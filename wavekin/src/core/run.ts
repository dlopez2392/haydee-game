import { biomeAt, Course, HAZARDS, itemY, type Item } from './course';
import { newBody, RADIUS, stepBody, type Body } from './physics';

export type GameEvent =
  | { type: 'pearl'; x: number; y: number; s: number; chain: number }
  | { type: 'ring'; x: number; y: number; s: number }
  | { type: 'rescue'; x: number; y: number; s: number; pod: number }
  | { type: 'near'; x: number; y: number; s: number }
  | { type: 'hit'; x: number; y: number; s: number; lost: number }
  | { type: 'smash'; x: number; y: number; s: number; item: Item }
  | { type: 'perfect'; streak: number }
  | { type: 'out'; vy: number } | { type: 'in'; vy: number }
  | { type: 'rush' } | { type: 'rushEnd' }
  | { type: 'biome'; index: number }
  | { type: 'over' };

export const MAX_POD = 12;
export const RUSH_TIME = 6.5;
const EARLY = 0.24, LATE = 0.13; // perfect-dive window around the moment you touch the water

export interface Stats { pearls: number; rings: number; near: number; perfect: number; bestStreak: number; rescued: number; rushes: number; peak: number; maxPod: number; smashed: number }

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
  stats: Stats = { pearls: 0, rings: 0, near: 0, perfect: 0, bestStreak: 0, rescued: 0, rushes: 0, peak: 0, maxPod: 1, smashed: 0 };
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

  private perfect(): void {
    this.entryOk = false;
    this.streak++;
    this.stats.perfect++;
    this.stats.bestStreak = Math.max(this.stats.bestStreak, this.streak);
    this.body.boost = Math.min(15, this.body.boost + 7);
    this.body.vy -= 3;
    this.score += 60 * Math.min(5, this.streak) * this.mult;
    this.fill(0.13);
    this.events.push({ type: 'perfect', streak: this.streak });
  }

  private fill(n: number): void {
    if (this.rush > 0) return;
    this.flow = Math.min(1, this.flow + n);
    if (this.flow >= 1) { this.flow = 0; this.rush = RUSH_TIME; this.stats.rushes++; this.events.push({ type: 'rush' }); }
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
    if (crossed === 'out') this.events.push({ type: 'out', vy: b.vy });
    if (crossed === 'in') {
      this.events.push({ type: 'in', vy });
      this.stats.peak = Math.max(this.stats.peak, b.peak);
      this.entryOk = b.airTime > 0.45;
      this.entryAt = this.time;
      if (this.entryOk && this.hold && this.time - this.pressAt < EARLY) this.perfect();
    }
    if (this.entryOk && !b.air && this.time - this.entryAt > LATE) { this.entryOk = false; this.streak = 0; }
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
    this.course.extend(b.s + 260);
    this.touch(from, dt);
    if (this.cursor++ % 240 === 0) this.course.prune(b.s - 30);
  }

  private touch(from: number, dt: number): void {
    const b = this.body;
    for (const i of this.course.items) {
      if (i.done || i.s < from - 4) continue;
      if (i.s > b.s + 16) break;
      const y = itemY(i, this.time), ds = i.s - b.s, dx = i.x - b.x, dy = y - b.y;
      if (i.kind === 'pearl') {
        const reach = this.rush > 0 ? 7 : 2.4;
        const d = Math.hypot(dx, dy, ds);
        if (d < reach) { const k = Math.min(1, dt * (this.rush > 0 ? 14 : 9)); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.3 && Math.hypot(dx, dy) < i.r) {
          i.done = true; this.chain++; this.chainT = 1.5; this.stats.pearls++;
          this.score += 5 * this.mult; this.fill(0.0085);
          this.events.push({ type: 'pearl', x: i.x, y: i.y, s: i.s, chain: this.chain });
        }
      } else if (i.kind === 'kin') {
        if (Math.hypot(dx, dy, ds) < 5) { const k = Math.min(1, dt * 3.5); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.6 && Math.hypot(dx, dy) < i.r + (this.rush > 0 ? 3 : 0)) {
          i.done = true; this.pod = Math.min(MAX_POD, this.pod + 1);
          this.stats.rescued++; this.stats.maxPod = Math.max(this.stats.maxPod, this.pod);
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
      } else if (HAZARDS.has(i.kind)) {
        const hx = i.kind === 'bar' ? Math.max(0, Math.abs(dx) - i.half) : Math.abs(dx);
        const hy = i.kind === 'pillar' ? (b.y > 8 ? 9 : 0) : dy;
        const gap = Math.hypot(hx, hy, ds) - i.r - RADIUS;
        if (gap < 0) {
          if (this.rush > 0) {
            i.done = true; this.stats.smashed++; this.score += 80 * this.mult;
            this.events.push({ type: 'smash', x: i.x, y, s: i.s, item: i });
          } else if (this.safe <= 0) { i.done = true; this.hit(i, y); if (this.over) return; }
        } else if (from < i.s && b.s >= i.s) {
          const side = Math.hypot(hx, hy) - i.r - RADIUS;
          i.done = true;
          if (side < 1.15 && this.safe <= 0 && this.rush <= 0) {
            this.stats.near++; this.score += 30 * this.mult; this.fill(0.05);
            this.events.push({ type: 'near', x: i.x, y, s: i.s });
          }
        }
      }
    }
  }

  private hit(i: Item, y: number): void {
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
