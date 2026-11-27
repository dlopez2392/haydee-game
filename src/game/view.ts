/**
 * 3D view of the cube. Owns all Three.js state: blobs, the Core, the plate marking "down",
 * picking, and the "feel" layer (squash-and-stretch, hit-stop, particles, shake, camera punch).
 * Game rules live in src/core; this file only draws, animates and picks.
 */

import * as THREE from 'three/webgpu';
import { materialEmissive, normalView, pass, positionViewDirection, screenUV, smoothstep, uniform } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import {
  type Axis,
  CELLS,
  CORE,
  DOWNS,
  DOWN_NEG_Y,
  TWIST_CELLS,
  TWIST_PERM,
  cellCoords,
  downAxis,
  downVector,
  twistAxis,
  twistDir,
  twistId,
  twistLayer,
} from '../core/lattice';
import { type Board, type TraceEvent } from '../core/rules';
import { type Models, type WorldName, loadModels, loadWorld } from './assets';
import { Tweens, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic } from './anim';

import { PALETTE, STONE, STRANDED_GREY } from './palette';

export type Quality = 'high' | 'low';

const BLOB_RADIUS = 0.44;
const PITCH = THREE.MathUtils.degToRad(25);
const YAW = THREE.MathUtils.degToRad(-35);
/** Where the "down" face should point on screen when the view is squared up: down and slightly away. */
const DOWN_TARGET = new THREE.Vector3(0, -Math.cos(PITCH), -Math.sin(PITCH));
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const MAX_PARTICLES = 360;
const SIDES = [-1, 1];
const BACKGROUND = new THREE.Color(0x0a0c14);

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
  material: THREE.MeshPhysicalNodeMaterial;
  /** Rest position in cube-local space (tweened while falling or fusing). */
  pos: THREE.Vector3;
  scale: number;
  flash: number;
  phase: number;
  /** Squash-and-stretch: a damped spring on the scale along `stretchAxis` (1 = round). */
  stretch: number;
  stretchVel: number;
  stretchAxis: THREE.Vector3;
  falling: boolean;
  /** Where the eyes are looking, -1..1 on screen x/y. */
  lookX: number;
  lookY: number;
  blinkAt: number;
}

export interface GhostState {
  /** Pre-move cell -> cascade step at which the blob there would pop. */
  popped: Map<number, number>;
  /** Pre-move cells of blobs the move would leave stranded. */
  stranded: Set<number>;
}

/** Feel callbacks: the controller turns these into sound and haptics. */
export interface TraceFeel {
  onLand(count: number): void;
  /** Fired at the instant of the pop. `final` means this pop clears the board. */
  onFuse(step: number, count: number, final: boolean): void;
}

