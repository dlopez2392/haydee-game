import { boonInfo, type Boon } from './boons';
import { BELL_V, biomeAt, Course, GATE_X, GEYSER_V, HAZARDS, room, where, type Coil, type Item, type Spot } from './course';
import { NO_PERKS, toolInfo, TOOLS, type Perks, type Tool, type Upgrade } from './meta';
import type { Level } from './levels';
import { DEEP, JUMP_V, newBody, pace, RADIUS, RIDE, stepBody, UP, type Body } from './physics';
import { Stage } from './stage';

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
  | { type: 'gift' | 'use'; tool: Tool; x: number; y: number; s: number } | { type: 'spent' }
  | { type: 'barrel' | 'chest'; x: number; y: number; s: number; n: number; tool: Tool | null }
  | { type: 'manta'; x: number; y: number; s: number } | { type: 'dismount' }
  | { type: 'mate'; x: number; y: number; s: number }
  | { type: 'jump'; x: number; y: number; s: number }
  | { type: 'out'; vy: number } | { type: 'in'; vy: number }
  | { type: 'rush' } | { type: 'rushEnd' }
  | { type: 'biome'; index: number }
  | { type: 'prize' | 'orb'; x: number; y: number; s: number; got: number } | { type: 'strike'; n: number }
  | { type: 'surge'; x: number; y: number; s: number } | { type: 'charge'; x: number; y: number; s: number; n: number } | { type: 'full'; n: number } | { type: 'clink'; x: number; y: number; s: number } | { type: 'finale' }
  | { type: 'flow'; x: number; y: number; s: number; n: number; of: number } | { type: 'ride'; k: number; clean: boolean; x: number; y: number; s: number }
  | { type: 'goal' } | { type: 'won' } | { type: 'lost'; why: Lost }
  | { type: 'over' };

/** Why a level was lost: no hearts left, caught from behind, or too little of what it asked for. */
export type Lost = 'hearts' | 'caught' | 'short';
export type Flick = 'left' | 'right' | 'up';
export const MAX_POD = 12;
export const RUSH_TIME = 5;
export const HEARTS = 3;
/** How far back a chaser starts, and the furthest it ever falls behind. */
export const LEAD = 26, FAR = 38;
/** A surge: how many can be held, how long one lasts, and what daring is worth. */
export const SURGES = 3, SURGE_TIME = 0.6;
const DARE = { near: 0.34, perfect: 0.34, trick: 0.09, ring: 0.12, ride: 0.6 };
const EARLY = 0.3, LATE = 0.16; // perfect-dive window around the moment you touch the water

export interface Stats { pearls: number; rings: number; near: number; perfect: number; bestStreak: number; rescued: number; rushes: number; peak: number; maxPod: number; smashed: number; tricks: number; bonds: number; boons: number; barrels: number; chests: number; rides: number; streams: number; tools: number }

/** One run: the swimmer, the course, scoring and rules. Knows nothing about graphics or input devices. */
export class Run {
  body: Body = newBody(0);
  course: Course;
  time = 0;
  /** The height the kin is reaching for; see physics.ts. */
  aim = UP;
  /** Above 1 while time runs slow, so that steering does not. */
  reflex = 1;
  private pulled = false;
  private jumpAt = -9;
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
  stats: Stats = { pearls: 0, rings: 0, near: 0, perfect: 0, bestStreak: 0, rescued: 0, rushes: 0, peak: 0, maxPod: 1, smashed: 0, tricks: 0, bonds: 0, boons: 0, barrels: 0, chests: 0, rides: 0, streams: 0, tools: 0 };
  boons: Partial<Record<Boon, number>> = {};
  /** Hits the Guardian Shell can still take. */
  shells = 0;
  /** Burning through the air with Comet Leap. */
  comet = false;
  /** Rolls and flutters since leaving the water. */
  tricks = 0;
  /** Tools in hand, next one first, and what is running now. */
  bag: Tool[] = [];
  readonly on: Record<'dash' | 'magnet' | 'bubble', number> = { dash: 0, magnet: 0, bubble: 0 };
  /** Counts down to the pufferfish's next rescue. */
  mateIn = 4;
  coil: Coil | null = null;
  stars = 0;
  // ---- the Voyage: one level with an end
  readonly stage: Stage | null = null;
  hearts = HEARTS;
  /** Star prizes taken (by their order in the level), and sparks. */
  prizes: number[] = [];
  orbs = 0;
  /** Surges in hand (the fraction is the next one filling), seconds left of the one running, and what it has broken. */
  surge = 1; surging = 0; private broke = 0;
  /** Steps kept to in the slipstream so far, and how long since the last one. */
  inFlow = 0; flowT = 0;
  /** The last act has begun. */
  finale = false;
  /** How far behind the chaser is. */
  gap = LEAD;
  won = false;
  lost: Lost | null = null;
  private met = false;
  private o: Spot = { s: 0, x: 0, y: 0 };
  private hops = 0;
  private rode = 0;
  private rodeAt = -9;
  private trickAt = -9;
  private flutters = 0;
  private pressAt = -9;
  private entryAt = -9;
  private entryOk = false;
  private chainT = 0;
  private biome = 0;
  private cursor = 0;

