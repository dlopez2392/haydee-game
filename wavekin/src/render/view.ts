import * as THREE from 'three';
import { BIOME_LENGTH, HAZARDS, lean, where, type Item, type Spot } from '../core/course';
import type { Level } from '../core/levels';
import type { Stage } from '../core/stage';
import { Rng } from '../core/rng';
import { Run, type GameEvent } from '../core/run';
import { boonInfo } from '../core/boons';
import { toolInfo, TOOLS, type Mate } from '../core/meta';
import { BIOME_LIST, LOOKS, sunDir, type Biome, type Decor } from './biomes';
import { LAYER, U } from './ctx';
import { Pours, Shock, Surfs } from './grand';
import { bubbleMaterial, P, Particles, Splashes, Trails } from './fx';
import { sea, seabed, waveHeight } from './glsl';
import { BABY_COLOURS, Hero, Pod, type Skin } from './kin';
import { coarse } from './lod';
import { Ocean } from './ocean';
import { Pipeline } from './pipeline';
import { Batch, type Look } from './solids';
import { Streams } from './stream';
import { Gate, Geysers, Serpent, Whirls } from './spectacle';
import { aside, followPath, heading, setPath, turning } from './path';
import { LENS_ROOF, Marks, Nets, Portal, Tunnel, Volts, Weather } from './voyage';

const ROCK: Look = { bump: 0.65, gloss: 10, spec: 0.05, anim: 'palm', shadow: true };
const PLANT: Look = { bump: 0.25, gloss: 26, spec: 0.16, thin: 0.45, anim: 'plant' };
const STONE: Look = { bump: 0.6, gloss: 26, spec: 0.16, shadow: true };
const GEM: Look = { gloss: 90, spec: 0.8, thin: 0.9, irid: 0.45 };
const BONE: Look = { bump: 0.4, gloss: 34, spec: 0.22, thin: 0.15, glow: 2.4, shadow: true };
const ICE: Look = { bump: 0.2, gloss: 70, spec: 0.55, thin: 0.55, shadow: true };
export const MODELS: Record<string, [number, Look]> = {
  staghorn: [80, PLANT], fan: [70, PLANT], tubes: [50, PLANT], brain: [60, { ...PLANT, anim: 'none', bump: 0.5 }], table: [50, PLANT], anemone: [90, { ...PLANT, thin: 0.7 }],
  kelp: [50, { ...PLANT, bump: 0, thin: 1, doubleSide: true }], grass: [150, { ...PLANT, bump: 0, thin: 0.8, doubleSide: true }], starfish: [30, { ...PLANT, anim: 'none' }], boulder: [60, { bump: 1, gloss: 10, spec: 0.05 }],
  stack: [40, ROCK], stack2: [40, ROCK], arch: [5, ROCK], island: [10, { ...ROCK, shadow: false }], spire: [20, { ...ROCK, shadow: false }],
  column: [60, STONE], fallen: [30, STONE], gate: [6, STONE], crystal: [60, GEM], cspire: [50, { ...GEM, shadow: true }], berg: [50, ICE], bigberg: [12, { ...ICE, shadow: false }], slab: [14, ICE],
  log: [14, { ...ROCK, bump: 0.8 }], urchin: [40, { gloss: 60, spec: 0.5, glow: 2.6, shadow: true }], jelly: [36, { anim: 'jelly', gloss: 60, spec: 0.4, thin: 1, glow: 1.5, blend: 'alpha', doubleSide: true }],
  pearl: [130, { gloss: 260, spec: 1, irid: 0.30, thin: 0.3, emit: 0.42 }], ring: [10, { gloss: 80, spec: 0.9, glow: 2.4, emit: 0.7, shadow: true }],
  star: [6, { gloss: 90, spec: 0.9, glow: 1.2, emit: 0.5, shadow: true }], lily: [5, { gloss: 40, spec: 0.3, thin: 0.8, glow: 1.6, shadow: true, doubleSide: true }], plate: [8, { ...ICE, bump: 0.08, glow: 1.6 }],
  serpent: [1, { gloss: 60, spec: 0.55, thin: 0.35, glow: 1.6, emit: 0.35, anim: 'mane', irid: 0.12, doubleSide: true, shadow: true }],
  barrel: [26, { gloss: 90, spec: 0.5, glow: 1, shadow: true }], chest: [3, { gloss: 160, spec: 0.7, glow: 1, shadow: true }], lid: [3, { gloss: 160, spec: 0.7, glow: 1, shadow: true }],
  manta: [3, { anim: 'flap', gloss: 50, spec: 0.5, thin: 0.3, glow: 1.8, irid: 0.12, shadow: true }],
  ...Object.fromEntries(['turtle', 'puffer', 'seahorse', 'octo', 'raylet', 'drake'].map((m) => [m, [2, { anim: 'paddle', gloss: 55, spec: 0.5, thin: 0.25, glow: 1.3, tile: 3.2, solid: true, shadow: true }] as [number, Look]])),
  ...Object.fromEntries(['tdash', 'tmagnet', 'tstorm', 'tbubble'].map((m) => [m, [5, { gloss: 140, spec: 0.8, glow: 0.9, tile: 2.2 }] as [number, Look]])),
  palm: [10, { ...ROCK, bump: 0 }], anchor: [14, { gloss: 60, spec: 0.5, tile: 1.4, shadow: true }], chain: [60, { gloss: 60, spec: 0.5, shadow: true }], gallows: [6, { ...STONE, shadow: true }], pile: [50, { ...STONE, glow: 1 }],
  wreck: [10, { ...STONE, anim: 'mane', doubleSide: true }], lighthouse: [4, { ...STONE, shadow: false, glow: 2.4 }], volcano: [4, { gloss: 10, spec: 0.05, glow: 3 }], temple: [8, { ...STONE, glow: 2 }], cinder: [60, { gloss: 14, spec: 0.08, glow: 3.4, shadow: true }],
  shark: [16, { anim: 'fish', gloss: 60, spec: 0.5, glow: 3.4, shadow: true, solid: true }], tentacle: [10, { anim: 'arm', gloss: 60, spec: 0.55, thin: 0.3, glow: 1.7, shadow: true }], kraken: [1, { anim: 'arm', gloss: 50, spec: 0.5, glow: 1.9, shadow: true, solid: true }],
  leviathan: [1, { gloss: 50, spec: 0.5, glow: 2.2, solid: true }], fangs: [2, { gloss: 70, spec: 0.6, solid: true, bump: 0, glow: 0.4 }], fang: [90, { ...STONE, bump: 0.3 }], icefang: [90, { ...ICE, glow: 1.6 }], goal: [1, { gloss: 120, spec: 0.7, glow: 1.7, solid: true, shadow: true }], orb: [18, { gloss: 90, spec: 0.8, glow: 2.4, emit: 0.4 }],
  rib: [18, BONE], skull: [2, BONE], hold: [14, { ...STONE, glow: 2.2 }], mast: [16, { ...STONE, anim: 'mane', doubleSide: true }], stern: [2, { ...STONE, gloss: 60, spec: 0.3, glow: 1.8 }], colossus: [1, { ...STONE, glow: 2.2 }], roots: [8, { ...STONE, bump: 0.8, anim: 'mane', glow: 2.6 }],
  ridge: [16, { ...STONE, shadow: true }], press: [8, { ...STONE, glow: 3.4, emit: 0.16 }], charge: [5, { gloss: 90, spec: 0.8, glow: 1.5, emit: 0.5 }],
  fish: [110, { anim: 'fish', gloss: 50, spec: 0.5, irid: 0.3, doubleSide: true }], whale: [5, { anim: 'whale', gloss: 40, spec: 0.35, bump: 0.15, shadow: true }], gull: [14, { anim: 'gull', thin: 0.6, doubleSide: true }],
};
/** Models with a cheap twin for the distance, and how many grid cells the twin keeps. */
const FAR_TWIN: Record<string, number> = { staghorn: 15, brain: 11, fan: 18, island: 20, anemone: 11, table: 14, tubes: 11, stack: 20, stack2: 20, boulder: 8, bigberg: 14, wreck: 26, temple: 24, pile: 12, lighthouse: 18, volcano: 26, cinder: 7, rib: 24, skull: 26, hold: 22, mast: 24, stern: 30, colossus: 44, roots: 26, ridge: 12, arch: 18, press: 16, column: 14, whale: 12 };
const CHUNK = 30, FAR = 60, NEAR_VIEW = 190, FAR_VIEW = 430;
const TAU = Math.PI * 2, UP_Y = new THREE.Vector3(0, 1, 0);
const ease = (a: number, b: number, k: number, dt: number): number => b + (a - b) * Math.exp(-k * dt);

export interface Pose { x: number; y: number; s: number; vx: number; vy: number; speed: number; air: boolean }

