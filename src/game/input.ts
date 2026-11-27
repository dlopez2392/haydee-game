/**
 * Pointer input. Two verbs:
 *   drag the background -> orbit (free)
 *   drag a blob         -> twist its slice (a move, committed on release past a threshold)
 */

import { twistId } from '../core/lattice';
import { type CubeView, type DragBasis, type Hit } from './view';

export interface InputHost {
  /** False while a move is resolving, after a win, and so on. */
  canTwist(): boolean;
  /** Any touch: used to reset idle timers and dismiss hints. */
  onActivity(): void;
  /** The dragged slice passed another ratchet step (every 15 degrees). */
  onTwistTick(): void;
  /** The twist the current drag would make if released now, or null. */
  onTwistPreview(twist: number | null): void;
  onTwistCommit(twist: number): void;
  onTwistCancel(): void;
}

const DRAG_START_PX = 12;
const MAX_ANGLE = (Math.PI / 2) * 1.04;
/** Release past this angle commits the twist. */
const COMMIT_ANGLE = 0.55;
/** ...or a flick: a smaller angle released while still moving fast. */
const FLICK_ANGLE = 0.16;
const FLICK_SPEED = 2.4; // radians per second

type Mode =
  | { kind: 'idle' }
  | { kind: 'orbit'; lastX: number; lastY: number }
  | { kind: 'pending'; hit: Hit; startX: number; startY: number }
  | { kind: 'twist'; basis: DragBasis; startX: number; startY: number; lastAngle: number; lastTime: number; speed: number; preview: number | null; notch: number };

export class Input {
  private mode: Mode = { kind: 'idle' };
  private pointerId: number | null = null;

  constructor(
    private view: CubeView,
    private host: InputHost,
  ) {
    const el = view.canvas;
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => {
      // Eyes follow the pointer, including a mouse hovering without a button down.
      if (this.pointerId === null || e.pointerId === this.pointerId) this.view.setPointer(e.clientX, e.clientY);
      this.move(e);
    });
    el.addEventListener('pointerleave', () => {
      if (this.pointerId === null) this.view.setPointer(null);
    });
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** True while a finger is down. */
  get active(): boolean {
    return this.mode.kind !== 'idle';
  }

  private down(e: PointerEvent): void {
    if (this.pointerId !== null) return; // one thumb only
    this.pointerId = e.pointerId;
    this.view.canvas.setPointerCapture(e.pointerId);
    this.view.setPointer(e.clientX, e.clientY);
    this.host.onActivity();
    const hit = this.host.canTwist() ? this.view.pick(e.clientX, e.clientY) : null;
    this.mode = hit
      ? { kind: 'pending', hit, startX: e.clientX, startY: e.clientY }
      : { kind: 'orbit', lastX: e.clientX, lastY: e.clientY };
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    const mode = this.mode;
    if (mode.kind === 'orbit') {
      this.view.orbitBy(e.clientX - mode.lastX, e.clientY - mode.lastY);
      mode.lastX = e.clientX;
      mode.lastY = e.clientY;
      return;
    }
    if (mode.kind === 'pending') {
      const dx = e.clientX - mode.startX;
      const dy = e.clientY - mode.startY;
      if (Math.hypot(dx, dy) < DRAG_START_PX) return;
      const basis = this.view.resolveDrag(mode.hit, dx, dy);
      if (!basis) return;
      this.mode = {
        kind: 'twist',
        basis,
        startX: mode.startX,
        startY: mode.startY,
        lastAngle: 0,
        lastTime: e.timeStamp,
        speed: 0,
        preview: null,
        notch: 0,
      };
    }
    if (this.mode.kind === 'twist') this.updateTwist(this.mode, e);
  }

  private updateTwist(mode: Extract<Mode, { kind: 'twist' }>, e: PointerEvent): void {
    const { basis } = mode;
    const along = (e.clientX - mode.startX) * basis.dirX + (e.clientY - mode.startY) * basis.dirY;
    const angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, along / basis.pxPerRad));
    const dt = (e.timeStamp - mode.lastTime) / 1000;
    if (dt > 0.001) {
      const instant = (angle - mode.lastAngle) / dt;
      mode.speed = mode.speed * 0.5 + instant * 0.5;
      mode.lastAngle = angle;
      mode.lastTime = e.timeStamp;
    }
    this.view.setSlice({ axis: basis.axis, layer: basis.layer, angle });
    const notch = Math.trunc(angle / (Math.PI / 12));
    if (notch !== mode.notch) {
      mode.notch = notch;
      this.host.onTwistTick();
    }
    const preview = Math.abs(angle) > 0.06 ? twistId(basis.axis, basis.layer, angle > 0 ? 1 : -1) : null;
    if (preview !== mode.preview) {
      mode.preview = preview;
      this.host.onTwistPreview(preview);
    }
  }

  private up(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    if (e.pointerType !== 'mouse') this.view.setPointer(null); // a lifted finger is no longer anywhere
    const mode = this.mode;
    this.mode = { kind: 'idle' };
    if (mode.kind !== 'twist') return;
    const angle = this.view.sliceAngle;
    const stale = e.timeStamp - mode.lastTime > 120; // finger stopped before lifting: not a flick
    const flick = !stale && Math.abs(angle) > FLICK_ANGLE && Math.abs(mode.speed) > FLICK_SPEED && mode.speed * angle > 0;
    if (Math.abs(angle) > COMMIT_ANGLE || flick) {
      this.host.onTwistCommit(twistId(mode.basis.axis, mode.basis.layer, angle > 0 ? 1 : -1));
    } else {
      this.host.onTwistCancel();
    }
  }
}