  constructor(readonly seed: number, pod = 1, readonly perks: Perks = NO_PERKS, readonly from = 0, readonly level: Level | null = null) {
    this.stage = level ? new Stage(level) : null; this.course = this.stage ?? new Course(seed); this.body.base = level?.pace ?? 0;
    this.body.s = from; this.course.extend(from + 260); if (from) { this.course.prune(from + 30); this.biome = biomeAt(from); }
    if (perks.mate === 'turtle') this.shells = 1;
    if (perks.bag || perks.mate === 'octo') this.bag.push(TOOLS[seed % TOOLS.length]!.id);
    this.pod = pod;
    this.stats.maxPod = pod;
  }

  static voyage(level: Level, perks: Perks = NO_PERKS): Run { return new Run(level.id, 0, perks, 0, level); }
  /** How much of what the level asks for is in hand, and how much it takes. */
  get got(): number { const k = this.level?.goal.kind; return k === 'rescue' ? this.stats.rescued : k === 'hoops' ? this.stats.rings : k === 'orbs' ? this.orbs : 0; }
  get need(): number { const g = this.level?.goal; return g && 'need' in g ? g.need : 0; }
  get progress(): number { return this.stage ? Math.max(0, Math.min(1, this.body.s / this.stage.finish)) : 0; }

  get mult(): number { return (1 + this.pod) * (this.rush > 0 ? 2 : 1); }

  /** Pulling down: the kin is being sent under water. */
  get hold(): boolean { return this.pulled; }
  reach(y: number): void {
    this.aim = y;
    if (y > -0.4) this.pulled = false;
    else if (y < -1 && !this.pulled) { this.pulled = true; this.pressAt = this.time; if (this.entryOk && this.time - this.entryAt < LATE) this.perfect(); }
  }
  press(): void { this.reach(DEEP); }
  release(): void { this.reach(UP); }
  /** A swipe up: jumps from the water at any depth (deeper goes higher), flutters in the air. */
  flick(): boolean {
    const b = this.body; if (b.ride > 0) return false; if (b.air) return this.trick('up');
    if (this.over || this.time - this.jumpAt < 0.3) return false;
    this.jumpAt = this.time; b.vy = Math.max(b.vy, JUMP_V); this.reach(UP); this.events.push({ type: 'jump', x: b.x, y: b.y, s: b.s }); return true;
  }
  /** A tap uses what you are carrying. Empty-handed it surges from the water, and rolls in the air. */
  tap(): void { if (this.bag.length) this.use(); else if (this.body.air || !this.dashes()) this.roll(); }
  /** Spends a surge: a short burst that breaks whatever it meets. */
  private dashes(): boolean {
    if (!this.level || this.over || this.surge < 1 || this.surging > 0 || this.body.ride > 0) return false; const b = this.body;
    this.surge--; this.surging = SURGE_TIME; this.broke = 0; this.events.push({ type: 'surge', x: b.x, y: b.y, s: b.s }); return true;
  }
  /** Daring fills the next surge. */
  private dare(n: number): void {
    if (!this.level || this.surge >= SURGES) return; const had = Math.floor(this.surge + 1e-6); this.surge = Math.min(SURGES, this.surge + n);
    if (Math.floor(this.surge + 1e-6) > had) { this.surge = Math.min(SURGES, Math.max(this.surge, had + 1)); this.events.push({ type: 'full', n: had + 1 }); }
  }
  use(): void {
    const id = this.bag.shift(); if (!id || this.over) return; const b = this.body, long = 1 + 0.12 * this.rank('tools') + (this.perks.mate === 'octo' ? 0.4 : 0);
    this.stats.tools++; this.score += 50 * this.mult;
    if (id === 'storm') { for (const i of this.course.items) if (i.shell && i.s > b.s && i.s < b.s + 45) i.shell = false; else if (!i.done && HAZARDS.has(i.kind) && i.s > b.s && i.s < b.s + (this.level ? 45 : 80)) { this.smash(i); this.earn(2); } } else this.on[id] = toolInfo(id).secs * long;
    this.events.push({ type: 'use', tool: id, x: b.x, y: b.y, s: b.s });
  }
  /** Takes a tool. With full pockets the oldest one goes off at once, so nothing is wasted. */
  private take(t: Tool): void { if (this.bag.length >= this.perks.slots) this.use(); this.bag.push(t); }
  private earn(n: number): void { this.stats.pearls += n; this.score += 5 * n * this.mult; }
  /** Nothing in the way can hurt: it shatters instead. */
  get mighty(): boolean { return this.rush > 0 || this.comet || this.on.dash > 0 || this.surging > 0 || this.body.ride > 0; }
  roll(): boolean { return this.trick(this.body.vx > 0.5 || (this.body.vx > -0.5 && this.stats.tricks % 2 === 0) ? 'right' : 'left'); }