export class View {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(70, 1, 0.12, 900);
  readonly particles = new Particles();
  readonly hero: Hero;
  private pod: Pod;
  private ocean = new Ocean();
  private batches = new Map<string, Batch>();
  private bubbles: THREE.InstancedMesh;
  private trails = new Trails();
  private splashes = new Splashes();
  private serpent = new Serpent(); private whirls = new Whirls(); private geysers = new Geysers(); private gate = new Gate();
  private flip = 0; private flipRate = 0; private shell: THREE.InstancedMesh; private shellPop = 0; private lilies: { x: number; s: number; t: number }[] = []; private burn = 0;
  private skies = new Map<string, THREE.Texture>();
  private loading = new Set<string>();
  private decorKey = '';
  private decor: { m: string; mat: THREE.Matrix4; c: THREE.Color; g: number }[] = [];
  private hist: { x: number; y: number; s: number; vx: number; vy: number; t: number }[] = [];
  private camY = 2.2; private camX = 0; private side = 1; private dist = 7.5; private lookY = 0.6;
  private phase = 0; private spin = 0; private spinRate = 0; private roll = 0; private pitch = 0; private yaw = 0; private bend = 0; private finSpread = 0;
  private shake = 0; private punch = 0; private wet = 0; private flash = 0; private hurt = 0; private ringNext = 0; private trailT = 0; private gold = 0; private blink = 2;
  private lostPod: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; c: number; a: number }[] = [];
  private whaleT = -1; private whaleX = 26; private whaleS = 0; private whaleNext = 240;
  /** The friend swimming beside you, or null. */
  mate: Mate | null = null; private mateAt = new THREE.Vector3(1.6, 0, 0); private mateSide = 1; private lunge: { t: number; x: number; y: number; s: number } | null = null;
  /** On the friends page the friend swims up to the camera. */
  star = false; private starred = 0;
  private look: Biome | null = null; private stage: Stage | null = null; level: Level | null = null;
  private tunnel = new Tunnel(); private nets = new Nets(); private volts = new Volts(); private marks = new Marks(); private portal = new Portal(); private weather = new Weather();
  private dark = 0; private intro = 0; private outro = 0; private struck = 0; private sunk = 0; private o: Spot = { s: 0, x: 0, y: 0 }; private strikeIn = 2;
  private leaving = 0; private rideX = 0;
  private surfs = new Surfs(); private pours = new Pours(); private shock = new Shock(); private streams = new Streams(); private ride = 0; private surged = 0;
  /** Pieces of what a surge broke. */
  private debris: { m: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; w: number; k: number; t: number; c: readonly [number, number, number]; g: number }[] = [];
  private top = new Map<string, number>();
  /** Told when something great moves, so that it can be heard. */
  heard: (what: 'fall' | 'land' | 'wave' | 'grind' | 'whale', near: number) => void = () => undefined;
  private podShown = 1; private podPop = 0;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private V = new THREE.Vector3(); private DIR = new THREE.Vector3(); private Sc = new THREE.Vector3();
  private radius = new Map<string, number>();
  time = 0;
  calm = false; // reduced motion
  menuAngle = 0;

  constructor(readonly pipe: Pipeline, kit: Map<string, THREE.BufferGeometry>, private base: string) {
    for (const [name, [cap, look]] of Object.entries(MODELS)) { const b = new Batch(kit.get(name)!, cap, look); this.batches.set(name, b); this.scene.add(b.mesh); }
    for (const [name, cells] of Object.entries(FAR_TWIN)) { const [cap, look] = MODELS[name]!, b = new Batch(coarse(kit.get(name)!, cells), cap, { ...look, bump: look.bump ? look.bump * 0.5 : 0 }); this.batches.set(`${name}~`, b); this.scene.add(b.mesh); }
    for (const [name, g] of kit) { g.computeBoundingSphere(); this.radius.set(name, g.boundingSphere!.radius + g.boundingSphere!.center.length()); g.computeBoundingBox(); this.top.set(name, g.boundingBox!.max.y); }
    this.hero = new Hero(kit.get('kin')!); this.pod = new Pod(kit.get('kinlet')!, 24);
    this.bubbles = new THREE.InstancedMesh(kit.get('bubble')!, bubbleMaterial(), 16); this.bubbles.frustumCulled = false; this.bubbles.layers.set(LAYER.clear);
    this.shell = new THREE.InstancedMesh(kit.get('bubble')!, bubbleMaterial(), 1); this.shell.frustumCulled = false; this.shell.layers.set(LAYER.clear); this.shell.visible = false;
    this.scene.add(this.serpent.body, this.whirls.mesh, this.geysers.mesh, this.gate.group, this.shell);
    this.scene.add(this.tunnel.mesh, this.nets.mesh, this.volts.mesh, this.marks.mesh, this.portal.group, this.weather.mesh, this.surfs.mesh, this.pours.mesh, this.shock.mesh, this.streams.mesh);
    this.scene.add(this.hero.mesh, this.pod.mesh, this.ocean.surface, this.ocean.bed, this.ocean.sky, this.bubbles, this.particles.mesh, this.trails.mesh, this.splashes.mesh);
    this.scene.matrixWorldAutoUpdate = true;
  }

  // ---- assets
  async loadSky(id: string): Promise<THREE.Texture> {
    const have = this.skies.get(id); if (have) return have;
    this.loading.add(id);
    const t = await new THREE.TextureLoader().loadAsync(`${this.base}assets/sky/${id}.jpg`);
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    this.pipe.gl.initTexture(t); this.skies.set(id, t); return t;
  }
  async loadTextures(): Promise<void> {
    const L = new THREE.TextureLoader();
    const [c, w] = await Promise.all([L.loadAsync(`${this.base}assets/caustic.jpg`), L.loadAsync(`${this.base}assets/water.png`)]);
    for (const t of [c, w]) { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
    U.uCaus.value = c; U.uWater.value = w;
    // the surface library: a strip of square tiles becomes the layers of one array texture
    const strip = await new THREE.ImageLoader().loadAsync(`${this.base}assets/surface.webp`), n = strip.width, layers = Math.round(strip.height / n), g = Object.assign(document.createElement('canvas'), { width: n, height: strip.height }).getContext('2d', { willReadFrequently: true })!;
    g.drawImage(strip, 0, 0); const arr = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, n, strip.height).data.buffer), n, n, layers);
    arr.wrapS = arr.wrapT = THREE.RepeatWrapping; arr.minFilter = THREE.LinearMipmapLinearFilter; arr.magFilter = THREE.LinearFilter; arr.generateMipmaps = true; arr.anisotropy = 4; arr.needsUpdate = true; U.uSurface.value = arr;
  }

  /** Sets the scene for one level, or for the endless sea with null. */
  async set(level: Level | null, stage: Stage | null): Promise<void> {
    this.level = level; this.stage = stage; setPath({ much: (level?.bends ?? 0.8) * (this.calm ? 0.4 : 1), often: level?.quick ?? 1, seed: level?.id ?? 3 }); this.look = level ? LOOKS[level.look]! : null; this.reset(); this.dark = 0; this.portal.hide(); this.tunnel.mesh.visible = false;
    sea.swell = U.uSwell.value = level?.swell ?? 1; if (this.look?.cave) this.tunnel.dress(this.look.cave, this.look.fang === 'icefang' && this.look.id === 'icecave');
    if (this.look) await this.loadSky(this.look.sky ?? this.look.id);
  }
  /** Plays the opening shot: from in front of the kin, round to its tail. */
  open(): void { this.intro = this.calm ? 0.6 : 2; this.outro = 0; }
  /** Holds the opening shot while the player reads what the level asks for. */
  hold = false; private low = 0;
  private at(s: number): Biome { return this.look ?? BIOME_LIST[Math.floor(Math.max(0, s) / BIOME_LENGTH) % 4]!; }

  /** Blends lighting, water and sky between the themes around distance s. */
  private light(s: number): Biome {
    const i = Math.max(0, Math.floor(s / BIOME_LENGTH)), into = s - i * BIOME_LENGTH;
    const cur = BIOME_LIST[i % 4]!, nxt = BIOME_LIST[(i + 1) % 4]!, prev = BIOME_LIST[(i + 3) % 4]!;
    const W = 34; let a = this.look ?? cur, b = a, k = 0;
    if (this.look) { /* one place, one light */ } else if (into > BIOME_LENGTH - W) { a = cur; b = nxt; k = (into - BIOME_LENGTH + W) / (2 * W); } else if (into < W && i > 0) { a = prev; b = cur; k = 0.5 + into / (2 * W); }
    k = k * k * (3 - 2 * k);
    if (!this.look && into > BIOME_LENGTH * 0.35 && !this.loading.has(nxt.id)) void this.loadSky(nxt.id);
    const sa = this.skies.get(a.sky ?? a.id), sb = this.skies.get(b.sky ?? b.id);
    U.uSkyA.value = sa ?? sb ?? U.uSkyA.value; U.uSkyB.value = sb ?? U.uSkyA.value; U.uSkyMix.value = sb ? k : 0;
    const v3 = (u: THREE.Vector3, x: number[], y: number[], m = 1): void => { u.set(x[0]! + (y[0]! - x[0]!) * k, x[1]! + (y[1]! - x[1]!) * k, x[2]! + (y[2]! - x[2]!) * k).multiplyScalar(m); };
    const n = (x: number, y: number): number => x + (y - x) * k;
    v3(U.uSunCol.value, a.sunCol, b.sunCol); v3(U.uAmbT.value, a.ambT, b.ambT); v3(U.uAmbB.value, a.ambB, b.ambB); v3(U.uShallow.value, a.shallow, b.shallow); v3(U.uDeep.value, a.deep, b.deep); v3(U.uAbsorb.value, a.absorb, b.absorb); v3(U.uFoam.value, a.foam, b.foam); v3(U.uVeil.value, a.veil!, b.veil!); v3(U.uBelow.value, a.below!, b.below!); U.uMagma.value = THREE.MathUtils.lerp(a.magma ?? 0, b.magma ?? 0, k);
    U.uSun.value.copy(sunDir(a)).lerp(sunDir(b), k).applyAxisAngle(UP_Y, heading()).normalize(); U.uHazeD.value = n(a.haze, b.haze); U.uCausK.value = n(a.caus, b.caus); U.uDisc.value = n(a.disc, b.disc); this.pipe.fx.exposure = n(a.exposure, b.exposure);
    const bu = (this.ocean.bed.material as THREE.ShaderMaterial).uniforms, c1 = new THREE.Color(), c2 = new THREE.Color();
    c1.set(a.sand).lerp(c2.set(b.sand), k); (bu['uSand']!.value as THREE.Vector3).set(c1.r, c1.g, c1.b); c1.set(a.sand2).lerp(c2.set(b.sand2), k); (bu['uSand2']!.value as THREE.Vector3).set(c1.r, c1.g, c1.b);
    // under rock the daylight goes, and what is left comes from the walls
    let c = 0; for (const q of this.stage?.caves ?? []) c = Math.max(c, Math.min((s - q.from + 14) / 22, (q.to + 4 - s) / 16)); this.dark = Math.max(0, Math.min(1, c));
    if (this.dark > 0 && a.cave) { const l = a.cave.light, m = (v: number): number => 1 + (v - 1) * this.dark; U.uSunCol.value.multiplyScalar(m(0.42 * l)); U.uAmbT.value.multiplyScalar(m(0.95 * l)); U.uAmbB.value.multiplyScalar(m(1.05 * l)); U.uShallow.value.multiplyScalar(m(0.62 * l)); U.uDeep.value.multiplyScalar(m(0.7 * l)); U.uVeil.value.multiplyScalar(m(0.75 * l)); }
    return this.look ?? cur;
  }

  // ---- scenery, rebuilt only when a new chunk scrolls in
  private scatter(s: number): void {
    const key = `${Math.floor(s / CHUNK)}`; if (key === this.decorKey) return; this.decorKey = key;
    this.decor.length = 0; const b0 = this.at(s);
    const put = (list: Decor[], chunk: number, size: number, salt: number, b: Biome, far: boolean): void => {
      const r = new Rng(chunk * 7919 + salt);
      for (const d of list) {
        const n = Math.floor(d.n) + (r.next() < d.n % 1 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const side = r.chance(0.5) ? 1 : -1, q = r.next(), x = side * (d.x[0] + (d.x[1] - d.x[0]) * (far ? q : q ** 1.3)), z = -(chunk * size + r.next() * size), sc = r.range(d.s[0], d.s[1]);
          const surface = far || ['column', 'stack', 'stack2', 'berg', 'cspire', 'pile'].includes(d.m);
          if (surface && far && Math.abs(x) < 13) continue;
          const y = surface ? (sc - 1) * (d.m === 'spire' ? 2 : 0.4) : seabed(x, z) - 0.12 + (d.y ?? 0);
          this.E.set(surface ? 0 : r.range(-0.14, 0.14), r.next() * TAU, surface ? 0 : r.range(-0.14, 0.14)); this.Q.setFromEuler(this.E);
          const m = new THREE.Matrix4().compose(this.V.set(x, y, z), this.Q, this.Sc.set(sc, sc * r.range(0.9, 1.12), sc));
          const c = new THREE.Color(r.pick(d.c)); if (far) c.multiply(new THREE.Color(...b.rock));
          this.decor.push({ m: d.m, mat: m, c, g: (d.glow ?? 1) * b.glow });
        }
      }
    };
    const at = (c: number, size: number): Biome => this.at(c * size);
    for (let c = Math.floor((s - 14) / CHUNK); c <= Math.floor((s + 125) / CHUNK); c++) put(at(c, CHUNK).decor, c, CHUNK, 11, at(c, CHUNK), false);
    for (let c = Math.floor((s - 50) / FAR); c <= Math.floor((s + FAR_VIEW) / FAR); c++) put(at(c, FAR).far, c, FAR, 23, at(c, FAR), true);
    for (const q of this.stage?.caves ?? []) { // the hill the cave runs under
      const r = new Rng(Math.round(q.from)); if (q.from > s + 260 || q.to < s - 20) continue;
      for (let z = q.from + 5; z < q.to + 4; z += 6.5) for (const x of [-16.5, -6.5, 0, 6.5, 16.5]) { const sc = r.range(4.4, 6.4), up = z < q.from + 10 || z > q.to - 8 ? 0.75 : r.range(0.6, 1.5); this.decor.push({ m: 'boulder', mat: new THREE.Matrix4().compose(this.V.set(x + r.range(-1.5, 1.5), Math.abs(x) > 10 ? -2.6 : sc * up * 0.62 - 0.5, -z), this.Q.setFromEuler(this.E.set(0, r.next() * TAU, 0)), this.Sc.set(sc, sc * up * 0.8, sc)), c: new THREE.Color(...this.at(z).rock), g: 0 }); }
      for (const z of [q.from + 2, q.to - 2]) for (const x of [-14.5, 14.5]) for (let y = -14; y < 0; y += 5) this.decor.push({ m: 'boulder', mat: new THREE.Matrix4().compose(this.V.set(x + r.range(-0.8, 0.8), y, -z), this.Q.setFromEuler(this.E.set(r.next(), r.next() * TAU, 0)), this.Sc.setScalar(r.range(3.4, 4.6))), c: new THREE.Color(...this.at(z).rock), g: 0 });
    }
    for (const q of this.stage?.marks ?? []) if (q.s > s - 60 && q.s < s + FAR_VIEW) this.decor.push({ m: q.m, mat: new THREE.Matrix4().makeRotationY(q.turn).setPosition(q.x, q.y, -q.s), c: new THREE.Color(1, 1, 1), g: b0.glow });
    if (this.look) return;
    const half = BIOME_LENGTH / 2;
    for (let k = Math.max(1, Math.floor((s - 30) / half)); k * half < s + 340; k++) {
      const b = BIOME_LIST[Math.floor(k / 2) % 4]!, x = k % 2 ? Math.sin(k * 7) * 2 : 0;
      const m = new THREE.Matrix4().compose(this.V.set(x, 0, -k * half), this.Q.identity(), this.Sc.set(1.05, 1.05, 1.05));
      this.decor.push({ m: b.arch, mat: m, c: new THREE.Color(...b.rock), g: b.glow });
    }
  }

  private place(m: string, x: number, y: number, z: number, sc: number, rx: number, ry: number, rz: number, r = 1, g = 1, b = 1, w = 1): void {
    this.E.set(rx, ry, rz); this.Q.setFromEuler(this.E); this.batches.get(m)!.add(this.M.compose(this.V.set(x, y, z), this.Q, this.Sc.setScalar(sc)), r, g, b, w);
  }

  private items(list: Item[], s: number, t: number, run0: { x: number }): number {
    let nb = 0;
    for (const i of list) {
      if (i.s < s - 14) continue; if (i.s > s + NEAR_VIEW) break;
      if (i.kind === 'gate') continue;
      const pick = !HAZARDS.has(i.kind) && i.kind !== 'bell' && i.kind !== 'geyser' && i.kind !== 'chest';
      if (i.done && (pick || (i as Item & { gone?: boolean }).gone)) continue;
      const b = this.at(i.s), o = where(i, t, s, this.o), ix = o.x, y = o.y; let z = -i.s; const rise = Math.min(1, (s + NEAR_VIEW - i.s) / 24);
      const near = Math.abs(y) < 1.6 ? waveHeight(i.x, z, this.time) * (1 - Math.abs(y) / 1.6) : 0;
      switch (i.kind) {
        case 'pearl': this.place('pearl', i.x, y + near, z, 1.08 * this.clear(i.x, y, z) * rise * (1 + 0.08 * Math.sin(t * 5 + i.phase)), 0, t * 2 + i.phase, 0, ...(y < 0 ? [2.3, 0.98, 0.5] as const : [1.42, 0.92, 0.42] as const)); break;
        case 'ring': this.place('ring', i.x, y + near, z, rise * (1 + 0.04 * Math.sin(t * 4)), 0, 0, t * 0.9 + i.phase, 1.35, 1.1, 0.9, 1); break;
        case 'star': { if (i.shell) for (let k = 0; k < 17; k++) { // set in a geode: spikes all the way round it but for the side you see
            const v = 1 - (2 * (k + 0.5)) / 17, a = k * 2.4 + i.phase, h = Math.sqrt(1 - v * v); this.DIR.set(Math.cos(a) * h, v, Math.sin(a) * h); if (this.DIR.z > 0.5) continue; this.Q.setFromUnitVectors(UP_Y, this.DIR); const q = (0.72 + (k % 3) * 0.12) * rise * this.clear(i.x, y, z);
            this.batches.get('crystal')!.add(this.M.compose(this.V.set(i.x + this.DIR.x * 0.8, y + this.DIR.y * 0.8, z - 0.5 + this.DIR.z * 0.6), this.Q, this.Sc.setScalar(q)), 0.55, 1.05, 1.5, 2.2 + Math.sin(t * 4 + k)); }
          const p = 1 + 0.08 * Math.sin(t * 6 + i.phase); this.place('star', i.x, y, z, 1.15 * p * rise, 0, t * 2.4 + i.phase, 0.12, 1.4, 1.1, 0.8, 1); if (Math.random() < 0.25) this.particles.emit(P.star, i.x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 3, z, 0, 0, 0, 0.35, 0.6, 1, 0.85, 0.3); break; }
        case 'charge': this.place('charge', i.x, y + near, z, 1.12 * rise * (1 + 0.08 * Math.sin(t * 7 + i.phase)), 0, Math.sin(t * 2.6 + i.phase) * 0.9, 0, 1.2, 1.2, 1.2, 1.4); for (let q = 0; q < 2; q++) { const a = t * 3 + q * 3.1; this.volts.add(i.x + Math.cos(a) * 1.2, y + Math.sin(a) * 1.2, z, i.x - Math.sin(a) * 1.3, y + Math.cos(a) * 1.3, z, 0.35, i.id + q * 0.4, 1.2, 0.9, 0.25); } break;
        case 'whale': { // up from the deep on one side of you, down on the other
          const ds = i.s - s; if (ds > 92 || ds < -14) break; const u = Math.min(1, (92 - ds) / 100), sd = i.look < 0.5 ? 1 : -1, x = sd * (31 - 62 * u), h = -15 + 116 * u * (1 - u), wet = i as Item & { wet?: number }; this.place('whale', x, h, z - 5, 1.12, Math.atan2(116 * (1 - 2 * u), 62), (sd * Math.PI) / 2, Math.sin(u * 5) * 0.5, 1.15, 1.15, 1.2, b.glow);
          for (const [n, q] of [[1, 0.155], [2, 0.845]] as const) if (u > q && (wet.wet ?? 0) < n) { wet.wet = n; const at = sd * (31 - 62 * q); for (let k = 0; k < 4; k++) this.splashes.add(at + (k - 1.5) * 2.2, z - 5 + (k % 2) * 3, this.time, 3); this.ring(at, z - 5, 3); this.shake = Math.max(this.shake, 0.35); this.heard('whale', n); }
          if (h > 0) for (let k = 0; k < 3; k++) this.particles.emit(P.drop, x + (Math.random() - 0.5) * 12, h - 1.5, z - 5 + (Math.random() - 0.5) * 4, -sd * 4, -2, 0, 0.12 + Math.random() * 0.14, 1.1); break;
        }
        case 'ridge': this.place('ridge', 0, i.look * 0.5 - 0.3, z, 1, 0, i.look < 0.5 ? 0 : Math.PI, 0, b.rock[0], b.rock[1], b.rock[2], b.glow); break;
        case 'topple': {
          const ds = i.s - s, a = lean(ds), sd = Math.sign(i.x), m = b.topple ?? 'column', cut = i.half - this.top.get(m)!, was = i as Item & { wet?: number }, tipY = i.half * Math.cos(a);
          this.E.set(0, 0, a * sd + (a > 0 && a < 0.12 ? Math.sin(t * 40) * 0.012 : 0)); this.Q.setFromEuler(this.E); const dx = -Math.sin(a) * sd, dy = Math.cos(a);
          this.batches.get(m)!.add(this.M.compose(this.V.set(i.x + dx * cut, dy * cut, z), this.Q, this.Sc.setScalar(1)), b.rock[0] * 1.1, b.rock[1] * 1.1, b.rock[2] * 1.1, b.glow);
          if (!was.wet && a > 0.02) { was.wet = 1; this.heard('fall', ds); }
          if (a > 0.02 && a < 1.4) for (let k = 0; k < 2; k++) this.particles.emit(k ? P.mist : P.drop, i.x + dx * i.half * Math.random(), Math.max(0.3, dy * i.half * Math.random()), z + (Math.random() - 0.5) * 2, 0, k ? 1 : 3, 0, k ? 1.1 : 0.16, 0.8, k ? 0.8 : 1, k ? 0.75 : 1, k ? 0.7 : 1);
          if (was.wet === 1 && tipY < 2.2) { was.wet = 2; for (const q of [0.35, 0.65, 0.95]) this.splashes.add(i.x + dx * i.half * q, z, this.time, 1.6 + q); this.ring(i.x + dx * i.half * 0.7, z, 2.4); this.shake = Math.max(this.shake, 0.45); this.heard('land', ds); }
          break;
        }
        case 'press': {
          for (const k of [1, -1]) { this.E.set(0, 0, k > 0 ? 0 : Math.PI); this.Q.setFromEuler(this.E); this.batches.get('press')!.add(this.M.compose(this.V.set(0, y + k * i.half, z), this.Q, this.Sc.set(1.12, 1, 1)), 1.25, 1.18, 1.05, 1.5 + 0.7 * Math.sin(t * 5)); }
          for (const k of [-1, 1]) this.place('ridge', k * 12.4, -0.4, z - 0.6, 1, 0, Math.PI / 2, 0, b.rock[0], b.rock[1], b.rock[2], b.glow);
          if (i.s - s < 90 && Math.random() < 0.5) this.particles.emit(P.mist, (Math.random() - 0.5) * 14, y + (Math.random() < 0.5 ? 1 : -1) * (i.half + 0.3), z + 1, 0, -0.6, 0, 0.5, 0.9, 0.8, 0.7, 0.6); const was = i as Item & { wet?: number }; if (!was.wet && i.s - s < 60) { was.wet = 1; this.heard('grind', 60); } break;
        }
        case 'pour': { this.pours.add(i.x, z, i.half, i.y, 11.5, i.look * 9); this.place('arch', 0, -0.5, z, 1.02, 0, i.look < 0.5 ? 0 : Math.PI, 0, b.rock[0], b.rock[1], b.rock[2], b.glow); if (i.s - s < 110) { const x = i.x + (Math.random() * 2 - 1) * i.half; this.particles.emit(P.mist, x, 0.5, z + 1.4, (Math.random() - 0.5) * 2, 4 + Math.random() * 3, 0, 1.8, 1.1, 1.1, 0.7, 0.55); if (Math.random() < 0.6) this.particles.emit(P.spark, x, 0.4, z + 1.2, (Math.random() - 0.5) * 7, 5 + Math.random() * 7, 2, 0.2, 0.7, 1.6, 0.6, 0.12); if (Math.random() < 0.4) this.particles.emit(P.bubble, x, i.y * Math.random(), z + 1, 0, 2, 0, 0.16, 1); } break; }
        case 'surf': { const away = o.s - s; if (away > 240 || away < -30) break; this.surfs.add(-o.s, THREE.MathUtils.smoothstep(240 - away, 0, 150)); const was = i as Item & { wet?: number }; if (!was.wet && away < 130) { was.wet = 1; this.heard('wave', away); } if (away < 90) { for (let k = 0; k < 4; k++) this.particles.emit(k % 2 ? P.mist : P.drop, this.cam.position.x + (Math.random() - 0.5) * 34, 7.5 + Math.random() * 2, -o.s + 5 + Math.random() * 3, 0, 2, 16, k % 2 ? 1.6 : 0.16, 0.7, 1.1, 1.15, 1.2); this.shake = Math.max(this.shake, 0.28 * (1 - Math.abs(away) / 90)); } if (was.wet === 1 && away < 3) { was.wet = 2; this.wet = 1; this.shake = 0.8; for (let k = 0; k < 60; k++) this.particles.emit(P.bubble, run0.x + (Math.random() - 0.5) * 14, -0.6 - Math.random() * 3.4, z + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, -2, -6, 0.1 + Math.random() * 0.2, 0.9 + Math.random()); } break; }
        case 'whirl': this.whirls.add(i.x, y, z, 0.95 * rise, Math.min(1, (i.s - s + 2) / 5)); break;
        case 'geyser': this.geysers.add(i.x, z); if (i.s - s < 90 && Math.random() < 0.6) { const a = Math.random() * TAU; this.particles.emit(P.drop, i.x + Math.cos(a), 0.3 + Math.random() * 6, z + Math.sin(a), Math.cos(a) * 3, 6 + Math.random() * 7, Math.sin(a) * 3, 0.1 + Math.random() * 0.1, 1); this.particles.emit(P.mist, i.x + Math.cos(a) * 1.5, 0.5 + Math.random() * 2, z, Math.cos(a) * 3, 3, 0, 1.6, 0.9, 1, 0.9, 0.8); } break;
        case 'bell': { const q = this.lilies.find((l) => l.s === i.s), sq = q ? Math.exp(-q.t * 3) * Math.cos(q.t * 16) : 0; this.E.set(0, i.look * TAU + t * 0.2, 0); this.Q.setFromEuler(this.E); this.batches.get('lily')!.add(this.M.compose(this.V.set(i.x, waveHeight(i.x, z, this.time) * 0.6 + 0.12 - sq * 0.7, z), this.Q, this.Sc.set(1.05 + sq * 0.2, 1.25 - sq * 0.8, 1.05 + sq * 0.2).multiplyScalar(0.35 + 0.65 * this.clear(i.x, 0.8, z))), 1, 1, 1, 1 + Math.abs(sq) * 2); break; }
        case 'plate': this.place('plate', i.x, waveHeight(i.x, z, this.time) * 0.5 + 0.04, z, 1.05, Math.sin(t + i.phase) * 0.04, i.look * TAU, Math.cos(t * 0.8 + i.phase) * 0.04, 1, 1, 1, 1); break;
        case 'kin': {
          this.E.set(Math.sin(t * 2 + i.phase) * 0.3, Math.PI + Math.sin(t * 0.9 + i.phase) * 0.7, Math.sin(t * 1.4 + i.phase) * 0.3); this.Q.setFromEuler(this.E);
          this.pod.add(this.M.compose(this.V.set(i.x, y + near, z), this.Q, this.Sc.setScalar(0.62 * rise)), Math.floor(i.look * 12), t * 9 + i.phase, 0.7, 0, 0.25);
          if (nb < 16) this.bubbles.setMatrixAt(nb++, this.M.compose(this.V.set(i.x, y + near, z), this.Q.identity(), this.Sc.setScalar(1.3 * rise))); break;
        }
        case 'gift': {
          const m = `t${TOOLS[Math.floor(i.look * TOOLS.length)]!.id}`; this.place(m, i.x, y + near, z, 0.92 * rise * (1 + 0.06 * Math.sin(t * 5 + i.phase)), 0.1, Math.sin(t * 1.8 + i.phase) * 0.7, 0, 1.25, 1.25, 1.25, 1);
          if (nb < 16) this.bubbles.setMatrixAt(nb++, this.M.compose(this.V.set(i.x, y + near, z), this.Q.identity(), this.Sc.setScalar(1.5 * rise * (0.4 + 0.6 * this.clear(i.x, y, z))))); break;
        }
        case 'barrel': this.place('barrel', i.x, waveHeight(i.x, z, this.time) * 0.85 + 0.25 + 0.08 * Math.sin(t * 2 + i.phase), z, 1.12 * rise, Math.sin(t * 1.3 + i.phase) * 0.16, i.look * TAU, Math.cos(t * 1.1 + i.phase) * 0.16, 1.15, 1.15, 1.15, 1); break;
        case 'chest': {
          const open = i.done ? 1 : THREE.MathUtils.smoothstep(s + 24 - i.s, 0, 16), base = y - 1.05, k = 1.3, floor = seabed(i.x, z); this.Q.identity();
          this.batches.get('boulder')!.add(this.M.compose(this.V.set(i.x, (floor + base) / 2 - 0.25, z), this.Q, this.Sc.set(2, (base - floor + 0.4) / 2.12, 1.9)), b.rock[0], b.rock[1], b.rock[2], 0);
          this.place('chest', i.x, base, z, k * rise, 0, Math.PI, 0, 1.35, 1.1, 1, i.done ? 0.2 : 1.3); this.place('lid', i.x, base + 0.98 * k, z - 0.78 * k, k * rise, open * 1.95, Math.PI, 0, 1.35, 1.1, 1, 1);
          if (!i.done && open > 0.2 && Math.random() < 0.5) this.particles.emit(P.star, i.x + (Math.random() - 0.5) * 2.4, base + 1.4, z + (Math.random() - 0.5), 0, 2.5 + Math.random() * 2, 0, 0.45, 0.8, 1.3, 1, 0.4); break;
        }
        case 'manta': this.place('manta', i.x, waveHeight(i.x, z, this.time) * 0.6 + 0.35, z, 1.05 * rise, 0.05 * Math.sin(t * 2), 0, 0.08 * Math.sin(t * 1.4), 1.25, 1.25, 1.25, 1); if (Math.random() < 0.2) this.particles.emit(P.star, i.x + (Math.random() - 0.5) * 6, 1 + Math.random() * 1.6, z, 0, 0.6, 0, 0.5, 0.7, 0.5, 1.2, 1.1); break;
        case 'pillar': { const m = b.pillars[Math.floor(i.look * b.pillars.length)]!; const c = m === 'cspire' ? BABY_COLOURS[[0, 3, 5][Math.floor(i.look * 3)]!]! : null; this.place(m, i.x, 0, z, 1, 0, i.look * TAU, 0, c ? c.r : b.rock[0], c ? c.g : b.rock[1], c ? c.b : b.rock[2], b.glow); break; }
        case 'bar': this.place(b.bar, i.x, waveHeight(i.x, z, this.time) * 0.7, z, 1, Math.sin(t * 0.8 + i.phase) * 0.12, (i.look - 0.5) * 0.22, Math.sin(t * 1.1 + i.phase) * 0.05, b.rock[0], b.rock[1], b.rock[2], b.glow); break;
        case 'mine': this.place('urchin', ix, y, z, 0.98 * (1 + 0.05 * Math.sin(t * 6 + i.phase)), t * 0.6 + i.phase, t * 0.4, 0, 1, 1, 1, 1 + 0.6 * Math.sin(t * 6 + i.phase)); break;
        case 'swing': {
          const top = 13.8, dx = ix, dy = top - y - 1.6, L = Math.hypot(dx, dy), a = Math.atan2(dx, dy); this.place('gallows', 0, 0, z, 1, 0, 0, 0, b.rock[0], b.rock[1], b.rock[2], 1.2); this.place('anchor', ix, y, z, 1.02, 0, i.look * TAU + Math.sin(t) * 0.3, a * 0.8, 1.25, 1.2, 1.15, 1);
          for (let k = 0; k < L; k += 2) { const q = k / L; this.place('chain', ix * (1 - q), y + 1.6 + dy * q, z, 1, 0, 0, a, 1.15, 1.1, 1.05, 1); } break;
        }
        case 'arm': this.place('tentacle', ix, 0, z, 1, 0, Math.sin(t * 0.7 + i.phase) * 0.35, Math.sin(i.phase + (i.s - s) * i.rate!) * -0.06, 1.1, 1.1, 1.15, 1); break;
        case 'shark': if (o.s - s < 120 && o.s > s - 12) { z = -o.s; this.place('shark', ix, y, z, 1.08, Math.sin(t * 2 + i.phase) * 0.05, Math.PI + Math.sin(t * 3 + i.phase) * 0.12, Math.sin(t * 1.7 + i.phase) * 0.15, 1.1, 1.1, 1.2, 1); if (Math.random() < 0.3) this.particles.emit(P.bubble, ix, y, z - 2, 0, 0, 0, 0.08, 0.8); } break;
        case 'rock': {
          const ds = i.s - s, cave = this.stage!.roofAt(i.s) < 0, m = b.falls ?? 'cinder'; if (ds > 110) break; const hang = cave && ds * i.rate! > -1.4 - i.y;
          if (cave) { this.place('icefang', ix, Math.min(y, -1.3) - 1.2 + (hang ? Math.sin(t * 38) * 0.05 : 0), z, 1.02, 0, i.look * TAU, 0, 1, 1, 1, 1.4); if (!hang && Math.random() < 0.5) this.particles.emit(P.spark, ix + (Math.random() - 0.5), Math.min(y, -1) + 2, z, 0, 1, 0, 0.14, 0.5, 0.6, 0.9, 1.2); }
          else { this.place(m === 'icefang' ? 'berg' : m, ix, y, z, 1.06, t * 2.4 + i.phase, t * 1.7, i.phase, 1, 1, 1, 1.2); if (y > -9) for (let k = 0; k < 2; k++) this.particles.emit(k ? P.mist : P.spark, ix + (Math.random() - 0.5), y + 1.4 + k, z, (Math.random() - 0.5) * 2, 7, 0, k ? 1.3 : 0.32, k ? 0.8 : 0.6, 1.3, k ? 0.45 : 0.6, k ? 0.3 : 0.15); }
          if (ds < 80 && y > 0) this.marks.add(ix, 0.35 + near, z, 2.6, cave ? [0.4, 0.8, 1.2] : [1.5, 0.45, 0.10], Math.max(0, Math.min(1, y / 40)));
          if (y < 0.6 && y > -1.6 && !cave && !(i as Item & { wet?: boolean }).wet) { (i as Item & { wet?: boolean }).wet = true; this.splash(ix, z, 1.5, 6); this.shake = Math.max(this.shake, 0.3); } break;
        }
        case 'bolt': {
          const ds = i.s - s; if (ds > 100) break; const k = Math.min(1, (100 - ds) / 30); this.marks.add(ix, 0.3 + near, z, 2.7, [0.30 * k, 0.95 * k, 1.35 * k], 0.35 + 0.5 * Math.abs(Math.sin(t * 6 + i.phase))); if (ds > 72) break;
          for (let q = 0; q < 3; q++) { const fx = ix + (q - 1) * 0.7; this.volts.add(fx, -0.3, z, ix + Math.sin(i.phase + q) * 5, 38, z - 5, 1.7, i.id + q * 0.37, 0.35, 0.75, 1.5); for (let f = 0; f < 2; f++) this.volts.add(fx, 0.3, z, fx + (q - 1) * 1.3 + (f - 0.5) * 1.5, -2.6 - ((q + f) % 2) * 0.9, z + (f - 0.5) * 2, 0.75, -(i.id + q * 0.37 + f * 0.19) - 1, 0.35, 0.75, 1.5); } if (Math.random() < 0.4) this.particles.emit(P.spark, ix + (Math.random() - 0.5) * 2, 0.3, z, (Math.random() - 0.5) * 12, 4 + Math.random() * 8, 0, 0.2, 0.4, 0.6, 1, 1.5); break;
        }
        case 'arc': for (const k of [-1, 1]) this.place('crystal', k * (i.half + 1.4), y, z, 1.25, 0, i.look * TAU, k * 1.5, 0.35, 1.0, 1.4, 5); for (let q = 0; q < 3; q++) this.volts.add(-i.half - 1, y, z, i.half + 1, y, z, 0.42, i.id + q * 0.41, 0.25, 0.95, 1.5); if (Math.random() < 0.5) this.particles.emit(P.spark, (Math.random() * 2 - 1) * i.half, y, z, 0, (Math.random() - 0.5) * 8, 0, 0.16, 0.35, 0.5, 1.2, 1.6); break;
        case 'net': this.nets.add(z, i.x, i.y, i.r); for (const k of [-1, 1]) this.place('pile', k * 11.6, -2.5, z, 0.62, 0, k, 0, b.rock[0], b.rock[1], b.rock[2], 1); break;
        case 'fang': this.place(b.fang ?? 'fang', i.x, y, z, 1, 0, i.look * 40, i.look < 0.5 ? 0 : Math.PI, ...(b.id === 'hollow' ? [0.75, 0.55, 1.5] as const : b.fang === 'icefang' ? [1, 1, 1] as const : [1.05, 0.9, 0.85] as const), b.id === 'hollow' ? 2.6 : 1); break;
        case 'orb': { this.place('orb', i.x, y + near, z, 1.05 * rise * (1 + 0.1 * Math.sin(t * 6 + i.phase)), t * 1.7, t * 2.3 + i.phase, t, 1.2, 1.3, 1.3, 1.4); if (Math.random() < 0.3) this.particles.emit(P.star, i.x + (Math.random() - 0.5) * 2, y + (Math.random() - 0.5) * 2, z, 0, 0.5, 0, 0.35, 0.6, 0.5, 1.2, 1.1); break; }
        case 'jelly': { const c = BABY_COLOURS[[5, 3, 0, 11][Math.floor(i.look * 4)]!]!; this.place('jelly', i.x, y, z, 1.12, 0, i.look * TAU, Math.sin(t + i.phase) * 0.14, c.r, c.g, c.b, i.look); break; }
      }
    }
    return nb;
  }

  private life(s: number, t: number, b: Biome): void {
    for (let k = b.air === 'ash' || b.id === 'white' ? 5 : 0; k < 5; k++) { // schools of fish circling beside the lane
      const lap = Math.floor((s + 150 - k * 37) / 185), cs = lap * 185 + k * 37 + 10, r = new Rng(lap * 31 + k + (this.level?.id ?? 0) * 977), sx = (r.chance(0.5) ? 1 : -1) * r.range(6, 15), cy = r.range(-9.5, -3), n = 13 + Math.floor(r.next() * 8), c = BABY_COLOURS[Math.floor(r.next() * 12)]!, sp = r.range(0.5, 0.9) * (r.chance(0.5) ? 1 : -1);
      for (let i = 0; i < n; i++) { const a = t * sp + i * 0.31 + Math.sin(i * 7) * 0.2, R = 2.6 + (i % 4) * 0.8; this.place('fish', sx + Math.cos(a) * R, cy + Math.sin(i * 3.1 + t) * 0.7 + (i % 3) * 0.5, -cs + Math.sin(a) * R * 1.7, 0.75 + (i % 5) * 0.1, 0, Math.atan2(Math.sin(a) * sp, -1.7 * Math.cos(a) * sp), 0, c.r * 1.2, c.g * 1.2, c.b * 1.2, (i * 0.137) % 1); }
    }
    if (this.look ? ['lagoon', 'gold', 'dusk', 'fog', 'kelp', 'wreck'].includes(b.id) : b.id !== 'glow') for (let i = 0; i < 9; i++) { const a = t * 0.24 + i * 0.7; this.place('gull', 13 * Math.sin(a) + (i % 3) * 3 - 4, 11 + (i % 4) * 1.8 + Math.sin(a * 2), -s - 48 - 16 * Math.cos(a) - (i % 2) * 6, 0.9, 0.08, Math.atan2(-13 * Math.cos(a), -16 * Math.sin(a)), Math.sin(a) * 0.4, 1, 1, 1, i / 9); }
    if (b.giant && this.dark < 0.5) { // something vast going the same way, at the edge of sight
      const lap = Math.floor((s + 40) / 210), r = new Rng(lap * 53 + (this.level?.id ?? 0) * 17), sd = r.chance(0.5) ? 1 : -1, k = (s + 40 - lap * 210) / 210, x = sd * (21 + 5 * Math.sin(t * 0.13 + lap)), y = -6.5 + 1.6 * Math.sin(t * 0.3 + lap); if (r.chance(0.8)) this.place(b.giant, x, y, -s - 58 + 66 * k, b.giant === 'whale' ? 1.25 : b.giant === 'manta' ? 1.9 : 1.7, 0.08 * Math.cos(t * 0.3), sd * 0.12, sd * 0.1, 0.8, 0.8, 0.85, b.glow * 0.6);
    }
    // now and then a whale breaches beside you
    if (this.dark === 0 && !['ash', 'erupt', 'storm', 'white'].includes(b.id) && s > this.whaleNext && this.whaleT < 0) { this.whaleT = 0; this.whaleNext = s + 560; this.whaleX = -this.whaleX; this.whaleS = s + 74; }
  }

  // ---- events from the game
  on(e: GameEvent, run: Run): void {
    const p = this.particles, R = Math.random, z = 's' in e ? -e.s : 0;
    const burst = (n: number, x: number, y: number, zz: number, v: number, kind: P, c: THREE.Color | null, size = 0.13, span = 0.7): void => { for (let i = 0; i < n; i++) { const a = R() * TAU, q = Math.acos(2 * R() - 1), w = v * (0.4 + 0.6 * R()), k = c ?? BABY_COLOURS[(R() * 12) | 0]!; p.emit(kind, x, y, zz, Math.sin(q) * Math.cos(a) * w, Math.cos(q) * w, Math.sin(q) * Math.sin(a) * w - 12, size * (0.6 + R()), span * (0.6 + 0.6 * R()), k.r, k.g, k.b); } };
    switch (e.type) {
      case 'pearl': { const c = new THREE.Color().setHSL((0.12 + e.chain * 0.018) % 1, 1, 0.65); burst(4, e.x, e.y, z, 3.5, P.spark, c, 0.13, 0.42); p.emit(P.star, e.x, e.y, z, 0, 1, -18, 0.55, 0.38, c.r, c.g, c.b); break; }
      case 'ring': burst(26, e.x, e.y, z, 8, P.spark, new THREE.Color('#ffd23f'), 0.17, 0.7); burst(6, e.x, e.y, z, 5, P.star, new THREE.Color('#8ffff0'), 0.6, 0.6); this.punch = Math.max(this.punch, 0.6); if (e.y > 1.5) this.twirl(1); break;
      case 'rescue': burst(16, e.x, e.y, z, 5, P.spark, null, 0.16, 0.8); burst(10, e.x, e.y, z, 4, P.star, null, 0.6, 0.8); if (e.y < 0) burst(14, e.x, e.y, z, 4, P.bubble, null, 0.14, 1.4); this.podPop = 1; break;
      case 'star': burst(26, e.x, e.y, z - 3, 9, P.spark, new THREE.Color('#ffc21f'), 0.17, 0.7); burst(5, e.x, e.y, z - 5, 7, P.star, new THREE.Color('#ffe27a'), 0.6, 0.6); this.punch = 1; this.flash = 0.25; break;
      case 'gift': { const c = new THREE.Color(toolInfo(e.tool).colour); burst(20, e.x, e.y, z, 6, P.bubble, null, 0.16, 0.9); burst(18, e.x, e.y, z, 8, P.spark, c, 0.18, 0.6); burst(4, e.x, e.y, z, 4, P.star, c, 0.7, 0.6); this.punch = Math.max(this.punch, 0.4); break; }
      case 'barrel': for (let i = 0; i < 20; i++) { const a = R() * TAU, v = 3 + R() * 7; p.emit(P.drop, e.x, 0.4 + R(), z, Math.cos(a) * v, 4 + R() * 8, Math.sin(a) * v - 13, 0.14 + R() * 0.16, 0.9, 1.6, 0.75, 0.3); } burst(16, e.x, 0.8, z, 9, P.spark, new THREE.Color('#ffe27a'), 0.24, 0.8); this.ring(e.x, z, 0.8); this.shake = Math.max(this.shake, 0.22); this.punch = Math.max(this.punch, 0.35); break;
      case 'chest': burst(46, e.x, e.y + 0.8, z, 12, P.spark, new THREE.Color('#ffc21f'), 0.3, 1.1); burst(10, e.x, e.y + 0.8, z, 8, P.star, new THREE.Color('#fff0a0'), 0.9, 0.9); burst(20, e.x, e.y, z, 5, P.bubble, null, 0.18, 1.5); this.punch = 1; this.flash = 0.35; break;
      case 'manta': this.splash(e.x, z, 1.3, 22); this.punch = 1; burst(20, e.x, 1, z, 8, P.star, new THREE.Color('#5dffef'), 0.6, 0.8); this.rideX = run.body.x; break;
      case 'dismount': this.leaving = 0.001; this.tumble(1); this.punch = 0.8; break;
      case 'use': {
        const c = new THREE.Color(toolInfo(e.tool).colour); burst(40, e.x, e.y, z, 13, P.spark, c, 0.24, 0.8); this.punch = 1;
        if (e.tool === 'storm') { this.flash = 1; this.shake = 0.8; } else if (e.tool === 'dash') { this.twirl(1); this.shake = Math.max(this.shake, 0.4); } else if (e.tool === 'bubble') this.shellPop = 1; break;
      }
      case 'mate': this.lunge = { t: 0, x: e.x, y: e.y, s: e.s }; break;
      case 'jump': if (e.y < -0.6) burst(16, e.x, e.y, z, 5, P.bubble, null, 0.14, 0.9); this.punch = Math.max(this.punch, 0.25); break;
      case 'spent': break;
      case 'whirl': burst(7, e.x, e.y, z, 6, P.spark, new THREE.Color('#7dfff2'), 0.13, 0.5); this.punch = Math.max(this.punch, 0.35); break;
      case 'flow': { const a = R() * TAU, u = Math.min(1, e.n / 14); for (let i = 0; i < 2; i++) { const q = a + i * Math.PI; p.emit(i ? P.star : P.spark, run.body.x + Math.cos(q) * 1.25, run.body.y + Math.sin(q) * 1.25, z - 2, -Math.sin(q) * 5, Math.cos(q) * 5, -18, i ? 0.42 : 0.17, 0.5, 0.6 + 1.1 * u, 1.5 - 0.3 * u, 1.6 - 1.1 * u); } this.punch = Math.max(this.punch, 0.12 + 0.16 * u); break; }
      case 'ride': if (e.clean) { this.flash = 0.22; this.punch = 1; this.twirl(1); burst(36, e.x, e.y, z, 11, P.spark, new THREE.Color('#ffd86a'), 0.22, 0.8); burst(9, e.x, e.y, z, 7, P.star, new THREE.Color('#fff0a0'), 0.85, 0.8); } else burst(12, e.x, e.y, z, 7, P.star, new THREE.Color('#8ffff0'), 0.6, 0.6); break;
      case 'geyser': this.splash(e.x, z, 1.5, 24); this.punch = 1; this.shake = Math.max(this.shake, 0.4); this.twirl(1); burst(22, e.x, 1, z, 8, P.mist, new THREE.Color('#ffe2c8'), 1.5, 0.9); break;
      case 'bell': this.lilies.push({ x: e.x, s: e.s, t: 0 }); this.ring(e.x, z, 1.3); burst(26, e.x, 0.8, z, 8, P.spark, new THREE.Color('#ffb0e8'), 0.17, 0.8); burst(6, e.x, 1, z, 5, P.star, new THREE.Color('#ffe45c'), 0.7, 0.7); this.punch = 0.7; this.tumble(1); break;
      case 'plate': for (let i = 0; i < 26; i++) { const a = R() * TAU, v = 3 + R() * 9; p.emit(P.drop, e.x + Math.cos(a) * 1.4 * R(), 0.2, z + Math.sin(a) * 1.4, Math.cos(a) * v, 5 + R() * 9, Math.sin(a) * v - 14, 0.12 + R() * 0.16, 1, 1.5, 1.8, 2); } burst(14, e.x, 0.3, z, 8, P.star, new THREE.Color('#bff4ff'), 0.6, 0.6); this.ring(e.x, z, 1.2); this.shake = Math.max(this.shake, 0.3); this.punch = Math.max(this.punch, 0.6); break;
      case 'trick': if (e.kind === 'up') { this.tumble(1); burst(14, run.body.x, run.body.y - 0.6, -run.body.s, 5, P.star, null, 0.5, 0.5); this.punch = Math.max(this.punch, 0.4); } else { this.twirl(e.kind === 'left' ? 1 : -1); burst(8, run.body.x, run.body.y, -run.body.s, 6, P.spark, null, 0.14, 0.5); } break;
      case 'boon': { const c = new THREE.Color(boonInfo(e.boon).colour); this.flash = 0.55; this.punch = 1; for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU, v = i % 2 ? 13 : 9; p.emit(P.spark, run.body.x + Math.cos(a), run.body.y + Math.sin(a), z, Math.cos(a) * v, Math.sin(a) * v, -10, 0.24, 0.8, c.r * 1.4, c.g * 1.4, c.b * 1.4); } for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; p.emit(P.star, run.body.x + Math.cos(a) * 2.4, run.body.y + Math.sin(a) * 2.4, z - 4, Math.cos(a) * 5, Math.sin(a) * 5, -12, 0.8, 0.8, 1, 1, 0.9); } this.twirl(1); break; }
      case 'shield': this.shellPop = 1; this.shake = 0.6; burst(36, e.x, e.y, z, 9, P.bubble, null, 0.2, 1.1); burst(18, e.x, e.y, z, 10, P.spark, new THREE.Color('#5ff0d0'), 0.2, 0.7); break;
      case 'coil': this.serpent.begin(e.coil, run.body.s); this.shake = Math.max(this.shake, 0.7); break;
      case 'coilEnd': if (e.bond) { this.flash = 0.8; burst(70, run.body.x, run.body.y, -run.body.s - 5, 14, P.star, null, 1, 1.2); } break;
      case 'near': burst(8, (e.x + run.body.x) / 2, run.body.y, z, 5, P.spark, new THREE.Color('#ffffff'), 0.11, 0.4); this.punch = Math.max(this.punch, 0.25); break;
      case 'surge': this.punch = 1; this.shake = Math.max(this.shake, 0.3); this.twirl(1); burst(26, e.x, e.y, z, 9, P.spark, new THREE.Color('#ffd86a'), 0.2, 0.5); if (e.y < 0) burst(22, e.x, e.y, z, 7, P.bubble, null, 0.16, 1); else this.ring(e.x, z, 0.9); break;
      case 'charge': burst(24, e.x, e.y, z, 9, P.spark, new THREE.Color('#fff27a'), 0.2, 0.6); burst(5, e.x, e.y, z, 6, P.star, new THREE.Color('#fff6b0'), 0.8, 0.6); this.punch = Math.max(this.punch, 0.6); break;
      case 'full': burst(10, run.body.x, run.body.y, z || -run.body.s, 6, P.star, new THREE.Color('#fff27a'), 0.5, 0.5); break;
      case 'clink': burst(12, e.x, e.y, z, 5, P.spark, new THREE.Color('#bff4ff'), 0.13, 0.5); this.shake = Math.max(this.shake, 0.2); break;
      case 'finale': this.flash = 0.25; this.shake = Math.max(this.shake, 0.55); break;
      case 'smash': (e.item as Item & { gone?: boolean }).gone = true; this.burstOf(e.item.kind, ['pillar', 'topple', 'press', 'ridge', 'fang'].includes(e.item.kind) ? run.body.x : e.x, ['pillar', 'topple', 'press', 'ridge', 'fang'].includes(e.item.kind) ? run.body.y : e.y, e.s); burst(30, e.x, e.item.kind === 'pillar' ? run.body.y : e.y, z, 12, P.spark, null, 0.24, 0.9); burst(8, e.x, run.body.y, z, 7, P.star, null, 0.8, 0.7); burst(10, e.x, run.body.y, z, 9, P.mist, new THREE.Color('#ffe9d0'), 0.9, 0.7); this.shake = Math.max(this.shake, 0.35); this.punch = 0.7; break;
      case 'hit': {
        this.hurt = 1; this.shake = 1; this.flash = 0.5; burst(22, run.body.x, run.body.y, z, 9, P.spark, new THREE.Color('#ff5a5a'), 0.2, 0.7);
        for (let i = 0; i < Math.min(e.lost, this.podShown); i++) { const h = this.follower(this.podShown - 1 - i); if (h) this.lostPod.push({ x: h.x, y: h.y, z: -h.s, vx: (i % 2 ? 1 : -1) * (7 + R() * 6), vy: 7 + R() * 5, vz: -14, t: 0, c: this.podShown - 1 - i, a: R() * 6 }); }
        break;
      }
      case 'perfect': this.punch = 1; this.ring(run.body.x, -run.body.s, 1.5); burst(18, run.body.x, 0.2, -run.body.s, 9, P.spark, new THREE.Color('#7dfff2'), 0.17, 0.6); break;
      case 'out': this.splash(run.body.x, -run.body.s, Math.min(1.35, e.vy / 13), 24); break;
      case 'in': this.splash(run.body.x, -run.body.s, Math.min(1.6, -e.vy / 12), 24); for (let i = 0; i < 26; i++) p.emit(P.bubble, run.body.x + (R() - 0.5) * 1.3, -0.4 - R() * 1.4, -run.body.s - R() * 2, (R() - 0.5) * 4, -4 * R(), -16 * R(), 0.06 + R() * 0.13, 0.8 + R()); break;
      case 'rush': this.flash = 0.7; this.punch = 1; this.twirl(1); break;
      case 'biome': this.flash = 0.8; burst(40, run.body.x, run.body.y + 1, -run.body.s - 6, 12, P.star, null, 0.7, 1); break;
      case 'prize': burst(34, e.x, e.y, z - 3, 10, P.spark, new THREE.Color('#ffc21f'), 0.2, 0.9); burst(9, e.x, e.y, z - 5, 8, P.star, new THREE.Color('#ffe27a'), 0.9, 0.9); this.punch = 1; this.flash = 0.4; this.twirl(1); break;
      case 'orb': burst(24, e.x, e.y, z, 9, P.spark, new THREE.Color('#5dffe8'), 0.2, 0.7); burst(6, e.x, e.y, z, 6, P.star, new THREE.Color('#c8fff6'), 0.8, 0.7); this.punch = Math.max(this.punch, 0.7); break;
      case 'strike': this.struck = 1; this.flash = 0.7; this.shake = 0.9; break;
      case 'goal': this.flash = 0.35; this.punch = 0.8; burst(40, run.body.x, run.body.y, -run.body.s - 6, 11, P.star, new THREE.Color('#ffe27a'), 0.8, 1); break;
      case 'won': this.flash = 1; this.outro = 0.001; this.punch = 1; for (let k = 0; k < 4; k++) burst(38, (k - 1.5) * 5, 3 + (k % 2) * 4, -run.body.s - 10 - k * 3, 15, P.spark, null, 0.3, 1.5); burst(26, run.body.x, 4, -run.body.s - 8, 14, P.star, null, 1.2, 1.5); this.twirl(1); break;
      case 'lost': break;
      case 'over': case 'rushEnd': break;
    }
  }
  private twirl(n: number): void { if (this.spin === 0) { this.spin = TAU * n; this.spinRate = this.spin / 0.5; } }
  private tumble(n: number): void { if (this.flip === 0) { this.flip = TAU * n; this.flipRate = this.flip / 0.6; } }
  private ring(x: number, z: number, k: number): void { U.uRing.value[this.ringNext]!.set(x, z, this.time, k); this.ringNext = (this.ringNext + 1) % 8; }
  private splash(x: number, z: number, k: number, speed: number): void {
    if (k < 0.2) return; const R = Math.random; this.ring(x, z, k); if (k > 0.35) this.splashes.add(x, z, this.time, Math.min(k, 1) * 0.8);
    for (let i = 0; i < 46 * k; i++) { const a = R() * TAU, v = 1.5 + 4.5 * R(); this.particles.emit(P.drop, x + Math.cos(a) * 0.5, 0.1, z + Math.sin(a) * 0.5, Math.cos(a) * v, (3 + 8 * R()) * k, Math.sin(a) * v - speed * 0.45 * R(), 0.05 + 0.09 * R(), 0.7 + 0.5 * R()); }
    for (let i = 0; i < 4 * k; i++) this.particles.emit(P.mist, x + (R() - 0.5) * 2, 0.4 + R(), z - R() * 3, (R() - 0.5) * 3, 2 * k, -8 * R(), 0.9 + k, 0.8);
  }

  /** Things about to hit the lens shrink away, so the way ahead is never blocked. */
  private clear(x: number, y: number, z: number): number { const c = this.cam.position, d = Math.hypot(x - c.x, y - c.y, z - c.z); return THREE.MathUtils.smoothstep(d, 1.6, 5); }
  private paceNow = 20; private bank = 0;
  private follower(i: number): { x: number; y: number; s: number; vx: number; vy: number } | null {
    const rank = Math.floor(i / 2), lag = (2.1 + rank * 0.5) / Math.max(12, this.paceNow); const now = this.hist[0]; if (!now) return null; const want = now.t - lag;
    for (let k = 1; k < this.hist.length; k++) { const a = this.hist[k]!, b = this.hist[k - 1]!; if (a.t <= want) { const q = (want - a.t) / Math.max(1e-5, b.t - a.t), l = (u: number, v: number): number => u + (v - u) * q; const row = (i % 2 ? 1 : -1) * (1.05 + rank * 0.40); return { x: l(a.x, b.x) + row, y: l(a.y, b.y) + Math.sin(this.time * 3 + i * 2) * 0.13, s: l(a.s, b.s), vx: l(a.vx, b.vx), vy: l(a.vy, b.vy) }; } }
    return null;
  }
  wear(s: Skin): void { this.hero.wear(s); }
  reset(): void { this.hist.length = 0; this.decorKey = ''; this.camY = 2.2; this.side = 1; this.lostPod.length = 0; this.trails.reset(); this.particles.clear(); this.whaleT = -1; this.whaleNext = 240; this.hurt = this.flash = this.shake = this.spin = this.gold = this.wet = this.flip = this.burn = this.shellPop = this.leaving = 0; this.lunge = null; this.podShown = 1; this.debris.length = 0; this.surged = 0; this.serpent.stop(); this.gate.hide(); this.lilies.length = 0; this.outro = this.struck = this.sunk = 0; }

  /** Advances visuals and draws a frame. `run` is null on the menu. */
  frame(pose: Pose, run: Run | null, dt: number, aspect: number, dead = 0): void {
    this.time += dt; const t = run ? run.time : this.time; U.uTime.value = this.time;
    const s = pose.s, rush = run ? run.rush > 0 : false;
    followPath(s); const b = this.light(s); this.scatter(s);
    // hero
    const wy = waveHeight(pose.x, -s, this.time) * Math.exp(-Math.abs(pose.y) * 0.7), hy = pose.y + wy;
    const under = pose.y < 0;
    this.phase += dt * (under ? 8 + Math.abs(pose.vy) * 0.42 : 4.5) * (rush ? 1.4 : 1);
    this.pitch = ease(this.pitch, Math.atan2(pose.vy, Math.max(12, pose.speed) * 0.92), 14, dt); this.roll = ease(this.roll, THREE.MathUtils.clamp(-pose.vx * 0.055, -1, 1), 9, dt); this.yaw = ease(this.yaw, THREE.MathUtils.clamp(-pose.vx * 0.032, -0.6, 0.6), 10, dt); this.bend = ease(this.bend, THREE.MathUtils.clamp(pose.vx * 0.09, -1.2, 1.2), 7, dt);
    this.finSpread = ease(this.finSpread, pose.air ? 0.34 : pose.vy < -4 ? -0.5 : 0, 8, dt); this.gold = ease(this.gold, rush ? 1 : 0, 6, dt); this.hurt = Math.max(0, this.hurt - dt * 2.2);
    const wind = (a: number, rate: number): number => { const q = a - rate * dt; return q * rate <= 0 ? 0 : q; }; this.spin = wind(this.spin, this.spinRate); this.flip = wind(this.flip, this.flipRate);
    const whirl = (a: number): number => { const k = Math.abs(a) / TAU; return Math.sign(a) * TAU * k * k * (3 - 2 * k); };
    const h = this.hero.mesh; h.position.set(pose.x, hy, -s); h.rotation.set(this.pitch - whirl(this.flip), this.yaw, this.roll + whirl(this.spin), 'YXZ'); h.scale.setScalar(1.02);
    if (dead > 0) { h.rotation.z += dead * 5; h.position.y -= dead * dead * 1.5; }
    (this.hero.u['uAnim']!.value as THREE.Vector4).set(this.phase, pose.air ? 0.5 : 1, this.bend, this.finSpread);
    this.blink -= dt; if (this.blink < -0.14) this.blink = 1.5 + Math.random() * 3; this.hero.u['uBlink']!.value = this.blink < 0 ? 1 : 0;
    const safe = run ? run.safe : 0; this.hero.u['uFlash']!.value = this.hurt * 0.55; this.hero.u['uGold']!.value = Math.max(this.gold, this.burn); h.visible = !(safe > 0 && !rush && !dead && Math.sin(this.time * 34) > 0.55); U.uHero.value.copy(h.position); U.uRush.value = this.gold;
    this.hist.unshift({ x: pose.x, y: hy, s, vx: pose.vx, vy: pose.vy, t: this.time }); while (this.hist.length > 240 || (this.hist.length > 2 && this.hist[0]!.t - this.hist[this.hist.length - 1]!.t > 2.2)) this.hist.pop();
    // pod
    this.pod.begin(); this.pod.u['uGold']!.value = this.gold; this.podShown = run ? run.pod : 3; this.podPop = Math.max(0, this.podPop - dt * 2.2);
    for (let i = 0; i < this.podShown; i++) { const f = this.follower(i); if (!f) break; const pop = i === this.podShown - 1 ? 1 + Math.sin(this.podPop * Math.PI) * 0.8 : 1; this.E.set(Math.atan2(f.vy, Math.max(12, pose.speed) * 0.92), THREE.MathUtils.clamp(-f.vx * 0.03, -0.5, 0.5), THREE.MathUtils.clamp(-f.vx * 0.05, -0.9, 0.9) + whirl(this.spin)); this.Q.setFromEuler(this.E); this.pod.add(this.M.compose(this.V.set(f.x, f.y, -f.s), this.Q, this.Sc.setScalar(0.37 * pop * (run ? 0.55 + 0.45 * this.clear(f.x, f.y, -f.s) : 1))), i, this.phase * 1.25 + i * 1.7, 1, 0, f.y > 0 ? 0.3 : 0); }
    for (const l of this.lostPod) { l.t += dt; l.vy -= 18 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; this.E.set(l.t * 7 + l.a, l.a, l.t * 5); this.Q.setFromEuler(this.E); this.pod.add(this.M.compose(this.V.set(l.x, l.y, l.z), this.Q, this.Sc.setScalar(0.4 * Math.max(0, 1 - l.t / 1.5) * this.clear(l.x, l.y, l.z))), l.c, l.t * 20, 1, 0, 0.4); } this.lostPod = this.lostPod.filter((l) => l.t < 1.5);
    // world
    for (const x of this.batches.values()) x.begin();
    // only what the lens can see (shadow casters get extra room), cheaper twins further out, and coral grows in instead of popping
    const seaDecor = this.pipe.quality.ratio < 1 ? 58 : 84, nearK = this.pipe.quality.ratio < 1 ? 0.6 : 1, vm = this.cam.matrixWorldInverse, ty = Math.tan((this.cam.fov * Math.PI) / 360) * 1.06, tx = ty * this.cam.aspect;
    for (const d of this.decor) {
      const e = d.mat.elements, r = this.radius.get(d.m)! * Math.hypot(e[4]!, e[5]!, e[6]!), p = this.V.set(e[12]! + aside(e[14]!), e[13]!, e[14]!).applyMatrix4(vm), far = -p.z, room = r + (MODELS[d.m]![1].shadow ? 9 : 1);
      if (far < -room || Math.abs(p.x) > Math.max(far, 0) * tx + room * 1.25 || Math.abs(p.y) > Math.max(far, 0) * ty + room * 1.4) continue;
      const small = MODELS[d.m]![1].anim === 'plant' || e[13]! < -5; let m = d.mat;
      if (small && far > seaDecor - 14) { if (far > seaDecor) continue; m = this.M.copy(d.mat).scale(this.Sc.setScalar((seaDecor - far) / 14)); }
      const twin = FAR_TWIN[d.m] && far - r * 0.5 > (small ? 24 : d.m === 'island' || d.m === 'bigberg' ? 80 : 45) * nearK;
      this.batches.get(twin ? `${d.m}~` : d.m)!.add(m, d.c.r, d.c.g, d.c.b, d.g);
    }
    this.whirls.begin(); this.geysers.begin(); this.nets.begin(); this.volts.begin(); this.marks.begin(); this.surfs.begin(); this.pours.begin(); for (const l of this.lilies) l.t += dt; this.lilies = this.lilies.filter((l) => l.t < 2);
    const nb = run ? this.items(run.course.items, s, t, pose) : 0; this.bubbles.count = nb; this.bubbles.visible = nb > 0; this.bubbles.instanceMatrix.needsUpdate = true;
    this.ride = ease(this.ride, run && run.flowT > 0 ? 1 : 0, 7, dt); this.streams.update(run?.course.items ?? [], s, this.ride);
    this.voyage(pose, run, dt); this.whirls.end(); this.geysers.end(); this.nets.end(); this.volts.end(); this.marks.end(); this.surfs.end(); this.pours.end(); this.shatter(dt, s);
    if (this.serpent.active) { this.serpent.update(s, pose.speed, !run || !run.coil, this.time, dt); if (this.serpent.active) this.batches.get('serpent')!.add(this.serpent.pose, 1, 1, 1, 1); }
    const door = run?.gate; if (door && run) this.gate.show(run.offers(door), door.s, Run.lane(pose.x), pose.y, door.s - s, dt); else this.gate.hide();
    this.shellPop = Math.max(0, this.shellPop - dt * 2.5); const shells = run ? run.shells : 0; this.shell.visible = !dead && (shells > 0 || (!!run && run.on.bubble > (Math.sin(this.time * 20) > 0 ? 1.6 : 0)) || this.shellPop > 0); if (this.shell.visible) this.shell.setMatrixAt(0, this.M.compose(this.V.set(pose.x, hy, -s), this.Q.identity(), this.Sc.setScalar(1.55 + this.shellPop * 2.2 + 0.05 * Math.sin(this.time * 5)))), (this.shell.instanceMatrix.needsUpdate = true);
    this.burn = ease(this.burn, run && (run.comet || run.on.dash > 0 || run.surging > 0) ? 1 : 0, 9, dt); this.surged = ease(this.surged, run && (run.surging > 0 || run.on.dash > 0) ? 1 : 0, run && run.surging > 0 ? 26 : 7, dt); this.shock.show(dead ? 0 : this.surged); this.shock.mesh.position.set(pose.x, hy, -s); this.shock.mesh.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); if (this.burn > 0.3 && Math.random() < dt * 90) this.particles.emit(P.spark, pose.x + (Math.random() - 0.5) * 1.2, hy + (Math.random() - 0.5) * 1.2, -s + 1, (Math.random() - 0.5) * 3, Math.random() * 3, 4, 0.34, 0.5, 1, 0.45 + Math.random() * 0.4, Math.random() * 0.8);
    this.life(s, this.time, b);
    if (this.whaleT >= 0) { const d = 4.6, k = (this.whaleT += dt) / d, z = -(this.whaleS + this.whaleT * 13), y = -13 + 50 * k * (1 - k) * 1.72; const vy = (50 * 1.72 * (1 - 2 * k)) / d; const was = this.whaleT - dt; const yw = -13 + 50 * (was / d) * (1 - was / d) * 1.72; if ((yw < 0) !== (y < 0)) { for (let i = 0; i < 4; i++) this.splashes.add(this.whaleX + (i - 1.5) * 2.4, z + (i % 2) * 3, this.time, 3.2); this.ring(this.whaleX, z, 3); } this.place('whale', this.whaleX, y, z, 1.15, Math.atan2(vy, 13) * 0.8, this.whaleX > 0 ? 0.35 : -0.35, k * 1.4 * Math.sign(this.whaleX), 1, 1, 1, b.glow); if (k >= 1) this.whaleT = -1; }
    this.friends(pose, hy, run, dt, dead);
    for (const x of this.batches.values()) x.end(); this.pod.end();
    // ribbons
    this.trailT += dt; if (this.trailT > 1 / 60) { this.trailT = 0; h.updateMatrixWorld(); const heads = [-1, 1, 0].map((k) => new THREE.Vector3(k * 1.55, 0.05 + (k ? this.finSpread * 0.35 : 0), k ? 0.4 : 1.5).applyMatrix4(h.matrixWorld)); const w = rush || this.burn > 0.4 ? 0.34 : this.spin || this.flip ? 0.16 : pose.air ? 0.055 : Math.abs(pose.vy) > 5 ? 0.045 : 0; this.trails.push(heads, [w, w, rush ? 0.6 : run && run.body.boost > 3 ? 0.16 : 0], this.cam.position, 0); }
    if (under && Math.random() < dt * 26) this.particles.emit(P.bubble, pose.x + (Math.random() - 0.5), hy, -s + 1.2, 0, 0, -6, 0.04 + Math.random() * 0.08, 1.2);
    if (Math.abs(pose.y) < 0.7 && !pose.air) { for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) { const k = Math.random() < 0.5 ? -1 : 1; this.particles.emit(P.drop, pose.x + k * 0.5, 0.15, -s - 0.4, k * (2 + Math.random() * 3), 2.4 + Math.random() * 2.6, -pose.speed * 0.6, 0.04 + Math.random() * 0.06, 0.6); } if (Math.random() < dt * 5) this.ring(pose.x, -s + 1, 0.22); }
    if (rush && Math.random() < dt * 50) { const c = BABY_COLOURS[(Math.random() * 12) | 0]!; this.particles.emit(P.star, pose.x + (Math.random() - 0.5) * 2, hy + (Math.random() - 0.5) * 2, -s + 1, 0, 0, -8, 0.45, 0.6, c.r, c.g, c.b); }
    if (Math.random() < dt * 9) { const c = b.air === 'ash' ? new THREE.Color('#ff7a2a') : b.id === 'frost' ? new THREE.Color('#ffffff') : b.id === 'ember' ? new THREE.Color('#ffb04a') : b.id === 'glow' ? new THREE.Color('#5affe0') : new THREE.Color('#fff6b0'); this.particles.emit(P.spark, this.camX + (Math.random() - 0.5) * 16, (this.side > 0 ? 1 : -9) + Math.random() * 8, -s - 8 - Math.random() * 26, (Math.random() - 0.5) * 2, Math.random() - 0.4, 0, 0.07, 3, c.r, c.g, c.b); }
    this.particles.update(dt);
    this.camera(pose, run, hy, dt, aspect);
    this.ocean.follow(this.cam);
    const fx = this.pipe.fx; fx.adapt = ease(fx.adapt, this.cam.position.y < 0 ? 0.80 : 0.56, 5, dt); this.flash = Math.max(0, this.flash - dt * 2.6); this.wet = Math.max(0, this.wet - dt * 0.95); fx.flash = this.flash * (this.calm ? 0.25 : 1) * 0.5; fx.wet = this.wet; fx.under = ease(fx.under, this.cam.position.y < 0 ? 1 : 0, 10, dt); fx.rush = this.gold; fx.boost = ease(fx.boost, Math.min(1, (run ? run.body.boost / 14 : 0) + (rush ? 0.65 : 0)), 7, dt); fx.motion = this.calm ? 0 : 1;
    this.pipe.render(this.scene, this.cam, h.position);
  }

  /** Breaks a thing into pieces that fly on ahead, slow in the water and fall in the air. */
  private burstOf(kind: string, x: number, y: number, s: number): void {
    const b = this.at(s), glass = kind === 'star' || kind === 'arc' || kind === 'fang' && b.fang === 'icefang' || (kind === 'pillar' && b.pillars[0] === 'cspire'), stone = ['pillar', 'bar', 'topple', 'press', 'ridge', 'fang', 'rock'].includes(kind); if (!glass && !stone) return;
    const R = Math.random, n = kind === 'press' || kind === 'topple' ? 18 : 13; for (let k = 0; k < n; k++) { const a = R() * TAU, v = 3 + 9 * R(); this.debris.push({ m: glass ? 'crystal' : 'boulder~', x: x + Math.cos(a) * R() * 1.4, y: y + (R() - 0.5) * 3.2, z: -s - R() * 1.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 2, vz: -26 - R() * 26, a: R() * 6, w: (R() - 0.5) * 16, k: glass ? 0.25 + R() * 0.4 : 0.16 + R() * R() * 0.6, t: 0, c: glass ? [0.55, 1.05, 1.5] : [b.rock[0] * 0.85, b.rock[1] * 0.78, b.rock[2] * 0.75], g: glass ? 2 : 0 }); }
    if (this.debris.length > 60) this.debris.splice(0, this.debris.length - 60);
  }
  private shatter(dt: number, s: number): void {
    for (const d of this.debris) { d.t += dt; const wet = d.y < 0; if (wet) { const q = Math.exp(-1.9 * dt); d.vx *= q; d.vy = d.vy * q - 2.5 * dt; d.vz *= q; } else d.vy -= 24 * dt; const was = d.y; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (was > 0 && d.y <= 0 && d.k > 0.4) this.ring(d.x, d.z, 0.25); if (-d.z < s - 12) d.t = 9; else this.place(d.m, d.x, d.y, d.z, d.k * Math.min(1, (1.7 - d.t) * 2.5) * this.clear(d.x, d.y, d.z), d.a + d.w * d.t, d.a * 2, d.w * d.t * 0.7, d.c[0], d.c[1], d.c[2], d.g); }
    this.debris = this.debris.filter((d) => d.t < 1.65);
  }

  /** The beasts, the finish, the weather and the rock overhead. */
  private voyage(p: Pose, run: Run | null, dt: number): void {
    const l = this.level, st = this.stage, s = p.s, R = Math.random; this.weather.update(this.at(s).air, l?.wind && run ? run.gust(s) : 0.2, dt, this.dark); this.tunnel.update(st?.caves ?? [], s, this.cam.position.z);
    if (!l || !st) { this.portal.hide(); return; }
    const away = st.finish - s; this.portal.show(st.finish, away); if (away < 420 && away > -30) this.place('goal', 0, 0, -st.finish, 1, 0, 0, 0, 1.2, 1.2, 1.2, 1);
    if (l.look === 'storm' || l.look === 'abyss') { if ((this.strikeIn -= dt) < 0) { this.strikeIn = 1.6 + R() * 4; if (l.look === 'storm') { this.flash = Math.max(this.flash, 0.35); this.far = { t: 0.35, x: (R() - 0.5) * 220, z: -s - 160 - R() * 80 }; } } }
    if (this.far.t > 0) { this.far.t -= dt; for (let k = 0; k < 3; k++) this.volts.add(this.far.x + k, 0, this.far.z, this.far.x + 14, 90, this.far.z, 9, k * 0.3 + 5, 0.4, 0.7, 1.5); }
    const u = this.struck = Math.max(0, this.struck - dt * 1.1);
    if (l.boss === 'kraken') {
      if (this.intro > 0) { this.sunk = 1; this.place('kraken', -6 * Math.min(1, this.intro), -1 + Math.sin(this.time * 0.9) * 0.8 - (2 - this.intro) * 16, -s + 34, 0.95, 0, Math.PI, Math.sin(this.time * 0.5) * 0.06, 1.1, 1.1, 1.1, 1.4); }
      const beaten = run && run.orbs >= run.need; this.sunk = ease(this.sunk, beaten ? 1 : 0, 0.9, dt); const z = -s - 66 - u * 16 - this.sunk * 10;
      if (this.intro <= 0 && this.sunk < 0.97 && away > 40) this.place('kraken', Math.sin(this.time * 0.35) * 5, -1.5 + Math.sin(this.time * 0.9) * 0.8 - this.sunk * 26 - u * 2.5, z, 1.1, u * -0.35, Math.sin(this.time * 0.35) * -0.16, Math.sin(this.time * 0.5) * 0.05 + u * Math.sin(this.time * 40) * 0.05, 1 + u * 2, 1 - u * 0.4, 1 - u * 0.4, 1.2 + u * 3); if (beaten && this.sunk < 0.9 && R() < 0.6) this.particles.emit(P.mist, (R() - 0.5) * 16, R() * 3, z, 0, 5, 0, 3, 1.2, 1, 1, 1);
    }
    if (l.chase && run && this.outro === 0) {
      const g = run.gap;
      if (l.look === 'erupt') { for (let k = 0; k < 12; k++) { const x = (k - 5.5) * 1.9, z = -s + g * 0.75 + (k % 3) * 1.4; this.place('cinder', x, -0.6 + Math.abs(Math.sin(this.time * 5 + k * 1.7)) * 1.5, z, 1.3 + (k % 4) * 0.4, this.time * -5 + k, k, 0, 1, 1, 1, 1.6); } if (this.cam.position.z > -s + g * 0.75 - 3 && R() < 0.8) this.particles.emit(P.spark, this.cam.position.x + (R() - 0.5) * 12, this.cam.position.y + (R() - 0.5) * 8, this.cam.position.z - 3, (R() - 0.5) * 4, 3 + R() * 4, -p.speed * 0.9, 0.26, 0.6, 1.4, 0.55, 0.12); }
      else if (this.intro > 0) this.place('leviathan', p.x * 0.4 - 5 * Math.min(1, this.intro * 0.6), p.y - 1.2 + Math.sin(this.time * 2) * 0.5, -s + 11 + g * 0.42, 0.86, 0.1 * Math.sin(this.time * 3), 0, 0.1 * Math.sin(this.time * 1.7), 1.3, 1.3, 1.3, 1.3);
      const k = THREE.MathUtils.clamp(1 - (g - 2) / 13, 0, 1); // its teeth come into the frame from above and below
      if (k > 0 && this.intro <= 0 && l.look !== 'erupt') { const c = this.cam, z = c.position.z - 4.4, open = 1.16 * Math.tan((c.fov * Math.PI) / 360) * 4.4 + 0.9 - k * 1.75 + Math.sin(this.time * 7) * 0.10 * k, w = Math.min(1, 0.45 + 0.42 * c.aspect); for (const q of [-1, 1]) this.place('fangs', c.position.x, c.position.y - 0.55 + q * open, z, w, q > 0 ? 0.35 : -0.15, 0, q > 0 ? Math.PI : 0, 1.1, 1.1, 1.1, 1); }
    }
  }
  private far = { t: 0, x: 0, z: 0 };

  /** The manta underneath and the friend alongside. */
  private friends(p: Pose, hy: number, run: Run | null, dt: number, dead: number): void {
    if (run && run.body.ride > 0) { this.rideX = p.x; this.place('manta', p.x, hy - 0.72, -p.s + 0.25, 1.05, this.pitch * 0.7, this.yaw * 0.6, this.roll * 0.8, 1.25, 1.25, 1.25, 1.2); if (Math.random() < dt * 40) this.particles.emit(P.star, p.x + (Math.random() - 0.5) * 6.5, hy - 0.8, -p.s + 1.5, 0, -0.5, 6, 0.4, 0.7, 0.5, 1.2, 1.1); this.leaving = 0; }
    else if (this.leaving > 0) { this.leaving += dt; const k = this.leaving; this.place('manta', this.rideX + k * k * 5, 3.5 + 5 * k - 11 * k * k, -p.s - k * 9, 1.05, 0.5 - k * 1.3, -0.3, -k * 0.7, 1.25, 1.25, 1.25, 1.2); if (k > 1.4) this.leaving = 0; }
    if (run && run.on.magnet > 0 && Math.random() < dt * 60) { const a = Math.random() * TAU; this.particles.emit(P.spark, p.x + Math.cos(a) * 3, hy + Math.sin(a) * 3, -p.s - 2, -Math.cos(a) * 6, -Math.sin(a) * 6, 0, 0.13, 0.45, 1.2, 0.5, 0.7); }
    if (!this.mate || dead > 0) return;
    if (p.x > 3.2) this.mateSide = -1; else if (p.x < -3.2) this.mateSide = 1;
    const m = this.mateAt, bob = Math.sin(this.time * 2.6) * 0.16; const q = (this.starred = ease(this.starred, !run && this.star ? 1 : 0, 5, dt)); m.x = ease(m.x, p.x + (run ? this.mateSide * 1.75 : -0.75 + q * 1.55), 7, dt); m.y = ease(m.y, hy * (1 - q) + (run ? 0.55 : 0.95 + q * 0.3), 9, dt); let x = m.x, y = m.y + bob, z = -p.s + (run ? -0.35 : 0.9 - q * 2.6);
    if (this.lunge) { const l = this.lunge; l.t += dt * 3.2; const k = Math.sin(Math.min(1, l.t) * Math.PI); x += (l.x - x) * k; y += ((l.y || hy) - y) * k; z -= k * Math.min(12, Math.max(2, l.s - p.s)); if (l.t >= 1) this.lunge = null; }
    this.place(this.mate, x, y, z, (run ? 1.02 * this.clear(x, y, z) : 0.8 + q * 0.2), this.pitch * 0.8 + bob * 0.4, this.yaw * 0.7 - (run ? 0 : 0.55), this.roll * 0.7 + (this.lunge ? this.lunge.t * TAU : 0), 1.15, 1.15, 1.15, 1);
  }

  private camera(p: Pose, run: Run | null, hy: number, dt: number, aspect: number): void {
    this.paceNow = p.speed; this.bank = ease(this.bank, run ? turning() * 11 : 0, 2.5, dt);
    const c = this.cam, tall = aspect < 0.8; this.punch = Math.max(0, this.punch - dt * 1.7); this.shake = Math.max(0, this.shake - dt * 2.4);
    if (!run) { // menu: drift around the front of the kin
      const a = 2.62 + Math.sin(this.time * 0.17) * 0.42, d = tall ? 6.1 : 5.2; this.side = 1;
      c.fov = tall ? 50 : 42; c.aspect = aspect; c.position.set(p.x + Math.sin(a) * d, Math.max(1.25, 1.5 + p.y * 0.35), -p.s + Math.cos(a) * d); const aside = aspect > 1.5 ? 1.5 : 0, lift = tall ? -0.28 - Math.min(0.75, Math.max(0, aspect - 0.47) * 6) : 0; // short screens: the kin sits higher, or beside the buttons
      c.lookAt(p.x + Math.cos(a) * aside, 0.35 + p.y * 0.55 + lift, -p.s - Math.sin(a) * aside); c.updateProjectionMatrix(); this.camY = 2.2; return;
    }
    const want = hy > -1.5 ? 2.25 + Math.max(0, hy) * 0.66 : hy * 0.8 + 1.05, lift = run.body.ride > 0 ? 1.5 : 0;
    this.camY = ease(this.camY, want + lift, hy > -1.5 && this.camY > 0 ? 5.5 : 8.5, dt); this.camX = ease(this.camX, p.x * 0.77, 11, dt);
    const side = this.camY > (this.side > 0 ? -0.1 : 0.1) ? 1 : -1; if (side !== this.side) { this.side = side; this.wet = side > 0 ? 1 : 0.42; }
    let y = this.camY; const surf = waveHeight(this.camX, c.position.z, this.time); if (side > 0) y = Math.max(y, surf + 0.75); else y = Math.min(y, surf - 0.65); if (this.stage && Math.max(this.stage.roofAt(p.s - this.dist), this.stage.roofAt(p.s)) < 0) y = Math.min(y, LENS_ROOF);
    this.dist = ease(this.dist, (tall ? 7.7 : 6.9) + run.body.boost * 0.10 + (run.rush > 0 ? 0.9 : 0) + Math.min(1.1, run.pod * 0.1) - (p.air ? -0.5 : 0), 4, dt); this.lookY = ease(this.lookY, hy * 0.80 - lift * 0.55 + (hy < -1.5 ? 0.1 : 0.55), 8, dt);
    const k = this.calm ? 0 : this.shake * this.shake * 0.35, n = (q: number): number => Math.sin(this.time * 47 + q) * Math.sin(this.time * 31 + q * 2) * k;
    c.position.set(this.camX + n(0), y + n(3), -p.s + this.dist); c.up.set(this.calm ? 0 : -p.vx * 0.006 + this.bank, 1, 0).normalize(); c.lookAt(this.camX * 0.75 + p.x * 0.25, this.lookY + (y - hy) * 0.12, -p.s - 9);
    // the opening shot comes round from the front; the closing one goes back there
    this.intro = this.hold ? 2 : Math.max(0, this.intro - dt); if (this.outro > 0) this.outro += dt; const turn = Math.max(THREE.MathUtils.smoothstep(this.intro / 2, 0, 1), this.outro > 0 && !this.calm ? THREE.MathUtils.smoothstep(this.outro / 1.6, 0, 1) * 0.94 : 0);
    if (turn > 0) { const a = turn * 2.75, r = this.dist * (1 - turn * (this.hold ? 0.02 : 0.18)), k = Math.min(1, turn * 2.5); this.low = this.hold ? 1 : Math.max(0, this.low - dt * 1.4); const low = tall ? this.low * this.low * (3 - 2 * this.low) * r * 0.42 : 0; c.position.set(p.x + Math.sin(a) * r + (this.camX - p.x) * (1 - k), y + (Math.max(hy + 1.7, 1.5) - y) * k, -p.s + Math.cos(a) * r); c.up.set(0, 1, 0); const aside = aspect > 1.5 ? this.low * -2.1 : 0; c.lookAt(aside + p.x * k + (this.camX * 0.75 + p.x * 0.25) * (1 - k), hy * k + this.lookY * (1 - k) + 0.3 * k - low, -p.s - 9 * (1 - k)); }
    c.aspect = aspect; c.fov = (tall ? 69 : 54) + (this.calm ? 0 : this.punch * 7 + this.pipe.fx.boost * 11); c.updateProjectionMatrix();
  }
}
