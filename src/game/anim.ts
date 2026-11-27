/** Minimal promise-based tween runner, advanced by the render loop. */

export type Ease = (t: number) => number;

export const linear: Ease = (t) => t;
export const easeOutCubic: Ease = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic: Ease = (t) => t * t * t;
export const easeInOutCubic: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Overshoots past 1 then settles. */
export const easeOutBack: Ease = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

interface Tween {
  elapsed: number;
  duration: number;
  ease: Ease;
  update: (t: number) => void;
  done: () => void;
}

export class Tweens {
  private active: Tween[] = [];

  /** Run `update(easedT)` for `ms` milliseconds. Resolves after the final update(1). */
  run(ms: number, update: (t: number) => void, ease: Ease = easeOutCubic): Promise<void> {
    if (ms <= 0) {
      update(1);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.active.push({ elapsed: 0, duration: ms, ease, update, done: resolve });
    });
  }

  wait(ms: number): Promise<void> {
    return this.run(ms, () => {}, linear);
  }

  update(dtMs: number): void {
    if (this.active.length === 0) return;
    const current = this.active;
    this.active = [];
    const finished: Tween[] = [];
    for (const tw of current) {
      tw.elapsed += dtMs;
      const t = Math.min(1, tw.elapsed / tw.duration);
      tw.update(tw.ease(t));
      if (t >= 1) finished.push(tw);
      else this.active.push(tw);
    }
    // Resolve after the list is rebuilt so that continuations can add tweens safely.
    for (const tw of finished) tw.done();
  }

  get busy(): boolean {
    return this.active.length > 0;
  }
}