  rank(u: Upgrade): number { return this.perks.levels[u] ?? 0; }
  has(b: Boon): number { return this.boons[b] ?? 0; }
  get rushTime(): number { return RUSH_TIME * (1 + 0.25 * this.has('tide')); }
  /** The Tide Gate coming up, if one is close enough to choose from. */
  get gate(): Item | null { for (const i of this.course.items) { if (i.s > this.body.s + 95) break; if (i.kind === 'gate' && !i.done && i.s > this.body.s) return i; } return null; }
  /** The three powers at a gate, left to right; ones you already hold in full are skipped. */
  offers(g: Item): Boon[] { return g.boons!.filter((b) => this.has(b) < boonInfo(b).max).slice(0, 3); }
  static lane(x: number): number { return x < -GATE_X / 2 ? 0 : x > GATE_X / 2 ? 2 : 1; }

  /** Tricks in the air: rolls, and one flutter per leap for extra height. */
  trick(kind: Flick): boolean {
    const b = this.body;
    if (this.over || !b.air || b.airTime < 0.06 || this.time - this.trickAt < 0.34 || b.ride > 0 || (kind === 'up' && this.flutters >= (this.perks.mate === 'raylet' ? 2 : 1))) return false;
    this.trickAt = this.time; this.tricks++; this.stats.tricks++;
    if (kind === 'up') { this.flutters++; b.vy = Math.max(b.vy + 3, 8.5); }
    this.score += 20 * Math.min(4, this.tricks) * this.mult; this.fill(0.015); this.dare(DARE.trick);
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
    this.dare(DARE.perfect); this.fill(0.13 + 0.03 * Math.min(4, this.tricks));
    this.events.push({ type: 'perfect', streak: this.streak, tricks: this.tricks });
    this.tricks = 0;
    const razor = this.has('razor') + (this.perks.mate === 'drake' ? 1 : 0), b = this.body;
    if (razor) for (const i of this.course.items) if (!i.done && HAZARDS.has(i.kind) && i.s > b.s && i.s < b.s + 16 + 9 * razor && Math.abs(i.x - b.x) < 3.2 + razor) this.smash(i);
  }

  private at(i: Item): Spot { return where(i, this.time, this.body.s, { s: 0, x: 0, y: 0 }); }
  private smash(i: Item): void {
    i.done = true; this.stats.smashed++; this.score += 80 * this.mult;
    if (this.surging > 0) { this.earn(3); this.surging = Math.max(this.surging, 0.22); if (i.kind === 'arm' && this.level?.boss === 'kraken') this.spark(i); if (++this.broke === 1) this.body.boost += 2; }
    this.events.push({ type: 'smash', ...this.at(i), item: i });
  }

