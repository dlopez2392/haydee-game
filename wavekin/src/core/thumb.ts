import { DEEP, LANE, UP } from './physics';

/** What the thumb asks of the kin. Kept apart from the browser so that the feel of it can be tested. */
export interface Hands { targetX: number; body: { x: number; y: number; air: boolean }; reach(y: number): void; flick(): boolean; tap(): void }
interface Mark { x: number; y: number; t: number }
/** Drags never ask for more than this height, so pulling down again always answers quickly. */
const TOP = 0.9;
/** A swipe up: this share of the sweep, inside this many seconds. Slower than that is just rising. */
const SWIPE = 0.065, WITHIN = 0.2;
/** A tap: shorter than this many seconds, and less than this share of the screen. */
const TAP = 0.22, STILL = 0.035;

/**
 * Relative drag: the kin moves as the thumb moves, wherever the thumb happens to rest. Up and down is
 * depth, side to side is steering. Dragging past a limit moves the anchor along, so turning back always
 * answers at once. A quick swipe up jumps, or flutters in the air; a tap in the air rolls.
 */
export class Thumb {
  on = false;
  /** 1 is normal; more means less thumb travel. */
  gain = 1;
  private x = 0; private y = 0; private ay = 0; private marks: Mark[] = []; private from: Mark = { x: 0, y: 0, t: 0 }; private far = 0; private spent = false;

  /** `size` is the width in pixels that a full sweep is measured against. Times are in seconds. */
  down(x: number, y: number, t: number, h: Hands): void {
    this.on = true; this.x = x; this.y = y; this.far = 0; this.spent = false;
    this.from = { x, y, t }; this.marks = [{ x, y, t }];
    h.targetX = h.body.x; // take hold of the kin where it is, never where it was heading
    this.ay = h.body.air ? TOP : Math.max(DEEP, Math.min(-0.4, h.body.y)); h.reach(this.ay);
  }
  move(x: number, y: number, t: number, size: number, h: Hands): void {
    if (!this.on) return;
    const k = (22 * this.gain) / size, dx = x - this.x, dy = y - this.y; this.x = x; this.y = y;
    h.targetX = Math.max(-LANE, Math.min(LANE, h.targetX + dx * k));
    this.ay = Math.max(DEEP, Math.min(TOP, this.ay - dy * k * 1.15)); h.reach(this.ay);
    this.far = Math.max(this.far, Math.hypot(x - this.from.x, y - this.from.y) / size);
    // one swipe is one jump: only a pause or a turn downwards arms the next
    const l = this.marks[this.marks.length - 1]!; if (dy > 0 || t - l.t > 0.09) { this.spent = false; this.marks.length = 0; if (dy <= 0) this.marks.push({ x: x - dx, y: y - dy, t: t - 0.016 }); }
    this.marks.push({ x, y, t }); while (this.marks.length > 1 && t - this.marks[0]!.t > WITHIN) this.marks.shift();
    const a = this.marks[0]!, up = (a.y - y) / size, side = Math.abs(x - a.x) / size;
    if (!this.spent && up > SWIPE && up > side * 1.2 && h.flick()) { this.spent = true; this.ay = TOP; h.reach(TOP); }
  }
  up(t: number, h: Hands): void {
    if (!this.on) return; this.on = false;
    if (t - this.from.t < TAP && this.far < STILL) h.tap();
    h.reach(UP); // let go and the kin floats up, leaping if it was deep
  }
  /** Leaving the water starts a new gesture, so the swipe that caused the leap cannot also spend the flutter. */
  breach(): void { this.spent = true; }
  drop(): void { this.on = false; }
}
