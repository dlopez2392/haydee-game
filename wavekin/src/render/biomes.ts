import * as THREE from 'three';

type RGB = [number, number, number];
export interface Decor { m: string; n: number; x: [number, number]; s: [number, number]; c: string[]; glow?: number; y?: number }
export interface Biome {
  id: string; name: string; line: string;
  /** Must match the sun in tools/skies.cpp: azimuth and elevation in degrees. */
  sun: [number, number];
  sunCol: RGB; ambT: RGB; ambB: RGB; haze: number; shallow: RGB; deep: RGB; absorb: RGB; caus: number; disc: number;
  sand: string; sand2: string; foam: RGB; exposure: number; rock: RGB; glow: number;
  pillars: string[]; bar: string; arch: string; decor: Decor[]; far: Decor[];
}
const C = ['#ff4d8d', '#ff8a2b', '#ffd23f', '#b45cff', '#2fe0c8', '#ff5a4a', '#ff9fd0'];
export const BIOME_LIST: Biome[] = [
  { id: 'lagoon', name: 'Coral Lagoon', line: 'Where every kin is born', sun: [16, 34], sunCol: [2.75, 2.55, 2.15], ambT: [0.42, 0.62, 1.0], ambB: [0.24, 0.46, 0.5], haze: 0.0036,
    shallow: [0.03, 0.66, 0.68], deep: [0.0, 0.17, 0.46], absorb: [0.105, 0.021, 0.015], caus: 2.3, disc: 1, sand: '#ffe0ab', sand2: '#6f8f6a', foam: [1, 1, 1], exposure: 1.12, rock: [1, 1, 1], glow: 1,
    pillars: ['stack', 'stack2'], bar: 'log', arch: 'arch',
    decor: [{ m: 'staghorn', n: 5, x: [2, 34], s: [0.9, 2.1], c: C }, { m: 'fan', n: 3, x: [5, 30], s: [1, 2], c: ['#ff4d8d', '#b45cff', '#ff7a2b'] }, { m: 'tubes', n: 3, x: [2, 30], s: [0.9, 1.8], c: ['#ffd23f', '#b45cff', '#ff8a2b'] }, { m: 'brain', n: 4, x: [1, 36], s: [0.7, 1.9], c: ['#ffb03f', '#ff6fa8', '#8fe05a', '#ff7a55'] }, { m: 'table', n: 3, x: [4, 34], s: [1, 2.1], c: ['#ff9a4a', '#4fc3ff', '#ff6f9f'] }, { m: 'anemone', n: 4, x: [1, 22], s: [0.8, 1.7], c: ['#ff5fb0', '#8effa0', '#ffa04a', '#c07bff'], glow: 0.8 }, { m: 'boulder', n: 4, x: [1, 38], s: [0.8, 2.6], c: ['#d8c0b0', '#b8a8c0'] }, { m: 'grass', n: 14, x: [0, 34], s: [0.9, 2], c: ['#ffffff', '#c8ffd0'] }, { m: 'kelp', n: 3, x: [11, 32], s: [0.8, 1.15], c: ['#ffffff', '#ffe9a0'] }, { m: 'starfish', n: 3, x: [0, 16], s: [0.8, 1.4], c: ['#ff6a3d', '#ff4d6d', '#b45cff'] }],
    far: [{ m: 'island', n: 0.62, x: [36, 74], s: [0.75, 1.35], c: ['#ffffff'] }, { m: 'spire', n: 0.7, x: [70, 190], s: [0.7, 1.7], c: ['#ffffff'] }, { m: 'stack', n: 0.8, x: [21, 44], s: [1, 1.7], c: ['#ffffff'] }, { m: 'stack2', n: 0.8, x: [18, 38], s: [1, 1.8], c: ['#ffffff'] }] },
  { id: 'ember', name: 'Ember Ruins', line: 'A drowned city, still burning gold', sun: [9, 9], sunCol: [3.3, 1.5, 0.62], ambT: [0.74, 0.36, 0.86], ambB: [0.62, 0.26, 0.32], haze: 0.0040,
    shallow: [0.16, 0.42, 0.56], deep: [0.17, 0.05, 0.36], absorb: [0.050, 0.044, 0.024], caus: 2.6, disc: 1, sand: '#ffc08a', sand2: '#8a4a7a', foam: [1, 0.86, 0.80], exposure: 1.08, rock: [1.05, 0.80, 0.82], glow: 1.7,
    pillars: ['column'], bar: 'fallen', arch: 'gate',
    decor: [{ m: 'column', n: 0.9, x: [10, 32], s: [0.7, 1.1], c: ['#ffffff', '#ffe0d0'] }, { m: 'fallen', n: 1.6, x: [2, 30], s: [0.8, 1.6], c: ['#ffffff', '#ffd9c4'], y: 0.4 }, { m: 'fan', n: 4, x: [3, 30], s: [1, 2.3], c: ['#ff3d6e', '#ffb03f', '#ff6a1f'] }, { m: 'anemone', n: 5, x: [1, 24], s: [0.9, 2], c: ['#ffb03f', '#ff5f6f', '#ff7be0'], glow: 1.6 }, { m: 'staghorn', n: 4, x: [2, 32], s: [1, 2.2], c: ['#ff5a3d', '#ffc24a', '#e04fd0'] }, { m: 'table', n: 3, x: [4, 34], s: [1, 2.2], c: ['#ff8f5a', '#c04fd0'] }, { m: 'boulder', n: 4, x: [1, 38], s: [0.8, 2.4], c: ['#e0b0a8', '#b890b8'] }, { m: 'grass', n: 10, x: [0, 34], s: [0.9, 1.8], c: ['#ffd080', '#ff9a80'] }, { m: 'kelp', n: 3, x: [11, 32], s: [0.8, 1.1], c: ['#ffb060', '#ff8a70'] }],
    far: [{ m: 'gate', n: 0.35, x: [34, 80], s: [0.9, 1.7], c: ['#ffffff'] }, { m: 'column', n: 2.6, x: [13, 48], s: [1, 2], c: ['#ffffff', '#ffe6d8'] }, { m: 'island', n: 0.3, x: [44, 90], s: [0.8, 1.3], c: ['#ffd8c0'] }, { m: 'spire', n: 0.7, x: [80, 200], s: [0.8, 1.7], c: ['#ffd0c0'] }] },
  { id: 'glow', name: 'Glowdeep', line: 'The night sea lights itself', sun: [13, 27], sunCol: [0.82, 1.05, 1.6], ambT: [0.25, 0.27, 0.80], ambB: [0.07, 0.34, 0.46], haze: 0.0042,
    shallow: [0.0, 0.36, 0.56], deep: [0.045, 0.02, 0.26], absorb: [0.066, 0.030, 0.017], caus: 3.0, disc: 0, sand: '#7a86c8', sand2: '#3a2a78', foam: [0.65, 0.95, 1.1], exposure: 1.35, rock: [0.62, 0.62, 1.1], glow: 3.4,
    pillars: ['cspire'], bar: 'log', arch: 'arch',
    decor: [{ m: 'crystal', n: 5, x: [2, 34], s: [0.7, 2.1], c: ['#29e6ff', '#c04bff', '#4b7bff', '#ff4be0'] }, { m: 'anemone', n: 7, x: [1, 28], s: [1, 2.1], c: ['#29ffd0', '#ff4be0', '#7b6bff', '#5affff'], glow: 1 }, { m: 'staghorn', n: 5, x: [2, 32], s: [1, 2.3], c: ['#3df0ff', '#b04bff', '#ff5fd0'] }, { m: 'fan', n: 4, x: [4, 30], s: [1, 2.3], c: ['#6a4bff', '#29ffd0', '#ff4bb0'] }, { m: 'tubes', n: 3, x: [2, 30], s: [1, 2], c: ['#4b9bff', '#ff4be0'] }, { m: 'boulder', n: 4, x: [1, 38], s: [0.8, 2.4], c: ['#6a6ab0', '#504a90'] }, { m: 'grass', n: 14, x: [0, 34], s: [1, 2.1], c: ['#40ffe0', '#60a0ff'] }, { m: 'kelp', n: 4, x: [11, 32], s: [0.8, 1.2], c: ['#30ffc0', '#50c0ff'] }],
    far: [{ m: 'cspire', n: 2, x: [14, 50], s: [1, 2.4], c: ['#29c6ff', '#a04bff', '#ff4be0'] }, { m: 'island', n: 0.4, x: [38, 80], s: [0.8, 1.4], c: ['#8088ff'] }, { m: 'spire', n: 0.8, x: [70, 200], s: [0.8, 1.8], c: ['#7080ff'] }] },
  { id: 'frost', name: 'Frostbloom', line: 'Ice that sings at dawn', sun: [12, 17], sunCol: [2.9, 2.05, 1.95], ambT: [0.62, 0.62, 1.05], ambB: [0.52, 0.48, 0.78], haze: 0.0040,
    shallow: [0.16, 0.62, 0.82], deep: [0.10, 0.15, 0.56], absorb: [0.074, 0.028, 0.017], caus: 2.3, disc: 1, sand: '#dfe6ff', sand2: '#8f9ae0', foam: [1, 0.97, 1.05], exposure: 1.02, rock: [0.86, 0.92, 1.2], glow: 1.6,
    pillars: ['berg'], bar: 'slab', arch: 'arch',
    decor: [{ m: 'crystal', n: 5, x: [2, 34], s: [0.8, 2.1], c: ['#8fe6ff', '#d0b8ff', '#ffb0e8'] }, { m: 'fan', n: 4, x: [4, 30], s: [1, 2.3], c: ['#ff9fe0', '#a0b0ff', '#ffffff'] }, { m: 'brain', n: 4, x: [1, 36], s: [0.8, 2], c: ['#ffb0d8', '#b0c8ff', '#c8a8ff'] }, { m: 'anemone', n: 5, x: [1, 26], s: [0.9, 1.9], c: ['#ff8fd8', '#90f0ff', '#ffe0a0'], glow: 1 }, { m: 'staghorn', n: 4, x: [2, 32], s: [1, 2.1], c: ['#ffffff', '#ffb8e0', '#a8c0ff'] }, { m: 'boulder', n: 4, x: [1, 38], s: [0.8, 2.5], c: ['#c8d8ff', '#e8d8ff'] }, { m: 'grass', n: 10, x: [0, 34], s: [0.9, 1.7], c: ['#d0f8ff', '#ffd8f8'] }],
    far: [{ m: 'bigberg', n: 0.9, x: [34, 90], s: [0.6, 1.5], c: ['#ffffff'] }, { m: 'berg', n: 1.6, x: [14, 40], s: [1, 2.1], c: ['#ffffff'] }, { m: 'spire', n: 0.8, x: [80, 200], s: [0.8, 1.8], c: ['#d8e4ff'] }] },
];
export function sunDir(b: Biome): THREE.Vector3 {
  const a = (b.sun[0] * Math.PI) / 180, e = (b.sun[1] * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