  /** A spark of the beast's own light. */
  private spark(i: Item): void { this.orbs++; this.events.push({ type: 'orb', x: i.x, y: Math.min(0, this.body.y), s: i.s, got: this.orbs }); if (this.level?.boss === 'kraken' && this.orbs % 3 === 0) this.events.push({ type: 'strike', n: this.orbs / 3 }); }
  private fill(n: number): void {
    if (this.level || this.rush > 0) return; 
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
    const vy = b.vy, riding = b.ride > 0;
    for (const k of ['dash', 'magnet', 'bubble'] as const) if (this.on[k] > 0 && (this.on[k] -= dt) <= 0) { this.on[k] = 0; if (k === 'dash') this.safe = Math.max(this.safe, 0.7); this.events.push({ type: 'spent' }); }
    if (this.surging > 0) { b.boost = Math.max(b.boost, 19); if ((this.surging -= dt) <= 0) { this.surging = 0; b.boost = Math.min(b.boost, 9); this.safe = Math.max(this.safe, 0.3); } }
    if (this.stage && !this.finale && b.s > this.stage.finale) { this.finale = true; this.events.push({ type: 'finale' }); }
    if (this.on.dash > 0) b.boost = Math.max(b.boost, 17);
    b.roof = this.course.roofAt(b.s); if (this.level?.wind) b.push = this.gust(b.s) * this.level.wind;
    const crossed = stepBody(b, this.aim, this.targetX, dt, this.rush > 0, this.reflex);
    if (riding && b.ride <= 0) { this.launch(); this.safe = Math.max(this.safe, 0.8); this.events.push({ type: 'dismount' }); }
    if (crossed === 'out') { b.vy *= 1 + 0.03 * this.rank('spring'); this.events.push({ type: 'out', vy: b.vy }); this.launch(); this.hops = 0; }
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
    if (this.perks.mate === 'puffer' && (this.mateIn -= dt) <= 0) this.pop();
    this.chainT -= dt; this.flowT = Math.max(0, this.flowT - dt);
    if (this.chainT <= 0) this.chain = 0;
    this.score += (b.s - from) * this.mult * 0.5;

    const bi = biomeAt(b.s);
    if (bi !== this.biome) { this.biome = bi; this.score += 500 * this.mult; this.events.push({ type: 'biome', index: bi }); if (this.perks.mate === 'turtle' && !this.shells) this.shells = 1; }
    if (!this.coil) { const c = this.course.coils[0]; if (c && b.s > c.from - 45) { this.course.coils.shift(); if (b.s < c.from + 20) { this.coil = c; this.stars = 0; this.events.push({ type: 'coil', coil: c }); } } }
    else if (b.s > this.coil.to) this.endCoil();
    this.course.extend(b.s + 260);
    this.touch(from, dt); if (this.level && !this.over) this.referee(dt);
    if (this.cursor++ % 240 === 0) this.course.prune(b.s - 30);
  }

