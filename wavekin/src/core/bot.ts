import { GATE_X, HAZARDS, room, where, type Item, type Spot } from './course';
import { DEEP, LANE, RADIUS, stepBody, UP } from './physics';
import type { Run } from './run';

/** How a bot plays. `delay` is reaction time, `slip` the chance per decision of doing something careless. */
export interface Skill { /** How often it thinks of the surge in time. */ nerve: number; delay: number; slip: number; greed: number; look: number; flair: number }
export const SKILLS = {
  novice: { nerve: 0.02, delay: 0.34, slip: 0.2, greed: 0.7, look: 0.9, flair: 0.002 },
  casual: { nerve: 0.1, delay: 0.24, slip: 0.1, greed: 1, look: 1.15, flair: 0.01 },
  expert: { nerve: 0.6, delay: 0.08, slip: 0, greed: 1, look: 1.6, flair: 0.03 },
} satisfies Record<string, Skill>;

type Move = { wait: number; dive: number; hold: number; x: number };
/** Strokes to choose from: wait, pull down for a while and let go; or hold a depth. */
const STROKES: Omit<Move, 'x'>[] = [{ wait: 0, dive: 0, hold: UP }, ...[0, 0.25].flatMap((wait) => [0.12, 0.3, 0.55, 0.8].map((dive) => ({ wait, dive, hold: DEEP }))), ...[-0.6, -2.4, -3.8, -5.4, -7, -8.6].map((hold) => ({ wait: 0, dive: 9, hold }))];

/** Plays by imagining a few simple futures and taking the best one, a little late, like a person. */
export class Bot {
  private queue: { at: number; y: number; x: number }[] = [];
  private nextThink = 0;
  private pick: number | null = null; private trapped = false;
  private o: Spot = { s: 0, x: 0, y: 0 };
  constructor(private run: Run, private skill: Skill, private rnd: () => number) {}

  update(): void {
    const r = this.run;
    const gate = r.gate;
    if (gate && gate.s - r.body.s < 60) this.pick ??= Math.floor(this.rnd() * 3); else this.pick = null;
    if (r.body.air && r.body.vy < 4 && this.rnd() < this.skill.flair) r.trick(this.rnd() < 0.35 ? 'up' : this.rnd() < 0.5 ? 'left' : 'right');
    if (r.bag.length && this.rnd() < 0.008) r.tap();
    if (r.surge >= 1 && !r.bag.length && !r.body.air && r.surging <= 0 && r.level) { // a surge for the crystal, or when nothing else will do
      const b = r.body, gem = r.course.items.find((i) => i.shell && !i.done && i.s > b.s + 3 && i.s < b.s + 15 && Math.hypot(i.x - b.x, i.y - b.y) < 2.6);
      if (gem || (this.trapped && this.rnd() < this.skill.nerve)) { r.tap(); this.trapped = false; }
    }
    if (r.body.ride > 0) { // on a manta: follow the pearls
      const p = r.course.items.find((i) => !i.done && (i.kind === 'pearl' || i.kind === 'ring') && i.y > 0.5 && i.s > r.body.s + 5);
      if (p) { r.targetX = p.x; r.reach(-5 + ((p.y - 1.7) / 5.7) * 5.9); } this.queue.length = 0; return;
    }
    if (r.time >= this.nextThink) {
      this.nextThink = r.time + 0.1;
      const p = this.rnd() < this.skill.slip ? { wait: this.rnd() * 0.5, dive: this.rnd(), hold: DEEP, x: (this.rnd() * 2 - 1) * LANE } : this.think();
      this.queue.push({ at: r.time + this.skill.delay, y: p.wait <= 0.05 && p.dive > 0.05 ? p.hold : UP, x: p.x });
    }
    while (this.queue.length && this.queue[0]!.at <= r.time) {
      const q = this.queue.shift()!;
      r.targetX = this.pick === null ? q.x : (this.pick - 1) * GATE_X;
      r.reach(q.y);
    }
  }

  private worth(i: Item): number {
    const want = this.run.level?.goal.kind;
    switch (i.kind) { case 'pearl': return 1; case 'gate': return 0; case 'star': case 'chest': return this.run.level ? 9 : 12; case 'manta': return 14; case 'barrel': return 4; case 'charge': return this.run.surge < 2 ? 8 : 2; case 'whale': return 0; case 'orb': return 12; case 'kin': return want === 'rescue' ? 12 : 6; case 'ring': return want === 'hoops' ? 12 : 6; case 'whirl': return want === 'escape' ? 7 : 4; case 'flow': return 2.5; default: return 6; }
  }
  private think(): Move {
    const r = this.run, dt = 1 / 30, o = this.o;
    const near = r.course.items.filter((i) => !i.done && i.s > r.body.s - 1 && i.s < r.body.s + 75);
    let best: Move = { ...STROKES[0]!, x: r.targetX }, top = -Infinity;
    for (const m of STROKES) for (let k = -1; k < 6; k++) {
      const x = k < 0 ? r.targetX : -LANE + (k * LANE) / 2.5;
      const b = { ...r.body };
      let v = -Math.abs(x - b.x) * 0.02, t = 0, from = b.s;
      const got = new Set<number>();
      while (t < this.skill.look) {
        from = b.s; b.roof = r.course.roofAt(b.s);
        stepBody(b, t >= m.wait && t < m.wait + m.dive ? m.hold : UP, x, dt, r.rush > 0);
        t += dt;
        for (const i of near) {
          if (i.s > b.s + 3) break;
          if (i.s < from - 2 || got.has(i.id)) continue;
          where(i, r.time + t, b.s, o);
          if (HAZARDS.has(i.kind)) {
            if (room(i, o, b.x, b.y, b.s) - RADIUS < 0.35) { got.add(i.id); if (!r.mighty) v -= 60 * (1.4 - t / this.skill.look); }
          } else if (Math.hypot(o.x - b.x, o.y - b.y) < i.r && Math.abs(i.s - b.s) < 1.5) { got.add(i.id); v += this.worth(i) * this.skill.greed; }
        }
      }
      if (v > top) { top = v; best = { ...m, x }; }
    }
    this.trapped = top < -24; return best;
  }
}
