/**
 * Greybox 3D view of the cube: plain spheres, a Core, and a plate marking "down".
 * Owns all Three.js state. Game rules live in src/core; this file only draws and picks.
 */

import * as THREE from 'three/webgpu';
import {
  type Axis,
  CELLS,
  CORE,
  DOWNS,
  DOWN_NEG_Y,
  TWIST_CELLS,
  TWIST_PERM,
  cellCoords,
  downVector,
  twistAxis,
  twistDir,
  twistId,
  twistLayer,
} from '../core/lattice';
import { type Board, type TraceEvent } from '../core/rules';
import { Tweens, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic } from './anim';

/** Index 0 is unused (empty). Hot magenta, electric cyan, acid lime, sun yellow, ultraviolet, tangerine. */
export const PALETTE = [0x000000, 0xff2d9a, 0x19e3ff, 0xb6ff1a, 0xffd60a, 0x7a3cff, 0xff7a1a];
const STRANDED_GREY = 0x4a4f5c;

const BLOB_RADIUS = 0.44;
const PITCH = THREE.MathUtils.degToRad(25);
const YAW = THREE.MathUtils.degToRad(-35);
/** Where the "down" face should point on screen when the view is squared up: down and slightly away. */
const DOWN_TARGET = new THREE.Vector3(0, -Math.cos(PITCH), -Math.sin(PITCH));
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

export interface Hit {
  cell: number;
  /** Axis and sign of the cell face that was touched. */
  axis: Axis;
  sign: 1 | -1;
  /** Touch point in cube-local coordinates. */
  point: THREE.Vector3;
}

/** How a drag that started on a blob maps to a slice rotation. */
export interface DragBasis {
  axis: Axis;
  layer: number;
  /** Unit screen direction (pixels, y down) along which the drag is measured. */
  dirX: number;
  dirY: number;
  /** Signed pixels of drag per radian of rotation about +axis. */
  pxPerRad: number;
}

interface BlobView {
  colour: number;
  cell: number;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  /** Rest position in cube-local space (tweened while falling). */
  pos: THREE.Vector3;
  scale: number;
  flash: number;
  phase: number;
}

export interface GhostState {
  /** Pre-move cell -> cascade step at which the blob there would pop. */
  popped: Map<number, number>;
  /** Pre-move cells of blobs the move would leave stranded. */
  stranded: Set<number>;
}

const cellPosition = (cell: number, out = new THREE.Vector3()): THREE.Vector3 => {
  const c = cellCoords(cell);
  return out.set(c[0] - 1, c[1] - 1, c[2] - 1);
};

export class CubeView {
  readonly canvas: HTMLCanvasElement;
  readonly tweens = new Tweens();
  /** The lattice face currently nearest the bottom of the screen. */
  down = DOWN_NEG_Y;
  backend = 'unknown';

  private renderer!: THREE.WebGPURenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  private cube = new THREE.Group();
  private blobs: (BlobView | null)[] = new Array(CELLS).fill(null);
  private dying: BlobView[] = [];
  private sphere = new THREE.SphereGeometry(BLOB_RADIUS, 32, 20);
  private core!: THREE.Mesh;
  private coreMaterial!: THREE.MeshStandardMaterial;
  private plate!: THREE.Mesh;
  private plateMaterial!: THREE.MeshBasicMaterial;
  private plateEdge!: THREE.LineSegments;
  private plateFlash = 0;
  private raycaster = new THREE.Raycaster();
  private time = 0;

