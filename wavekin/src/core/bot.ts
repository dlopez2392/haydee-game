import { GATE_X, HAZARDS, itemY } from './course';
import { DEEP, LANE, RADIUS, stepBody, UP } from './physics';
import type { Run } from './run';

/** How a bot plays. `delay` is reaction time, `slip` the chance per decision of doing something careless. */
export interface Skill { delay: number; slip: number; greed: number; look: number; flair: number }
export const SKILLS = {
  novice: { delay: 0.34, slip: 0.2, greed: 0.7, look: 0.9, flair: 0.002 },
  casual: { delay: 0.24, slip: 0.1, greed: 1, look: 1.15, flair: 0.01 },
  expert: { delay: 0.08, slip: 0, greed: 1, look: 1.6, flair: 0.03 },
} satisfies Record<string, Skill>;

/** Plays by imagining a few simple futures and taking the best one, a little late, like a person. */
export class Bot {
  private queue: { at: number; hold: boolean; x: number }[] = [];
  private nextThink = 0;
  private pick: number | null = null;
  constructor(private run: Run, private skill: Skill, private rnd: () => number) {}

  update(): void {
    const r = this.run;
    const gate = r.gate;
    if (gate && gate.s - r.body.s < 60) this.pick ??= Math.floor(this.rnd() * 3); else this.pick = null;
    if (r.body.air && r.body.vy < 4 && this.rnd() < this.skill.flair) r.trick(this.rnd() < 0.35 ? 'up' : this.rnd() < 0.5 ? 'left' : 'right');
    if (r.bag.length && this.rnd() < 0.008) r.tap();
    if (r.body.ride > 0) { // on a manta: follow the pearls
      const p = r.course.items.find((i) => !i.done && (i.kind === 'pearl' || i.kind === 'ring') && i.y > 0.5 && i.s > r.body.s + 5);
      if (p) { r.targetX = p.x; r.reach(-5 + ((p.y - 1.7) / 5.7) * 5.9); } this.queue.length = 0; return;
    }
    if (r.time >= this.nextThink) {
      this.nextThink = r.time + 0.1;
      const p = this.rnd() < this.skill.slip ? { wait: this.rnd() * 0.5, dive: this.rnd(), x: (this.rnd() * 2 - 1) * LANE } : this.think();
      this.queue.push({ at: r.time + this.skill.delay, hold: p.wait <= 0.05 && p.dive > 0.05, x: p.x });
    }
    while (this.queue.length && this.queue[0]!.at <= r.time) {
      const q = this.queue.shift()!;
      r.targetX = this.pick === null ? q.x : (this.pick - 1) * GATE_X;
      if (q.hold) r.press(); else r.release();
    }
  }

  private think(): { wait: number; dive: number; x: number } {
    const r = this.run, dt = 1 / 30;
    const near = r.course.items.filter((i) => !i.done && i.s > r.body.s - 1 && i.s < r.body.s + 75);
    let best = { wait: 0, dive: 0, x: r.targetX }, top = -Infinity;
    for (const wait of [0, 0.25]) for (const dive of [0, 0.12, 0.3, 0.55, 0.8]) {
      if (dive === 0 && wait) continue;
      for (let k = -1; k < 6; k++) {
        const x = k < 0 ? r.targetX : -LANE + (k * LANE) / 2.5;
        const b = { ...r.body };
        let v = -Math.abs(x - b.x) * 0.02, t = 0, from = b.s;
        const got = new Set<number>();
        while (t < this.skill.look) {
          from = b.s;
          stepBody(b, t >= wait && t < wait + dive ? DEEP : UP, x, dt, r.rush > 0);
          t += dt;
          for (const i of near) {
            if (i.s > b.s + 3) break;
            if (i.s < from - 2 || got.has(i.id)) continue;
            const dx = Math.abs(i.x - b.x), dy = Math.abs(itemY(i, r.time + t) - b.y);
            if (HAZARDS.has(i.kind)) {
              const g = Math.hypot(i.kind === 'bar' ? Math.max(0, dx - i.half) : dx, i.kind === 'pillar' ? 0 : dy, i.s - b.s) - i.r - RADIUS;
              if (g < 0.35) { got.add(i.id); if (r.rush <= 0) v -= 60 * (1.4 - t / this.skill.look); }
            } else if (Math.hypot(dx, dy) < i.r && Math.abs(i.s - b.s) < 1.5) { got.add(i.id); v += (i.kind === 'pearl' ? 1 : i.kind === 'gate' ? 0 : i.kind === 'star' || i.kind === 'chest' ? 12 : i.kind === 'manta' ? 14 : i.kind === 'barrel' ? 4 : 6) * this.skill.greed; }
          }
        }
        if (v > top) { top = v; best = { wait, dive, x }; }
      }
    }
    return best;
  }
}
