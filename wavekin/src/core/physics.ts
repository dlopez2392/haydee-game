/**
 * The swimmer. It is given a height to reach for. Under water it goes there and stays; reaching above
 * the waterline lets buoyancy throw it out, and the deeper it starts the higher it flies. x is sideways, y is up (0 is the waterline) and s is
 * distance travelled.
 */
export const LANE = 6.4;
export const FLOOR = -9.5;
export const RADIUS = 0.5;
/** How long a manta carries you, how low and high it glides, and how fast it throws you off. */
export const RIDE = 4.6, RIDE_LOW = 1.7, RIDE_HIGH = 7.4, RIDE_V = 11;
/** Take-off speed of a jump from the surface. */
export const JUMP_V = 13.5;
/** The lowest and highest the swimmer can reach for. Anything above SKIM means leap. */
export const DEEP = -8.8, UP = 1.6, SKIM = 0.5;

export interface Body {
  x: number; y: number; vx: number; vy: number; s: number;
  /** Extra forward speed from perfect dives and rings; bleeds away. */
  boost: number;
  /** 1 normally, dips after a hit and recovers. */
  pace: number;
  /** Seconds left gliding on a manta's back. */
  ride: number;
  air: boolean; airTime: number; peak: number;
  /** A level's own cruising speed; 0 follows the distance instead. */
  base: number;
  /** The highest it can go, where there is rock overhead, and how far the wind is pushing it aside. */
  roof: number; push: number;
}

export const OPEN = 99;
export function newBody(s = 0, base = 0): Body {
  return { x: 0, y: -0.4, vx: 0, vy: 0, s, boost: 0, pace: 1, ride: 0, air: false, airTime: 0, peak: 0, base, roof: OPEN, push: 0 };
}

export function cruise(s: number): number {
  return 20 + 14 * (1 - Math.exp(-s / 2600)) + Math.min(9, Math.max(0, s - 1800) * 0.0022);
}

export const pace = (b: Body): number => b.base || cruise(b.s);

export type Crossing = 'none' | 'out' | 'in';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * `dive` is either the height to reach for, or simply true (swim down hard) or false (float up), which is how
 * the course's invisible swimmer steers. `reflex` above 1 keeps steering quick while time runs slow.
 */
export function stepBody(b: Body, dive: boolean | number, targetX: number, dt: number, rush = false, reflex = 1): Crossing {
  // sideways: a quick critically damped chase, slightly looser in the air
  const k = (b.air ? 14 : 17) * reflex, tx = clamp(targetX + b.push, -LANE, LANE), top = 34 * reflex;
  b.vx = clamp(b.vx + ((tx - b.x) * k * k - 2 * k * b.vx) * dt, -top, top);
  b.x = clamp(b.x + b.vx * dt, -LANE, LANE);

  if (b.ride > 0) {
    // on a manta the same drag sets how high it glides
    const to = dive === true ? RIDE_LOW : dive === false ? 5 : clamp(RIDE_LOW + ((dive + 5) / 5.9) * (RIDE_HIGH - RIDE_LOW), RIDE_LOW, RIDE_HIGH);
    b.vy += clamp((clamp((to - b.y) * 6, -15, 15) - b.vy) * 14, -80, 80) * dt;
    b.air = true; b.airTime += dt; b.peak = Math.max(b.peak, b.y);
    if ((b.ride -= dt) <= 0) { b.ride = 0; b.vy = RIDE_V; b.airTime = 0; }
  } else if (b.air) {
    // pulling down in the air drops you faster, in proportion to the pull
    b.vy -= (dive === true ? 54 : dive === false ? 23 : 23 + 31 * clamp((-0.4 - dive) / 3, 0, 1)) * dt;
    b.airTime += dt;
    b.peak = Math.max(b.peak, b.y);
  } else if (typeof dive === 'number' && dive <= SKIM) {
    // under water, go to the height asked for and hold it
    const want = clamp((Math.min(dive, -0.2) - b.y) * 7, -23, 17);
    b.vy += clamp((want - b.vy) * 16, -66, 56) * dt;
  } else {
    const depth = -b.y, hold = dive === true;
    let a = hold ? -44 : 33 * Math.min(1, depth / 0.9);
    if (typeof dive === 'number') a += Math.max(0, -b.vy) * 5; // turn round smartly when a thumb asks
    // the sea floor cushions instead of punishing
    if (b.y < FLOOR + 1.5) a += (FLOOR + 1.5 - b.y) * 46;
    b.vy += a * dt;
    b.vy *= Math.exp(-(hold ? 1.5 : 0.85) * dt);
    // settle into a skim along the surface instead of bobbing for ever
    if (!hold && depth < 1.0 && Math.abs(b.vy) < 3.4) b.vy *= Math.exp(-7 * dt);
  }
  b.y += b.vy * dt;
  if (b.y < FLOOR) { b.y = FLOOR; b.vy = Math.max(0, b.vy); }

  if (b.y > b.roof) { b.y += Math.max(b.roof - b.y, -26 * dt); b.vy = Math.min(b.vy, 0); }

  b.boost *= Math.exp(-0.75 * dt);
  b.pace += (1 - b.pace) * (1 - Math.exp(-1.5 * dt));
  b.s += (pace(b) + b.boost + (rush ? 9 : 0) + (b.ride > 0 ? 6 : 0)) * b.pace * dt;

  if (!b.air && b.y > 0.15) {
    if (b.vy < 3.4) { b.y = 0.15; b.vy = 0; return 'none'; }
    b.air = true; b.airTime = 0; b.peak = 0;
    return 'out';
  }
  if (b.air && b.y <= 0) { b.air = false; return 'in'; }
  return 'none';
}