  private slice: { axis: Axis; layer: number; angle: number } | null = null;
  private wiggle: { axis: Axis; layer: number; dir: number; start: number } | null = null;
  private ghost: GhostState | null = null;
  private dead = new Set<number>();
  private shimmer = new Set<number>();
  private coreBurst = 0;
  /** HUD insets in CSS pixels, used to centre the cube in the free area. */
  private insetTop = 0;
  private insetBottom = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  async init(): Promise<void> {
    // WebGPURenderer falls back to its WebGL 2 backend automatically when WebGPU is unavailable.
    this.renderer = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: true });
    await this.renderer.init();
    const backend = this.renderer.backend as unknown as { isWebGPUBackend?: boolean };
    this.backend = backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.scene.background = new THREE.Color(0x0a0c14);

    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1c2a, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 6, 8);
    this.scene.add(key);

    this.cube.quaternion
      .setFromAxisAngle(AXES[0], PITCH)
      .multiply(new THREE.Quaternion().setFromAxisAngle(AXES[1], YAW));
    this.scene.add(this.cube);

    this.coreMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff2c4,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      flatShading: true,
      transparent: true,
    });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), this.coreMaterial);
    this.cube.add(this.core);

    // The plate that marks "down". It sits just outside the down face and turns with the cube.
    this.plateMaterial = new THREE.MeshBasicMaterial({
      color: 0x9fd8ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const plateGeometry = new THREE.PlaneGeometry(3.3, 3.3);
    this.plate = new THREE.Mesh(plateGeometry, this.plateMaterial);
    this.plateEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(plateGeometry),
      new THREE.LineBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.9 }),
    );
    this.plate.add(this.plateEdge);
    this.cube.add(this.plate);
    this.placePlate();

    this.resize();
  }

  setInsets(top: number, bottom: number): void {
    this.insetTop = top;
    this.insetBottom = bottom;
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit a sphere that contains the cube and its plate into the area left free by the HUD.
    const radius = 2.7;
    const freeH = Math.max(120, h - this.insetTop - this.insetBottom);
    const halfV = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const halfVFree = Math.atan(Math.tan(halfV) * (freeH / h));
    const halfH = Math.atan(Math.tan(halfV) * this.camera.aspect);
    const distance = radius / Math.sin(Math.min(halfVFree, halfH));
    this.camera.position.set(0, 0, distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    // Shift the cube to the centre of the free area.
    const worldPerPx = (2 * distance * Math.tan(halfV)) / h;
    this.cube.position.set(0, ((this.insetBottom - this.insetTop) / 2) * worldPerPx, 0);
  }

  // ------------------------------------------------------------- board

  /** Rebuild all blobs from a board (used for level start, restart and rewind). */
  setBoard(board: Board): void {
    for (const blob of this.blobs) if (blob) this.disposeBlob(blob);
    for (const blob of this.dying) this.disposeBlob(blob);
    this.dying = [];
    this.blobs.fill(null);
    for (let cell = 0; cell < CELLS; cell++) {
      const colour = board[cell];
      if (cell === CORE || colour === 0) continue;
      const material = new THREE.MeshStandardMaterial({ color: PALETTE[colour], roughness: 0.28, metalness: 0.05 });
      const mesh = new THREE.Mesh(this.sphere, material);
      const blob: BlobView = {
        colour,
        cell,
        mesh,
        material,
        pos: cellPosition(cell),
        scale: 1,
        flash: 0,
        phase: (cell * 0.618) % 1,
      };
      this.cube.add(mesh);
      this.blobs[cell] = blob;
    }
    this.slice = null;
    this.wiggle = null;
    this.ghost = null;
    this.shimmer.clear();
    this.dead.clear();
    this.coreBurst = 0;
    this.core.visible = true;
  }

  /** The board as the view currently holds it, for consistency checks against the rules. */
  readBoard(): Uint8Array {
    const board = new Uint8Array(CELLS);
    for (let cell = 0; cell < CELLS; cell++) board[cell] = this.blobs[cell]?.colour ?? 0;
    return board;
  }

  private disposeBlob(blob: BlobView): void {
    this.cube.remove(blob.mesh);
    blob.material.dispose();
  }

  // ----------------------------------------------------------- picking

  private localRay(clientX: number, clientY: number): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    this.cube.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray.clone().applyMatrix4(this.cube.matrixWorld.clone().invert());
  }

  /** The nearest blob under a screen point, with the cell face that was touched. */
  pick(clientX: number, clientY: number): Hit | null {
    const ray = this.localRay(clientX, clientY);
    const o = [ray.origin.x, ray.origin.y, ray.origin.z];
    const d = [ray.direction.x, ray.direction.y, ray.direction.z];
    let best: Hit | null = null;
    let bestT = Infinity;
    for (let cell = 0; cell < CELLS; cell++) {
      if (!this.blobs[cell]) continue;
      const c = cellCoords(cell);
      let tNear = -Infinity;
      let tFar = Infinity;
      let axis: Axis = 0;
      let sign: 1 | -1 = 1;
      let miss = false;
      for (let a = 0; a < 3; a++) {
        const lo = c[a] - 1.5;
        const hi = c[a] - 0.5;
        if (Math.abs(d[a]) < 1e-9) {
          if (o[a] < lo || o[a] > hi) miss = true;
          continue;
        }
        const t1 = (lo - o[a]) / d[a];
        const t2 = (hi - o[a]) / d[a];
        const near = Math.min(t1, t2);
        if (near > tNear) {
          tNear = near;
          axis = a as Axis;
          sign = d[a] > 0 ? -1 : 1; // entering through the low face means its normal points to -axis
        }
        tFar = Math.min(tFar, Math.max(t1, t2));
      }
      if (miss || tNear > tFar || tNear < 0) continue;
      if (tNear < bestT) {
        bestT = tNear;
        best = { cell, axis, sign, point: ray.at(tNear, new THREE.Vector3()) };
      }
    }
    return best;
  }

  /** Project a cube-local point to client pixel coordinates. */
  toScreen(local: THREE.Vector3): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    this.cube.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const v = local.clone().applyMatrix4(this.cube.matrixWorld).project(this.camera);
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  /**
   * Decide which slice a drag turns. The touched face has two tangent axes; the drag follows
   * whichever lines up best on screen, and the slice turns about the remaining axis so that the
   * touched point moves with the finger.
   */
  resolveDrag(hit: Hit, dx: number, dy: number): DragBasis | null {
    const origin = this.toScreen(hit.point);
    let best: DragBasis | null = null;
    let bestScore = 0;
    for (let t = 0; t < 3; t++) {
      if (t === hit.axis) continue;
      const tip = this.toScreen(hit.point.clone().addScaledVector(AXES[t], 0.5));
      const sx = (tip.x - origin.x) * 2; // pixels per lattice unit along t
      const sy = (tip.y - origin.y) * 2;
      const len = Math.hypot(sx, sy);
      if (len < 6) continue; // this tangent points almost straight at the camera
      const score = Math.abs(dx * sx + dy * sy);
      if (score <= bestScore) continue;
      const axis = (3 - hit.axis - t) as Axis;
      // Velocity of the touched point along t per radian about +axis: (axis x p) . t
      let lever = new THREE.Vector3().crossVectors(AXES[axis], hit.point).dot(AXES[t]);
      if (Math.abs(lever) < 0.15) {
        // Too close to the axis to tell; fall back to the outward face direction.
        const cyclic = t === (hit.axis + 1) % 3;
        lever = hit.sign * (cyclic ? 1 : -1);
      }
      lever = Math.sign(lever) * Math.max(0.8, Math.abs(lever));
      bestScore = score;
      best = {
        axis,
        layer: cellCoords(hit.cell)[axis],
        dirX: sx / len,
        dirY: sy / len,
        pxPerRad: len * lever,
      };
    }
    return best;
  }

  // -------------------------------------------------------- orientation

  /** Trackball orbit by a screen-space drag. */
  orbitBy(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const axis = new THREE.Vector3(dy / len, dx / len, 0);
    this.cube.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, len * 0.0085));
    this.updateDown();
  }

  /** Recompute which face is down. Hysteresis stops it flickering near a 45 degree tilt. */
  updateDown(force = false): boolean {
    const v = new THREE.Vector3();
    const score = (down: number): number => {
      const d = downVector(down);
      return -v.set(d[0], d[1], d[2]).applyQuaternion(this.cube.quaternion).y;
    };
    let best = this.down;
    let bestScore = score(this.down) + (force ? 0 : 0.1);
    for (let d = 0; d < DOWNS; d++) {
      const s = score(d);
      if (s > bestScore) {
        best = d;
        bestScore = s;
      }
    }
    if (best === this.down) return false;
    this.down = best;
    this.placePlate();
    this.plateFlash = 1;
    return true;
  }

  private placePlate(): void {
    const d = downVector(this.down);
    const n = new THREE.Vector3(d[0], d[1], d[2]);
    this.plate.position.copy(n).multiplyScalar(1.78);
    this.plate.quaternion.setFromUnitVectors(AXES[2], n);
  }

  /** Smoothly turn the cube so that the given face is down. Resolves when done. */
  async orientDown(down: number, ms = 450): Promise<void> {
    const d = downVector(down);
    const current = new THREE.Vector3(d[0], d[1], d[2]).applyQuaternion(this.cube.quaternion);
    if (current.angleTo(DOWN_TARGET) < 0.2 && this.down === down) return;
    const from = this.cube.quaternion.clone();
    const to = new THREE.Quaternion().setFromUnitVectors(current, DOWN_TARGET).multiply(from);
    await this.tweens.run(
      ms,
      (t) => {
        this.cube.quaternion.slerpQuaternions(from, to, t);
        this.updateDown();
      },
      easeInOutCubic,
    );
    this.updateDown(true);
  }

  // ------------------------------------------------------------ twists

  /** Show a slice rotated by `angle` radians about its axis (a drag in progress). Null clears it. */
  setSlice(slice: { axis: Axis; layer: number; angle: number } | null): void {
    this.slice = slice;
  }

  get sliceAngle(): number {
    return this.slice?.angle ?? 0;
  }

  async animateSlice(to: number, ms: number, overshoot = false): Promise<void> {
    const slice = this.slice;
    if (!slice) return;
    const from = slice.angle;
    await this.tweens.run(ms, (t) => (slice.angle = from + (to - from) * t), overshoot ? easeOutBack : easeOutCubic);
  }

  /** The slice has visually reached 90 degrees: move the blobs to their new cells. */
  commitTwist(twist: number): void {
    const perm = TWIST_PERM[twist];
    const axis = AXES[twistAxis(twist)];
    const angle = (twistDir(twist) * Math.PI) / 2;
    const next: (BlobView | null)[] = new Array(CELLS).fill(null);
    for (let cell = 0; cell < CELLS; cell++) {
      const blob = this.blobs[cell];
      if (!blob) continue;
      const to = perm[cell];
      if (to !== cell) {
        // The rendered rotation and the rules' permutation must agree exactly.
        const rotated = blob.pos.clone().applyAxisAngle(axis, angle);
        if (rotated.distanceTo(cellPosition(to)) > 1e-3) {
          console.error(`twist ${twist}: rendered rotation disagrees with the rules for cell ${cell}`);
        }
      }
      blob.cell = to;
      cellPosition(to, blob.pos);
      next[to] = blob;
    }
    this.blobs = next;
    this.slice = null;
  }

  /** Play the settle and fuse events of a resolved move. */
  async playTrace(trace: TraceEvent[], onFuse: (step: number, blobs: number) => void): Promise<void> {
    for (const ev of trace) {
      if (ev.type === 'twist') continue;
      if (ev.type === 'settle') {
        const moving: { blob: BlobView; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
        for (const [from, to] of ev.falls) {
          const blob = this.blobs[from];
          if (!blob) {
            console.error(`settle: no blob at cell ${from}`);
            continue;
          }
          this.blobs[from] = null;
          this.blobs[to] = blob;
          blob.cell = to;
          moving.push({ blob, from: blob.pos.clone(), to: cellPosition(to) });
        }
        await this.tweens.run(
          150,
          (t) => {
            for (const m of moving) m.blob.pos.lerpVectors(m.from, m.to, t);
          },
          easeInCubic,
        );
      } else {
        const popping: BlobView[] = [];
        for (const group of ev.groups) {
          for (const cell of group) {
            const blob = this.blobs[cell];
            if (!blob) {
              console.error(`fuse: no blob at cell ${cell}`);
              continue;
            }
            this.blobs[cell] = null;
            popping.push(blob);
          }
        }
        this.dying.push(...popping);
        onFuse(ev.step, popping.length);
        await this.tweens.run(
          210,
          (t) => {
            for (const blob of popping) {
              blob.flash = 1 - t;
              blob.scale = t < 0.35 ? 1 + 0.25 * (t / 0.35) : 1.25 * (1 - (t - 0.35) / 0.65);
            }
          },
          easeOutCubic,
        );
        for (const blob of popping) this.disposeBlob(blob);
        this.dying = this.dying.filter((b) => !popping.includes(b));
        await this.tweens.wait(50);
      }
    }
  }

  // ----------------------------------------------------------- overlays

  setGhost(ghost: GhostState | null): void {
    this.ghost = ghost;
  }

  /** Grey out blobs of colours that can no longer fuse. */
  setDeadColours(colours: number[]): void {
    this.dead.clear();
    for (let cell = 0; cell < CELLS; cell++) {
      const blob = this.blobs[cell];
      if (blob && colours.includes(blob.colour)) this.dead.add(cell);
    }
  }

  /** Softly pulse a slice (idle hint). */
  setShimmer(twist: number | null): void {
    this.shimmer.clear();
    if (twist === null) return;
    for (const cell of TWIST_CELLS[twist]) if (this.blobs[cell]) this.shimmer.add(cell);
  }

  /** Rock a slice in the direction of a twist (solver hint). Null stops it. */
  setWiggle(twist: number | null): void {
    this.wiggle =
      twist === null
        ? null
        : { axis: twistAxis(twist), layer: twistLayer(twist), dir: twistDir(twist), start: this.time };
  }

  /** The Core cracks open: a simple greybox burst. */
  async celebrate(): Promise<void> {
    await this.tweens.run(700, (t) => (this.coreBurst = t), easeOutCubic);
  }

  // ------------------------------------------------------------- frame

  render(dtMs: number): void {
    this.time += dtMs / 1000;
    this.tweens.update(dtMs);
    const t = this.time;

    // A slice is shown rotated either by a drag or by the hint wiggle.
    let active = this.slice;
    if (!active && this.wiggle) {
      const phase = (t - this.wiggle.start) * 3.2;
      const rock = Math.max(0, Math.sin(phase)) ** 2;
      active = { axis: this.wiggle.axis, layer: this.wiggle.layer, angle: this.wiggle.dir * rock * 0.3 };
    }
    const activeCells = active ? TWIST_CELLS[twistId(active.axis, active.layer, 1)] : null;

    const colour = new THREE.Color();
    const grey = new THREE.Color(STRANDED_GREY);
    const update = (blob: BlobView, cell: number): void => {
      blob.mesh.position.copy(blob.pos);
      if (active && activeCells && cell >= 0 && activeCells.includes(cell)) {
        blob.mesh.position.applyAxisAngle(AXES[active.axis], active.angle);
      }
      let scale = blob.scale;
      let emissive = 0.1;
      colour.setHex(PALETTE[blob.colour]);
      const ghostStep = cell >= 0 ? this.ghost?.popped.get(cell) : undefined;
      if (ghostStep !== undefined) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 11 - ghostStep * 0.9);
        emissive = 0.3 + 0.35 * pulse; // bright, but not so bright that the hue washes out
        scale *= 1.05 + 0.07 * pulse;
      } else if (cell >= 0 && this.ghost?.stranded.has(cell)) {
        const blink = 0.5 + 0.5 * Math.sin(t * 9);
        colour.lerp(grey, 0.55 + 0.45 * blink);
        emissive = 0;
        scale *= 0.9;
      } else if (cell >= 0 && this.dead.has(cell)) {
        colour.lerp(grey, 0.85);
        emissive = 0;
      } else if (cell >= 0 && this.shimmer.has(cell)) {
        emissive = 0.25 + 0.25 * Math.sin(t * 4.5 + blob.phase * 6.28);
      }
      emissive = Math.max(emissive, blob.flash * 1.6);
      blob.material.color.copy(colour);
      blob.material.emissive.setHex(PALETTE[blob.colour]);
      blob.material.emissiveIntensity = emissive;
      blob.mesh.scale.setScalar(Math.max(0.0001, scale));
    };
    for (let cell = 0; cell < CELLS; cell++) {
      const blob = this.blobs[cell];
      if (blob) update(blob, cell);
    }
    for (const blob of this.dying) update(blob, -1);

    // Core: slow spin; bursts on a win.
    this.core.rotation.set(t * 0.4, t * 0.6, 0);
    const burst = this.coreBurst;
    this.core.scale.setScalar(1 + 0.06 * Math.sin(t * 2.4) + burst * 1.8);
    this.coreMaterial.emissiveIntensity = 0.9 + burst * 3;
    this.coreMaterial.opacity = 1 - burst * burst;
    this.core.visible = burst < 0.999;

    // Down plate: flashes when the down face changes.
    this.plateFlash = Math.max(0, this.plateFlash - dtMs / 450);
    this.plateMaterial.opacity = 0.16 + 0.3 * this.plateFlash + 0.03 * Math.sin(t * 2);

    this.renderer.render(this.scene, this.camera);
  }

  /** Current screen position of the blob in a cell, including any slice rotation in progress. */
  blobScreen(cell: number): { x: number; y: number } | null {
    const blob = this.blobs[cell];
    return blob ? this.toScreen(blob.mesh.position) : null;
  }

  /** Number of blobs currently shimmering as an idle hint. */
  get shimmerCount(): number {
    return this.shimmer.size;
  }
}
