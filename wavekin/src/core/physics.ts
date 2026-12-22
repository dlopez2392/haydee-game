/**
 * The swimmer. One button: hold to dive, let go and buoyancy throws you out of the water.
 * The deeper you let go, the higher you fly. x is sideways, y is up (0 is the waterline) and s is
 * distance travelled.
 */
export const LANE = 6.4;
export const FLOOR = -9.5;
export const RADIUS = 0.5;

export interface Body {
  x: number; y: number; vx: number; vy: number; s: number;
  /** Extra forward speed from perfect dives and rings; bleeds away. */
  boost: number;
  /** 1 normally, dips after a hit and recovers. */
  pace: number;
  air: boolean; airTime: number; peak: number;
}

export function newBody(s = 0): Body {
  return { x: 0, y: -0.4, vx: 0, vy: 0, s, boost: 0, pace: 1, air: false, airTime: 0, peak: 0 };
}

export function cruise(s: number): number {
  return 20 + 14 * (1 - Math.exp(-s / 2600)) + Math.min(9, Math.max(0, s - 1800) * 0.0022);
}

export type Crossing = 'none' | 'out' | 'in';

export function stepBody(b: Body, hold: boolean, targetX: number, dt: number, rush = false): Crossing {
  // sideways: a quick critically damped chase, slightly looser in the air
  const k = b.air ? 9 : 12;
  const tx = Math.max(-LANE, Math.min(LANE, targetX));
  b.vx += ((tx - b.x) * k * k - 2 * k * b.vx) * dt;
  b.vx = Math.max(-26, Math.min(26, b.vx));
  b.x += b.vx * dt;

  if (b.air) {
    b.vy -= (hold ? 54 : 23) * dt;
    b.airTime += dt;
    b.peak = Math.max(b.peak, b.y);
  } else {
    const depth = -b.y;
    let a = hold ? -44 : 33 * Math.min(1, depth / 0.9);
    // the sea floor cushions instead of punishing
    if (b.y < FLOOR + 1.5) a += (FLOOR + 1.5 - b.y) * 46;
    b.vy += a * dt;
    b.vy *= Math.exp(-(hold ? 1.5 : 0.85) * dt);
    // settle into a skim along the surface instead of bobbing for ever
    if (!hold && depth < 1.0 && Math.abs(b.vy) < 3.4) b.vy *= Math.exp(-7 * dt);
  }
  b.y += b.vy * dt;
  if (b.y < FLOOR) { b.y = FLOOR; b.vy = Math.max(0, b.vy); }

  b.boost *= Math.exp(-0.75 * dt);
  b.pace += (1 - b.pace) * (1 - Math.exp(-1.5 * dt));
  b.s += (cruise(b.s) + b.boost + (rush ? 9 : 0)) * b.pace * dt;

  if (!b.air && b.y > 0.15) {
    if (b.vy < 3.4) { b.y = 0.15; b.vy = 0; return 'none'; }
    b.air = true; b.airTime = 0; b.peak = 0;
    return 'out';
  }
  if (b.air && b.y <= 0) { b.air = false; return 'in'; }
  return 'none';
}