const realWait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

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
  /** Disables shake, flashes, camera punch and slow motion. */
  reduceMotion = false;

  private renderer!: THREE.WebGPURenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  private cameraDistance = 20;
  private cube = new THREE.Group();
  private blobs: (BlobView | null)[] = new Array(CELLS).fill(null);
  private dying: BlobView[] = [];
  private sphere = new THREE.SphereGeometry(BLOB_RADIUS, 32, 20);
  private models: Models | null = null;
  private core!: THREE.Mesh;
  private coreMaterial!: THREE.MeshPhysicalMaterial;
  private shards: { mesh: THREE.Mesh; origin: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private shardMaterial!: THREE.MeshStandardMaterial;

  // Rendering quality: 'high' adds bloom, vignette and light transmission through the blobs.
  private quality: Quality = 'high';
  private maxPixelRatio = 2;
  private pipeline: THREE.RenderPipeline | null = null;
  private bloomStrength = uniform(0.45);

  // Backdrop world: skybox plus image-based lighting, turning with horizontal orbits.
  private worldName: WorldName | null = null;
  private worldFade = 0;
  private worldYaw = 0;
  private plate!: THREE.Mesh;
  private plateMaterial!: THREE.MeshBasicMaterial;
  private plateFlash = 0;
  private raycaster = new THREE.Raycaster();
  private time = 0;

  // Eyes: two instanced meshes (whites and pupils) shared by all blobs.
  private eyeWhites!: THREE.InstancedMesh;
  private eyePupils!: THREE.InstancedMesh;
  private pointerWorld: THREE.Vector3 | null = null;

  // Particles: one instanced mesh, simulated on the CPU in cube-local space.
  private particles!: THREE.InstancedMesh;
  private pPos = new Float32Array(MAX_PARTICLES * 3);
  private pVel = new Float32Array(MAX_PARTICLES * 3);
  private pLife = new Float32Array(MAX_PARTICLES);
  private pMax = new Float32Array(MAX_PARTICLES);
  private pSize = new Float32Array(MAX_PARTICLES);
  private pNext = 0;

  // Feel state.
  private freezeUntil = 0;
  private slowUntil = 0;
  private slowScale = 1;
  private shake = 0;
  private punch = 0;
  private flashLevel = 0;
  private flashColour = new THREE.Color(0xffffff);
  private lastSliceAngle = 0;

  private slice: { axis: Axis; layer: number; angle: number } | null = null;
  private wiggle: { axis: Axis; layer: number; dir: number; start: number } | null = null;
  private ghost: GhostState | null = null;
  private dead = new Set<number>();
  private shimmer = new Set<number>();
  private coreBurst = 0;
  private corePulse = 0;
  /** HUD insets in CSS pixels, used to centre the cube in the free area. */
  private insetTop = 0;
  private insetBottom = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  async init(forceWebGL = false): Promise<void> {
    // WebGPURenderer falls back to its WebGL 2 backend automatically when WebGPU is unavailable.
    this.renderer = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: true, forceWebGL });
    await this.renderer.init();
    const backend = this.renderer.backend as unknown as { isWebGPUBackend?: boolean };
    this.backend = backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.scene.background = BACKGROUND.clone();
    this.scene.backgroundBlurriness = 0.03; // soften the magnified panorama behind the cube

    this.models = await loadModels().catch((err) => {
      console.warn('Art assets unavailable; drawing plain spheres instead.', err);
      return null;
    });

    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1c2a, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 6, 8);
    this.scene.add(key);

    this.cube.quaternion
      .setFromAxisAngle(AXES[0], PITCH)
      .multiply(new THREE.Quaternion().setFromAxisAngle(AXES[1], YAW));
    this.scene.add(this.cube);

    // The Core: a faceted emissive crystal. Its pre-fractured shards wait, hidden, for the finale.
    this.coreMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xfff6dc,
      emissive: 0xffe2a0,
      emissiveIntensity: 1.1,
      roughness: 0.12,
      clearcoat: 1,
      iridescence: 1,
      iridescenceIOR: 1.6,
      flatShading: true,
    });
    this.core = new THREE.Mesh(this.models?.core ?? new THREE.IcosahedronGeometry(0.42, 0), this.coreMaterial);
    this.cube.add(this.core);
    this.shardMaterial = new THREE.MeshStandardMaterial({
      color: 0xfff6dc,
      emissive: 0xffe2a0,
      emissiveIntensity: 2.5,
      roughness: 0.2,
      flatShading: true,
      transparent: true,
    });
    for (const shard of this.models?.shards ?? []) {
      const mesh = new THREE.Mesh(shard.geometry, this.shardMaterial);
      mesh.position.copy(shard.origin);
      mesh.visible = false;
      this.cube.add(mesh);
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9);
      this.shards.push({ mesh, origin: shard.origin.clone(), spin });
    }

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
    this.plate.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(plateGeometry),
        new THREE.LineBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.9 }),
      ),
    );
    this.cube.add(this.plate);
    this.placePlate();

    // Eyes.
    const maxEyes = (CELLS - 1) * 2;
    this.eyeWhites = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.105, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 }),
      maxEyes,
    );
    this.eyePupils = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.056, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x0b0d16 }),
      maxEyes,
    );
    for (const mesh of [this.eyeWhites, this.eyePupils]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.cube.add(mesh);
    }

    // Particles.
    this.particles = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_PARTICLES,
    );
    this.particles.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.setMatrixAt(i, zero);
      this.particles.setColorAt(i, white);
    }
    this.cube.add(this.particles);

    this.buildPipeline();
    this.resize();
  }

  /** Post-processing: bloom on the bright band, then a gentle vignette. Tone mapping follows. */
  private buildPipeline(): void {
    const scenePass = pass(this.scene, this.camera);
    const colour = scenePass.getTextureNode('output');
    const glow = bloom(colour, 0.45, 0.55, 0.9);
    glow.strength = this.bloomStrength;
    const vignette = smoothstep(0.95, 0.35, screenUV.sub(0.5).length()).mul(0.38).add(0.62);
    this.pipeline = new THREE.RenderPipeline(this.renderer, colour.add(glow).mul(vignette));
  }

  setQuality(quality: Quality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    for (const blob of this.blobs) {
      if (blob && blob.colour !== STONE) {
        blob.material.transmission = quality === 'high' ? 0.12 : 0;
        blob.material.iridescence = quality === 'high' ? 0.4 : 0;
        blob.material.needsUpdate = true;
      }
    }
  }

  getQuality(): Quality {
    return this.quality;
  }

  /** Cap the render resolution (device pixels per CSS pixel). Lower is faster. */
  setMaxPixelRatio(ratio: number): void {
    if (ratio === this.maxPixelRatio) return;
    this.maxPixelRatio = ratio;
    this.resize();
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /** True while something is moving that deserves the full frame rate. */
  get animating(): boolean {
    if (this.tweens.busy || this.slice !== null || this.wiggle !== null || this.ghost !== null) return true;
    if (this.shake > 0.01 || this.punch > 0.001 || this.flashLevel > 0.01 || this.pointerWorld !== null) return true;
    for (let i = 0; i < MAX_PARTICLES; i++) if (this.pLife[i] > 0) return true;
    return false;
  }

  /** Switch the backdrop world. The textures are fetched on first use and faded in. */
  setWorld(name: WorldName): void {
    if (name === this.worldName) return;
    this.worldName = name;
    void loadWorld(name)
      .then((world) => {
        if (this.worldName !== name) return; // the level changed while loading
        this.scene.background = world.background;
        this.scene.environment = world.environment;
        this.worldFade = 0;
        void this.tweens.run(700, (t) => (this.worldFade = t), easeOutCubic);
      })
      .catch((err) => console.warn(`World "${name}" failed to load; keeping the plain backdrop.`, err));
  }

  private blobMaterial(colour: number, geometry: THREE.BufferGeometry): THREE.MeshPhysicalNodeMaterial {
    if (colour === STONE) {
      return new THREE.MeshPhysicalNodeMaterial({
        color: PALETTE[STONE],
        roughness: 0.85,
        flatShading: true,
        vertexColors: geometry.hasAttribute('color'),
      });
    }
    const material = new THREE.MeshPhysicalNodeMaterial({
      color: PALETTE[colour],
      emissive: PALETTE[colour],
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      iridescence: this.quality === 'high' ? 0.4 : 0,
      iridescenceIOR: 1.3,
      transmission: this.quality === 'high' ? 0.12 : 0,
      thickness: 0.7,
      ior: 1.4,
      attenuationColor: PALETTE[colour],
      attenuationDistance: 0.8,
      vertexColors: geometry.hasAttribute('color'), // ambient occlusion baked in Blender
    });
    // Inner glow: the emissive term is strongest where the surface faces the viewer.
    const facing = normalView.dot(positionViewDirection).clamp();
    material.emissiveNode = materialEmissive.mul(facing.pow(1.6).mul(1.5).add(0.12));
    return material;
  }

  setInsets(top: number, bottom: number): void {
    this.insetTop = top;
    this.insetBottom = bottom;
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit a sphere that contains the cube and its plate into the area left free by the HUD.
    const radius = 2.7;
    const freeH = Math.max(120, h - this.insetTop - this.insetBottom);
    const halfV = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const halfVFree = Math.atan(Math.tan(halfV) * (freeH / h));
    const halfH = Math.atan(Math.tan(halfV) * this.camera.aspect);
    const distance = radius / Math.sin(Math.min(halfVFree, halfH));
    this.cameraDistance = distance;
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
      const geometry =
        (colour === STONE ? this.models?.stone : this.models?.blobs[colour]?.geometry) ?? this.sphere;
      const material = this.blobMaterial(colour, geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      const blob: BlobView = {
        colour,
        cell,
        mesh,
        material,
        pos: cellPosition(cell),
        scale: 1,
        flash: 0,
        phase: (cell * 0.618) % 1,
        stretch: 1,
        stretchVel: 0,
        stretchAxis: new THREE.Vector3(0, 1, 0),
        falling: false,
        lookX: 0,
        lookY: 0,
        blinkAt: this.time + 1 + ((cell * 0.37) % 1) * 4,
      };
      this.cube.add(mesh);
      this.blobs[cell] = blob;
    }
    this.slice = null;
    this.lastSliceAngle = 0;
    this.wiggle = null;
    this.ghost = null;
    this.shimmer.clear();
    this.dead.clear();
    this.coreBurst = 0;
    this.core.visible = true;
    for (const shard of this.shards) shard.mesh.visible = false;
  }

  /** Build a board with a staggered pop-in: used when a level or a new shell starts. */
  async formBoard(board: Board): Promise<void> {
    this.setBoard(board);
    if (this.reduceMotion) return;
    const forming = this.blobs.filter((b): b is BlobView => b !== null);
    for (const blob of forming) blob.scale = 0.0001;
    const total = 430;
    await this.tweens.run(
      total,
      (t) => {
        for (const blob of forming) {
          const delay = blob.phase * 170;
          const local = Math.max(0, Math.min(1, (t * total - delay) / 240));
          blob.scale = Math.max(0.0001, easeOutBack(local));
        }
      },
      (t) => t,
    );
    for (const blob of forming) {
      blob.scale = 1;
      blob.stretchVel -= 2.5;
    }
  }

  /** Whatever is left (stones, once the colours are gone) crumbles away. */
  async crumble(): Promise<void> {
    const rest = this.blobs.filter((b): b is BlobView => b !== null);
    if (rest.length === 0) return;
    this.blobs.fill(null);
    this.dying.push(...rest);
    for (const blob of rest) this.emit(blob.pos, PALETTE[blob.colour], 10, 2.4);
    this.addShake(0.4);
    await this.tweens.run(180, (t) => {
      for (const blob of rest) blob.scale = Math.max(0.0001, 1 - t);
    });
    for (const blob of rest) this.disposeBlob(blob);
    this.dying = this.dying.filter((b) => !rest.includes(b));
  }

  /** A shell is cleared but the Core is not yet bare: it flares and sheds a layer. */
  async shedShell(): Promise<void> {
    this.addShake(0.7);
    this.addFlash(0xfff2c4, 0.45);
    this.emit(new THREE.Vector3(0, 0, 0), 0xfff2c4, 50, 5);
    await this.tweens.run(420, (t) => (this.corePulse = Math.sin(t * Math.PI)), easeOutCubic);
    this.corePulse = 0;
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

  private worldRay(clientX: number, clientY: number): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    this.cube.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray;
  }

  /** Tell the blobs where the pointer is so their eyes can follow it. Null = no pointer. */
  setPointer(clientX: number | null, clientY = 0): void {
    if (clientX === null) {
      this.pointerWorld = null;
      return;
    }
    const ray = this.worldRay(clientX, clientY);
    // Intersect with the plane through the cube's centre that faces the camera.
    const t = (this.cube.position.z - ray.origin.z) / ray.direction.z;
    this.pointerWorld = ray.at(t, new THREE.Vector3());
  }

  /** The nearest blob under a screen point, with the cell face that was touched. */
  pick(clientX: number, clientY: number): Hit | null {
    const ray = this.worldRay(clientX, clientY).clone().applyMatrix4(this.cube.matrixWorld.clone().invert());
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
    this.worldYaw += dx * 0.0085; // the world turns with horizontal orbits, keeping its horizon level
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
    if (!slice) this.lastSliceAngle = 0;
  }

  get sliceAngle(): number {
    return this.slice?.angle ?? 0;
  }

  /**
   * Swing the slice to `to`. With `snap`, a slice starting near rest first winds up slightly
   * against the motion (anticipation), and it overshoots before it locks (the snap).
   */
  async animateSlice(to: number, ms: number, snap = false): Promise<void> {
    const slice = this.slice;
    if (!slice) return;
    if (snap && !this.reduceMotion && Math.abs(slice.angle) < 0.35) {
      const start = slice.angle;
      const back = start - Math.sign(to - start) * 0.07;
      await this.tweens.run(55, (t) => (slice.angle = start + (back - start) * t), easeOutCubic);
    }
    const from = slice.angle;
    await this.tweens.run(
      ms,
      (t) => (slice.angle = from + (to - from) * t),
      snap && !this.reduceMotion ? easeOutBack : easeOutCubic,
    );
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
        blob.stretchVel -= 3.5; // squash along the direction of travel as the slice locks
      }
      blob.cell = to;
      cellPosition(to, blob.pos);
      next[to] = blob;
    }
    this.blobs = next;
    this.slice = null;
    this.lastSliceAngle = 0;
    this.addShake(0.25);
  }

  /**
   * Play the settle and fuse events of a resolved move.
   * `clears` says the move empties the board, so its last pop gets the slow-motion finale.
   */
  async playTrace(trace: TraceEvent[], feel: TraceFeel, clears: boolean): Promise<void> {
    const lastFuse = trace.reduce((last, ev, i) => (ev.type === 'fuse' ? i : last), -1);
    for (let index = 0; index < trace.length; index++) {
      const ev = trace[index];
      if (ev.type === 'twist') continue;
      if (ev.type === 'settle') await this.playSettle(ev.falls, feel);
      else await this.playFuse(ev.step, ev.groups, feel, clears && index === lastFuse);
    }
  }

  private async playSettle(falls: [number, number][], feel: TraceFeel): Promise<void> {
    const d = downVector(this.down);
    const moving: { blob: BlobView; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
    let longest = 0;
    for (const [from, to] of falls) {
      const blob = this.blobs[from];
      if (!blob) {
        console.error(`settle: no blob at cell ${from}`);
        continue;
      }
      this.blobs[from] = null;
      this.blobs[to] = blob;
      blob.cell = to;
      const target = cellPosition(to);
      longest = Math.max(longest, blob.pos.distanceTo(target));
      blob.stretchAxis.set(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]));
      blob.falling = true; // stretches along the fall while in the air
      moving.push({ blob, from: blob.pos.clone(), to: target });
    }
    if (moving.length === 0) return;
    await this.tweens.run(
      95 + 55 * longest,
      (t) => {
        for (const m of moving) m.blob.pos.lerpVectors(m.from, m.to, t);
      },
      easeInCubic,
    );
    for (const m of moving) {
      m.blob.falling = false;
      m.blob.stretchVel = -7; // squash on landing; the spring wobbles it back
    }
    feel.onLand(moving.length);
    this.addShake(0.12 + 0.03 * moving.length);
    await this.tweens.wait(70);
  }

  private async playFuse(step: number, groups: number[][], feel: TraceFeel, final: boolean): Promise<void> {
    const popping: { blob: BlobView; from: THREE.Vector3; centre: THREE.Vector3 }[] = [];
    for (const group of groups) {
      const centre = new THREE.Vector3();
      const members: BlobView[] = [];
      for (const cell of group) {
        const blob = this.blobs[cell];
        if (!blob) {
          console.error(`fuse: no blob at cell ${cell}`);
          continue;
        }
        this.blobs[cell] = null;
        members.push(blob);
        centre.add(blob.pos);
      }
      centre.divideScalar(Math.max(1, members.length));
      for (const blob of members) popping.push({ blob, from: blob.pos.clone(), centre });
    }
    this.dying.push(...popping.map((p) => p.blob));

    // 1. Melt together: the group swells, brightens and leans in toward its centre.
    await this.tweens.run(
      110,
      (t) => {
        for (const p of popping) {
          p.blob.flash = t;
          p.blob.scale = 1 + 0.2 * t;
          p.blob.pos.lerpVectors(p.from, p.centre, 0.22 * t);
        }
      },
      easeOutCubic,
    );

    // 2. Hit-stop: hold the frame for 60-90 ms at the moment of impact.
    feel.onFuse(step, popping.length, final);
    const hold = Math.min(90, 55 + 10 * step);
    this.freezeUntil = performance.now() + hold;
    await realWait(hold);

    // 3. Burst. Everything here scales with the cascade step: the biggest effects are for cascades.
    const power = Math.min(step, 5);
    for (const p of popping) {
      this.emit(p.blob.pos, PALETTE[p.blob.colour], 7 + 3 * power + (final ? 8 : 0), 2.6 + 0.7 * power);
    }
    this.addShake(0.35 + 0.4 * power);
    this.addPunch(0.02 + 0.014 * power);
    if (step >= 2 || final) this.addFlash(PALETTE[popping[0]?.blob.colour ?? 1], 0.1 + 0.07 * power);
    if (final && !this.reduceMotion) {
      // The last pop of the level plays in slow motion.
      this.slowScale = 0.28;
      this.slowUntil = performance.now() + 700;
    }
    await this.tweens.run(
      130,
      (t) => {
        for (const p of popping) {
          p.blob.flash = 1;
          p.blob.scale = 1.2 * (1 - t);
        }
      },
      easeInCubic,
    );
    const gone = popping.map((p) => p.blob);
    for (const blob of gone) this.disposeBlob(blob);
    this.dying = this.dying.filter((b) => !gone.includes(b));
    for (const blob of this.blobs) if (blob) blob.stretchVel += 1.5 + 0.4 * power; // neighbours feel the pop
    await this.tweens.wait(final ? 160 : 70);
  }

  // ------------------------------------------------------- feel helpers

  private emit(at: THREE.Vector3, colour: number, count: number, speed: number): void {
    const c = new THREE.Color(colour);
    const white = new THREE.Color(0xffffff);
    for (let n = 0; n < count; n++) {
      const i = this.pNext;
      this.pNext = (this.pNext + 1) % MAX_PARTICLES;
      // Random direction on a sphere.
      const z = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      const v = speed * (0.45 + Math.random() * 0.75);
      this.pPos[i * 3] = at.x + r * Math.cos(a) * 0.2;
      this.pPos[i * 3 + 1] = at.y + r * Math.sin(a) * 0.2;
      this.pPos[i * 3 + 2] = at.z + z * 0.2;
      this.pVel[i * 3] = r * Math.cos(a) * v;
      this.pVel[i * 3 + 1] = r * Math.sin(a) * v;
      this.pVel[i * 3 + 2] = z * v;
      this.pMax[i] = this.pLife[i] = 0.45 + Math.random() * 0.5;
      this.pSize[i] = 0.05 + Math.random() * 0.07;
      this.particles.setColorAt(i, Math.random() < 0.25 ? white : c);
    }
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true;
  }

  private addShake(amount: number): void {
    if (!this.reduceMotion) this.shake = Math.min(2.2, this.shake + amount);
  }

  private addPunch(amount: number): void {
    if (!this.reduceMotion) this.punch = Math.min(0.12, this.punch + amount);
  }

  private addFlash(colour: number, amount: number): void {
    if (this.reduceMotion) return;
    this.flashColour.setHex(colour).lerp(new THREE.Color(0xffffff), 0.5);
    this.flashLevel = Math.min(0.9, this.flashLevel + amount);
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

  /** Number of blobs currently shimmering as an idle hint. */
  get shimmerCount(): number {
    return this.shimmer.size;
  }

  /** Rock a slice in the direction of a twist (solver hint). Null stops it. */
  setWiggle(twist: number | null): void {
    this.wiggle =
      twist === null
        ? null
        : { axis: twistAxis(twist), layer: twistLayer(twist), dir: twistDir(twist), start: this.time };
  }

  /** The Core cracks open: its shards fly apart and light floods the backdrop. */
  async celebrate(): Promise<void> {
    this.addShake(1.2);
    this.addFlash(0xfff2c4, 0.9);
    this.emit(new THREE.Vector3(0, 0, 0), 0xfff2c4, 90, 6.5);
    await this.tweens.run(900, (t) => (this.coreBurst = t), easeOutCubic);
  }

  // ------------------------------------------------------------- frame

  render(realDtMs: number): void {
    // Hit-stop freezes simulated time; slow motion scales it.
    const now = performance.now();
    let timeScale = 1;
    if (now < this.freezeUntil) timeScale = 0;
    else if (now < this.slowUntil) timeScale = this.slowScale;
    const dtMs = realDtMs * timeScale;
    const dt = dtMs / 1000;
    const realDt = realDtMs / 1000;
    this.time += dt;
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
    // The angular speed of the turning slice drives the stretch of its blobs.
    const sliceSpeed = this.slice && dt > 0 ? (this.slice.angle - this.lastSliceAngle) / dt : 0;
    if (this.slice) this.lastSliceAngle = this.slice.angle;

    // Blobs always face the camera, whatever the cube's orientation.
    const faceCamera = this.cube.quaternion.clone().invert();
    const rotation = new THREE.Matrix4().makeRotationFromQuaternion(faceCamera);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(faceCamera);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(faceCamera);
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(faceCamera);
    this.cube.updateMatrixWorld(true);

    const colour = new THREE.Color();
    const grey = new THREE.Color(STRANDED_GREY);
    const pos = new THREE.Vector3();
    const world = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const scaleVec = new THREE.Vector3();
    const deform = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    const eye = new THREE.Vector3();
    const maxEyes = this.eyeWhites.instanceMatrix.count;
    let eyes = 0;

    const update = (blob: BlobView, cell: number): void => {
      pos.copy(blob.pos);
      let stretchTarget = blob.falling ? 1.2 : 1;
      if (active && activeCells && cell >= 0 && activeCells.includes(cell)) {
        pos.applyAxisAngle(AXES[active.axis], active.angle);
        if (this.slice && Math.abs(sliceSpeed) > 0.5) {
          // Stretch along the direction of travel around the slice.
          tangent.crossVectors(AXES[active.axis], pos);
          const radius = tangent.length();
          if (radius > 0.1) {
            blob.stretchAxis.copy(tangent).divideScalar(radius);
            stretchTarget = 1 + Math.min(0.24, Math.abs(sliceSpeed) * radius * 0.03);
          }
        }
      }

      // Squash-and-stretch: a damped spring toward the target.
      if (this.reduceMotion) {
        blob.stretch = 1;
        blob.stretchVel = 0;
      } else if (dt > 0) {
        const accel = -380 * (blob.stretch - stretchTarget) - 17 * blob.stretchVel;
        blob.stretchVel += accel * dt;
        blob.stretch = THREE.MathUtils.clamp(blob.stretch + blob.stretchVel * dt, 0.6, 1.5);
      }

      // Colour, glow and expression by state.
      let scale = blob.scale;
      const rest = blob.colour === STONE ? 0 : 0.2;
      let emissive = rest;
      let eyeOpen = 1;
      let eyeSize = 1;
      colour.setHex(PALETTE[blob.colour]);
      const ghostStep = cell >= 0 ? this.ghost?.popped.get(cell) : undefined;
      const strandedPreview = cell >= 0 && (this.ghost?.stranded.has(cell) ?? false);
      const isDead = cell >= 0 && this.dead.has(cell);
      if (ghostStep !== undefined) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 11 - ghostStep * 0.9);
        emissive = 0.45 + 0.4 * pulse; // bright, but not so bright that the hue washes out
        scale *= 1.05 + 0.07 * pulse;
        eyeSize = 1.25; // wide-eyed: they know what is coming
      } else if (strandedPreview) {
        const blink = 0.5 + 0.5 * Math.sin(t * 9);
        colour.lerp(grey, 0.55 + 0.45 * blink);
        emissive = 0;
        scale *= 0.9;
        eyeOpen = 0.5;
      } else if (isDead) {
        colour.lerp(grey, 0.85);
        emissive = 0;
        eyeOpen = 0.45;
      } else if (cell >= 0 && this.shimmer.has(cell)) {
        emissive = rest + 0.45 * (0.5 + 0.5 * Math.sin(t * 4.5 + blob.phase * 6.28)); // only ever brighter than rest
      }
      emissive = Math.max(emissive, blob.flash * 1.6);
      blob.material.color.copy(colour);
      blob.material.emissive.setHex(PALETTE[blob.colour]);
      blob.material.emissiveIntensity = emissive;
      scale = Math.max(0.0001, scale);

      // Body matrix = T(pos) * D * R(face) * S, where D stretches along stretchAxis keeping volume.
      const s = blob.stretch;
      const k = 1 / Math.sqrt(s);
      const a = blob.stretchAxis;
      const e = s - k;
      deform.set(
        k + e * a.x * a.x, e * a.x * a.y, e * a.x * a.z, 0,
        e * a.y * a.x, k + e * a.y * a.y, e * a.y * a.z, 0,
        e * a.z * a.x, e * a.z * a.y, k + e * a.z * a.z, 0,
        0, 0, 0, 1,
      );
      m.copy(deform).multiply(rotation).scale(scaleVec.set(scale, scale, scale)).setPosition(pos);
      blob.mesh.matrix.copy(m);
      blob.mesh.matrixWorldNeedsUpdate = true;

      // Eyes follow the pointer and blink now and then. Stones have no face.
      if (blob.colour === STONE || eyes + 2 > maxEyes) return;
      const model = this.models?.blobs[blob.colour];
      const eyeX = model?.eyeX ?? 0.15;
      const eyeY = model?.eyeY ?? 0.07;
      const eyeZ = (model?.eyeZ ?? 0.42) - 0.05; // sit the eyeball slightly into the surface
      eyeSize *= model?.eyeSize ?? 1;
      let targetX = 0.25 * Math.sin(t * 0.7 + blob.phase * 6.28);
      let targetY = 0.15 * Math.sin(t * 0.5 + blob.phase * 9.1);
      if (this.pointerWorld) {
        world.copy(pos).applyMatrix4(this.cube.matrixWorld);
        const dx = this.pointerWorld.x - world.x;
        const dy = this.pointerWorld.y - world.y;
        const len = Math.hypot(dx, dy);
        if (len > 1e-4) {
          const reach = Math.min(1, len / 1.6);
          targetX = (dx / len) * reach;
          targetY = (dy / len) * reach;
        }
      }
      if (isDead || strandedPreview) targetY = -0.8;
      const follow = Math.min(1, realDt * 12);
      blob.lookX += (targetX - blob.lookX) * follow;
      blob.lookY += (targetY - blob.lookY) * follow;
      if (t > blob.blinkAt + 0.13) blob.blinkAt = t + 1.8 + Math.random() * 4.5;
      const lid = t > blob.blinkAt ? 0.12 : eyeOpen;
      for (const side of SIDES) {
        // Eye centre in the blob's camera-facing frame, pushed through the same deformation.
        eye
          .set(0, 0, 0)
          .addScaledVector(right, side * eyeX * scale)
          .addScaledVector(up, eyeY * scale)
          .addScaledVector(front, eyeZ * scale)
          .applyMatrix4(deform)
          .add(pos);
        m.copy(rotation).scale(scaleVec.set(eyeSize * scale, eyeSize * scale * lid, eyeSize * scale)).setPosition(eye);
        this.eyeWhites.setMatrixAt(eyes, m);
        eye
          .addScaledVector(right, blob.lookX * 0.045 * scale)
          .addScaledVector(up, blob.lookY * 0.04 * scale * lid)
          .addScaledVector(front, 0.068 * scale * eyeSize);
        const pupil = (ghostStep !== undefined ? 0.8 : 1) * scale;
        m.copy(rotation).scale(scaleVec.set(pupil, pupil * Math.min(1, lid * 1.4), pupil)).setPosition(eye);
        this.eyePupils.setMatrixAt(eyes, m);
        eyes++;
      }
    };
    for (let cell = 0; cell < CELLS; cell++) {
      const blob = this.blobs[cell];
      if (blob) update(blob, cell);
    }
    for (const blob of this.dying) update(blob, -1);
    this.eyeWhites.count = eyes;
    this.eyePupils.count = eyes;
    this.eyeWhites.instanceMatrix.needsUpdate = true;
    this.eyePupils.instanceMatrix.needsUpdate = true;

    this.updateParticles(dt);

    // Core: slow spin; bursts on a win.
    // Core: slow spin and pulse. On a win it swaps to its shards, which fly apart and fade.
    const burst = this.coreBurst;
    this.core.rotation.set(0.2, t * 0.5, 0);
    this.core.scale.setScalar(1 + 0.05 * Math.sin(t * 2.4) + Math.min(burst * 8, 1) * 0.25 + this.corePulse * 0.6);
    this.coreMaterial.emissiveIntensity = 1.1 + 0.25 * Math.sin(t * 2.4) + burst * 4 + this.corePulse * 3;
    const cracked = burst > 0.12 && this.shards.length > 0;
    this.core.visible = !cracked && burst < 0.999;
    if (burst > 0) {
      const fly = Math.max(0, (burst - 0.12) / 0.88);
      this.shardMaterial.opacity = 1 - fly * fly;
      this.shardMaterial.emissiveIntensity = 2.5 + 3 * (1 - fly);
      for (const shard of this.shards) {
        shard.mesh.visible = cracked && fly < 0.999;
        shard.mesh.position.copy(shard.origin).multiplyScalar(1 + fly * 16);
        shard.mesh.rotation.set(shard.spin.x * fly, shard.spin.y * fly, shard.spin.z * fly);
      }
    }

    // Down plate: flashes when the down face changes.
    this.plateFlash = Math.max(0, this.plateFlash - realDtMs / 450);
    this.plateMaterial.opacity = 0.16 + 0.3 * this.plateFlash + 0.03 * Math.sin(t * 2);

    // Shake, punch and flash decay in real time, so slow motion does not stretch them.
    this.shake *= Math.exp(-realDt * 9);
    this.punch *= Math.exp(-realDt * 11);
    this.flashLevel *= Math.exp(-realDt * 4.5);
    const wobble = this.shake * 0.07;
    this.camera.position.set(
      wobble * Math.sin(now * 0.061),
      wobble * Math.sin(now * 0.047 + 1.3),
      this.cameraDistance * (1 - this.punch),
    );
    // Backdrop: flashes brighten it ("the Core floods the backdrop with light"); it drifts slowly.
    const background = this.scene.background;
    if (background instanceof THREE.Color) background.copy(BACKGROUND).lerp(this.flashColour, this.flashLevel);
    const lit = burst > 0 ? 1.4 * burst : 0; // stays lit after the Core cracks
    this.scene.backgroundIntensity = this.worldFade * (0.85 + 5 * this.flashLevel + lit);
    this.scene.environmentIntensity = this.worldFade * (1.6 + 2 * this.flashLevel + lit);
    if (!this.reduceMotion) this.worldYaw += realDt * 0.012;
    this.scene.backgroundRotation.y = this.worldYaw;
    this.scene.environmentRotation.y = this.worldYaw;
    this.bloomStrength.value = 0.45 + 0.9 * this.flashLevel + 0.5 * lit;

    if (this.quality === 'high' && this.pipeline) this.pipeline.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private updateParticles(dt: number): void {
    if (dt <= 0) return;
    const axis = downAxis(this.down);
    const gravity = 7 * downVector(this.down)[axis];
    const m = new THREE.Matrix4();
    const drag = Math.exp(-dt * 2.2);
    let any = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pLife[i] <= 0) continue;
      any = true;
      this.pLife[i] -= dt;
      const j = i * 3;
      this.pVel[j + axis] += gravity * dt;
      this.pVel[j] *= drag;
      this.pVel[j + 1] *= drag;
      this.pVel[j + 2] *= drag;
      this.pPos[j] += this.pVel[j] * dt;
      this.pPos[j + 1] += this.pVel[j + 1] * dt;
      this.pPos[j + 2] += this.pVel[j + 2] * dt;
      const size = this.pLife[i] > 0 ? this.pSize[i] * (this.pLife[i] / this.pMax[i]) : 0;
      m.makeScale(size, size, size).setPosition(this.pPos[j], this.pPos[j + 1], this.pPos[j + 2]);
      this.particles.setMatrixAt(i, m);
    }
    if (any) this.particles.instanceMatrix.needsUpdate = true;
  }

  /** Current screen position of the blob in a cell, including any slice rotation in progress. */
  blobScreen(cell: number): { x: number; y: number } | null {
    const blob = this.blobs[cell];
    if (!blob) return null;
    const p = blob.pos.clone();
    if (this.slice && TWIST_CELLS[twistId(this.slice.axis, this.slice.layer, 1)].includes(cell)) {
      p.applyAxisAngle(AXES[this.slice.axis], this.slice.angle);
    }
    return this.toScreen(p);
  }

  /** Which art is in use, for automated checks. */
  artState(): { models: boolean; shards: number; world: string | null; worldLoaded: boolean; quality: Quality; pixelRatio: number } {
    return {
      models: this.models !== null,
      shards: this.shards.length,
      world: this.worldName,
      worldLoaded: this.scene.environment !== null,
      quality: this.quality,
      pixelRatio: this.pixelRatio,
    };
  }

  /** Per-blob render state, for debugging. */
  blobState(): { cell: number; colour: number; hex: string; emissive: number; stretch: number; scale: number }[] {
    return this.blobs.flatMap((b) =>
      b
        ? [{ cell: b.cell, colour: b.colour, hex: b.material.color.getHexString(), emissive: b.material.emissiveIntensity, stretch: b.stretch, scale: b.scale }]
        : [],
    );
  }

  /** Feel-layer counters for automated checks. */
  feelState(): { particles: number; shake: number; punch: number; eyes: number } {
    let particles = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) if (this.pLife[i] > 0) particles++;
    return { particles, shake: this.shake, punch: this.punch, eyes: this.eyeWhites.count };
  }
}