  /** The pufferfish bursts whatever you are about to swim into. */
  private pop(): void {
    const b = this.body, t = this.course.items.find((i) => !i.done && HAZARDS.has(i.kind) && i.s > b.s + 3 && i.s < b.s + 17 && Math.abs(i.x - b.x) < i.half + 1.9 && (i.kind === 'pillar' || Math.abs(this.at(i).y - b.y) < 2.6));
    if (!t) return; this.mateIn = this.level ? 16 : 11; this.events.push({ type: 'mate', ...this.at(t) }); this.smash(t);
  }
  /** Between -1 and 1: the wind comes in long shoves with calm between them. */
  gust(s: number): number { const a = Math.sin(s * 0.021 + 1), b = Math.sin(s * 0.0087); return Math.max(-1, Math.min(1, a * 1.5)) * (0.55 + 0.45 * b) * Math.min(1, s / 120); }
  /** Is the level won, lost or still open? */
  private referee(dt: number): void {
    const b = this.body, l = this.level!, end = this.stage!.finish;
    if (l.chase && b.s < end) {
      const mine = pace(b) * b.pace + b.boost + (b.ride > 0 ? 6 : 0), its = pace(b) + l.chase * (this.gap < 9 ? 0.45 : 1) + Math.max(0, b.boost) * 0.1;
      this.gap = Math.min(FAR, this.gap + (mine - its) * dt); if (this.gap <= 0) return this.lose('caught');
    }
    if (this.need && !this.met) {
      if (this.got >= this.need) { this.met = true; this.events.push({ type: 'goal' }); }
      else { const k = l.goal.kind === 'rescue' ? 'kin' : l.goal.kind === 'hoops' ? 'ring' : 'orb'; let left = 0; for (const i of this.course.items) if (i.kind === k && !i.done && i.s > b.s - 2) left++; if (this.got + left < this.need) return this.lose('short'); }
    }
    if (b.s >= end) { this.won = true; this.over = true; this.events.push({ type: 'won' }); }
  }
  private lose(why: Lost): void { this.lost = why; this.over = true; this.events.push({ type: 'lost', why }, { type: 'over' }); }
  /** The lap of honour: swimming on after the finish, with nothing left to hit. */
  coast(dt: number): void {
    const b = this.body, n = Math.max(1, Math.ceil(dt / 0.0085)); this.time += dt; b.push = 0; b.roof = 99;
    for (let i = 0; i < n; i++) { const vy = b.vy, c = stepBody(b, this.aim, this.targetX, dt / n); if (c === 'out') this.events.push({ type: 'out', vy: b.vy }); if (c === 'in') this.events.push({ type: 'in', vy }); }
  }
  private launch(): void { this.tricks = 0; this.flutters = 0; }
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
      const o = where(i, this.time, b.s, this.o), y = o.y, ds = i.s - b.s, dx = o.x - b.x, dy = y - b.y;
      if (i.kind === 'pearl') {
        const reach = Math.max(this.rush > 0 || b.ride > 0 ? 7 : 2.4, this.on.magnet > 0 ? 15 : 0, 2.4 + 2.1 * this.has('moon') + 0.36 * this.rank('reach') + (this.perks.mate === 'seahorse' ? 2.2 : 0));
        const d = Math.hypot(dx, dy, ds);
        if (d < reach) { const k = Math.min(1, dt * (this.on.magnet > 0 ? 20 : reach > 2.4 ? 14 : 9)); i.x -= dx * k; i.y -= dy * k; }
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
            this.score += 40 * this.mult; this.fill(0.11); this.dare(DARE.ring);
            this.events.push({ type: 'ring', x: i.x, y: i.y, s: i.s });
          }
        }
      } else if (i.kind === 'star') {
        if (i.shell && Math.abs(ds) < 2.6 && Math.hypot(dx, dy) < i.r + 0.9) { if (this.mighty) { i.shell = false; this.events.push({ type: 'smash', x: i.x, y: i.y, s: i.s, item: i }); } else if (from < i.s && b.s >= i.s) { i.done = true; this.events.push({ type: 'clink', x: i.x, y: i.y, s: i.s }); } else continue; }
        if (i.shell) continue;
        if (Math.hypot(dx, dy, ds) < (this.level ? 2.4 : 5)) { const k = Math.min(1, dt * 5); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.8 && Math.hypot(dx, dy) < i.r && this.level) { i.done = true; this.prizes.push(this.stage!.prizes.indexOf(i.id)); this.events.push({ type: 'prize', x: i.x, y: i.y, s: i.s, got: this.prizes.length }); }
        else if (Math.abs(ds) < 1.8 && Math.hypot(dx, dy) < i.r) { i.done = true; this.stars++; this.score += 200 * this.mult; this.fill(0.06); this.events.push({ type: 'star', x: i.x, y: i.y, s: i.s, got: this.stars }); }
      } else if (i.kind === 'orb') {
        if (Math.hypot(dx, dy, ds) < 3.4) { const k = Math.min(1, dt * 6); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.8 && Math.hypot(dx, dy) < i.r) {
          i.done = true; this.spark(i);
        }
      } else if (i.kind === 'charge') {
        if (Math.hypot(dx, dy, ds) < 4) { const k = Math.min(1, dt * 6); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.8 && Math.hypot(dx, dy) < i.r) { i.done = true; this.dare(1); this.events.push({ type: 'charge', x: i.x, y: i.y, s: i.s, n: Math.floor(this.surge) }); }
      } else if (i.kind === 'whirl') {
        if (from < i.s && b.s >= i.s) {
          i.done = true;
          if (Math.hypot(dx, dy) < i.r) { this.rode = this.time - this.rodeAt < 0.8 ? this.rode + 1 : 1; this.rodeAt = this.time; b.boost = Math.min(15, b.boost + 2.2); this.score += 15 * this.rode * this.mult; this.fill(0.011); this.events.push({ type: 'whirl', x: i.x, y: i.y, s: i.s, n: this.rode }); }
        }
      } else if (i.kind === 'flow') {
        if (from < i.s && b.s >= i.s) {
          i.done = true; if (!i.nth) this.inFlow = 0;
          if (Math.hypot(dx, dy) < i.r) {
            this.inFlow++; this.flowT = 0.5; b.boost = Math.max(b.boost, Math.min(5, b.boost + 0.6)); this.score += 6 * this.mult; this.fill(0.004); if (this.inFlow % 3 === 0) this.stats.pearls++;
            this.events.push({ type: 'flow', x: i.x, y: i.y, s: i.s, n: this.inFlow, of: i.of! });
          }
          if (i.nth === i.of! - 1 && this.inFlow > (i.of! - 3) * 0.6) { // rode it to the end
            const k = Math.min(1, this.inFlow / (i.of! - 3)), clean = k > 0.9; if (clean) { this.stats.streams++; this.earn(8); } this.score += (clean ? 600 : 200) * this.mult; this.fill(clean ? 0.14 : 0.05); this.dare(clean ? DARE.ride : DARE.near);
            this.events.push({ type: 'ride', k, clean, x: b.x, y: b.y, s: b.s });
          }
        }
      } else if (i.kind === 'geyser') {
        if (Math.abs(ds) < 1.7 && Math.abs(dx) < i.r && b.y > -2.2 && b.y < 2.5) {
          i.done = true; b.y = Math.max(0.2, b.y); b.vy = GEYSER_V; b.air = true; b.airTime = 0; b.peak = 0; this.launch();
          this.score += 80 * this.mult; this.fill(0.06); this.events.push({ type: 'geyser', x: i.x, y: 0, s: i.s });
        }
      } else if (i.kind === 'bell') {
        if (b.air && b.vy < 0 && b.y < 1.5 && Math.hypot(dx, ds) < i.r) {
          i.done = true; b.y = Math.max(0.6, b.y); b.vy = BELL_V; b.airTime = 0; b.peak = 0; this.flutters = 0; this.hops++;
          this.score += 60 * this.hops * this.mult; this.fill(0.05); this.events.push({ type: 'bell', x: i.x, y: i.y, s: i.s, n: this.hops });
        }
      } else if (i.kind === 'plate') {
        if (Math.abs(b.y) < 0.9 && Math.abs(dx) < i.r && Math.abs(ds) < i.r) { i.done = true; b.boost = Math.min(15, b.boost + 3); this.score += 60 * this.mult; this.fill(0.045); this.events.push({ type: 'plate', x: i.x, y: 0, s: i.s }); }
      } else if (i.kind === 'gift') {
        if (Math.hypot(dx, dy, ds) < 4.5) { const k = Math.min(1, dt * 5); i.x -= dx * k; i.y -= dy * k; }
        if (Math.abs(ds) < 1.7 && Math.hypot(dx, dy) < i.r) { const t = TOOLS[Math.floor(i.look * TOOLS.length)]!.id; i.done = true; this.score += 60 * this.mult; this.fill(0.04); this.take(t); this.events.push({ type: 'gift', tool: t, x: i.x, y: i.y, s: i.s }); }
      } else if (i.kind === 'barrel' || i.kind === 'chest') {
        if (Math.abs(ds) < 1.8 && Math.hypot(dx, dy) < i.r) {
          const big = i.kind === 'chest', more = 1 + 0.2 * this.rank('luck'), n = Math.round((big ? 30 : 6 + 4 * i.look) * more), t = big || i.phase < 6.28 * (0.07 + 0.02 * this.rank('luck')) ? TOOLS[Math.floor(i.look * 3.999)]!.id : null;
          i.done = true; if (big) this.stats.chests++; else { this.stats.barrels++; b.boost = Math.min(15, b.boost + 1.5); }
          this.earn(n); this.score += (big ? 300 : 40) * this.mult; this.fill(big ? 0.15 : 0.03); if (t) this.take(t);
          this.events.push({ type: i.kind, x: i.x, y: i.y, s: i.s, n, tool: t });
        }
      } else if (i.kind === 'manta') {
        if (b.ride <= 0 && Math.abs(ds) < 2 && Math.abs(dx) < i.r && b.y > -2.6 && b.y < 4) { i.done = true; b.ride = RIDE; b.y = Math.max(0.6, b.y); b.vy = Math.max(4, b.vy); b.air = true; b.airTime = 0; b.peak = 0; this.launch(); this.stats.rides++; this.score += 150 * this.mult; this.fill(0.1); this.events.push({ type: 'manta', x: i.x, y: i.y, s: i.s }); }
      } else if (i.kind === 'gate') {
        if (b.s >= i.s) {
          i.done = true; const lane = Run.lane(b.x), id = this.offers(i)[lane]!; this.boons[id] = this.has(id) + 1; this.stats.boons++;
          if (id === 'shell') this.shells++;
          this.safe = Math.max(this.safe, 0.8); this.events.push({ type: 'boon', boon: id, level: this.has(id), lane, s: i.s });
        }
      } else if (HAZARDS.has(i.kind)) {
        const gap = room(i, o, b.x, b.y, b.s) - RADIUS;
        if (gap < 0) {
          if (this.mighty) this.smash(i);
          else if (this.safe <= 0) { i.done = true; this.hit(i, y); if (this.over) return; }
        } else if (from < i.s && b.s >= i.s) {
          const side = room(i, o, b.x, b.y, o.s) - RADIUS;
          i.done = true;
          if (side < 1.15 && this.safe <= 0 && !this.mighty && i.kind !== 'ridge') {
            const n = 1 + 2 * this.has('nerve'); this.stats.near++; this.score += 30 * n * this.mult; this.fill(0.05 * (1 + this.has('nerve'))); this.dare(DARE.near);
            this.events.push({ type: 'near', x: i.x, y, s: i.s });
          }
        }
      }
    }
  }

  /** Seconds of safety after a knock. */
  get grace(): number { return 1.4 + 0.15 * this.rank('hide'); }
  private hit(i: Item, y: number): void {
    if (this.level && (this.on.bubble > 0 || this.shells > 0)) { if (this.on.bubble > 0) this.on.bubble = 0; else this.shells--; this.safe = this.grace; this.events.push({ type: 'shield', x: this.body.x, y: this.body.y, s: this.body.s }); return; }
    if (this.level) {
      const b = this.body; this.hearts--; this.streak = 0; this.chain = 0; b.boost = 0; b.pace = 0.45; this.safe = this.grace;
      this.events.push({ type: 'hit', x: i.x, y, s: i.s, lost: 0 }); if (this.hearts <= 0) this.lose('hearts'); return;
    }
    if (this.on.bubble > 0) { this.on.bubble = 0; this.safe = 1.4; this.events.push({ type: 'shield', x: this.body.x, y: this.body.y, s: this.body.s }); return; }
    if (this.shells > 0) { this.shells--; this.safe = 1.4; this.events.push({ type: 'shield', x: this.body.x, y: this.body.y, s: this.body.s }); return; }
    const lost = Math.ceil(this.pod / 2);
    const b = this.body;
    this.streak = 0; this.chain = 0; b.boost = 0; b.pace = 0.45; this.safe = this.grace + 0.3;
    this.flow *= 0.5;
    this.events.push({ type: 'hit', x: i.x, y, s: i.s, lost });
    if (this.pod === 0) { this.over = true; this.events.push({ type: 'over' }); return; }
    this.pod -= lost;
  }

  /** Second wind: once per run, with a small pod and clear water ahead. */
  revive(): void {
    this.over = false; this.revived = true; this.lost = null; if (this.level) { this.hearts = 2; this.gap = Math.max(this.gap, LEAD); } else this.pod = 2; this.safe = 2.6; this.body.pace = 0.7;
    for (const i of this.course.items) if (HAZARDS.has(i.kind) && i.s < this.body.s + 45) i.done = true;
  }
}
