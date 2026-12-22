import * as THREE from 'three';

type RGB = [number, number, number];
export interface Decor { m: string; n: number; x: [number, number]; s: [number, number]; c: string[]; glow?: number; y?: number }
export interface Biome {
  id: string; name: string; line: string;
  /** Which panorama to hang behind it; its own id if left out. */
  sky?: string;
  /** What drifts through the air, and what a cave here is made of. */
  air?: 'rain' | 'snow' | 'ash' | 'mist'; cave?: { rock: string; vein: string; vein2: string; light: number };
  /** The model that hangs and stands in caves. */
  fang?: 'fang' | 'icefang'; falls?: 'cinder' | 'icefang';
  /** Must match the sun in tools/skies.cpp: azimuth and elevation in degrees. */
  sun: [number, number];
  sunCol: RGB; ambT: RGB; ambB: RGB; haze: number; shallow: RGB; deep: RGB; absorb: RGB; caus: number; disc: number;
  sand: string; sand2: string; foam: RGB; exposure: number; rock: RGB; glow: number;
  /** Under water: the colour of the far distance, and what glows up from the bed. Filled in by WATER below. */
  veil?: RGB; below?: RGB;
  /** What falls across the lane, and what glides by in the distance. */
  topple?: string; giant?: string;
  /** How brightly the seabed is split with fire, 0 to 1. */
  magma?: number;
  pillars: string[]; bar: string; arch: string; decor: Decor[]; far: Decor[];
}
const C = ['#ff4d8d', '#ff8a2b', '#ffd23f', '#b45cff', '#2fe0c8', '#ff5a4a', '#ff9fd0'];
export const BIOME_LIST: Biome[] = [
  { id: 'lagoon', name: 'Coral Lagoon', line: 'Where every kin is born', sun: [16, 34], sunCol: [2.75, 2.55, 2.15], ambT: [0.42, 0.62, 1.0], ambB: [0.24, 0.46, 0.5], haze: 0.0036,
    shallow: [0.03, 0.66, 0.68], deep: [0.0, 0.17, 0.46], absorb: [0.105, 0.021, 0.015], caus: 2.3, disc: 1, sand: '#ffe0ab', sand2: '#6f8f6a', foam: [1, 1, 1], exposure: 1.06, rock: [1, 1, 1], glow: 1,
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
const base = (id: string): Biome => BIOME_LIST.find((b) => b.id === id)!;
const like = (id: string, over: Partial<Biome>): Biome => ({ ...base(id), ...over });
const lagoon = base('lagoon'), ember = base('ember'), glow = base('glow'), frost = base('frost');
const only = (b: Biome, ...m: string[]): Decor[] => b.decor.filter((d) => m.includes(d.m));

/** Everywhere the Voyage goes. The four above are the endless sea; these are places of their own. */
export const LOOKS: Record<string, Biome> = Object.fromEntries([
  ...BIOME_LIST,
  like('lagoon', { id: 'gold', name: 'Golden Shallows', sun: [14, 16], sunCol: [3.3, 2.35, 1.25], ambT: [0.56, 0.60, 0.92], ambB: [0.50, 0.42, 0.34], shallow: [0.10, 0.62, 0.50], deep: [0.03, 0.22, 0.40], absorb: [0.075, 0.026, 0.028], sand: '#ffd890', sand2: '#b08a4a', caus: 2.8, rock: [1.12, 0.96, 0.78],
    decor: [{ m: 'table', n: 7, x: [2, 34], s: [1.1, 2.7], c: ['#ffb03f', '#ff7a4a', '#ffd86a', '#e85f7a'] }, { m: 'brain', n: 7, x: [1, 36], s: [0.8, 2.6], c: ['#ffd23f', '#ff9a5a', '#c8e05a'] }, { m: 'starfish', n: 6, x: [0, 18], s: [0.9, 1.8], c: ['#ff6a3d', '#ff3d6d', '#ffb03f'] }, { m: 'grass', n: 10, x: [0, 34], s: [0.9, 1.6], c: ['#fff0a0', '#d8ff90'] }, { m: 'boulder', n: 4, x: [1, 38], s: [0.8, 2.2], c: ['#f0d0a0', '#d8b8a0'] }],
    far: [{ m: 'island', n: 1.9, x: [26, 80], s: [0.7, 1.5], c: ['#ffffff'] }, { m: 'island', n: 0.8, x: [80, 190], s: [1.2, 2.2], c: ['#ffffff'] }] }),
  like('lagoon', { id: 'kelp', name: 'Kelp Cathedral', sky: 'lagoon', sunCol: [2.2, 2.5, 1.5], ambT: [0.34, 0.66, 0.62], ambB: [0.16, 0.42, 0.26], shallow: [0.06, 0.56, 0.32], deep: [0.0, 0.17, 0.17], absorb: [0.110, 0.026, 0.052], sand: '#b8c88a', sand2: '#3f6a3a', caus: 3.4, exposure: 1.16, rock: [0.72, 0.92, 0.70],
    decor: [{ m: 'kelp', n: 15, x: [4, 30], s: [0.85, 1.35], c: ['#ffffff', '#d8ff90', '#ffe080'] }, { m: 'grass', n: 24, x: [0, 34], s: [1.2, 2.8], c: ['#a0ff90', '#e0ff80'] }, { m: 'anemone', n: 4, x: [1, 20], s: [0.8, 1.6], c: ['#ffd23f', '#ff8a4a'], glow: 1.4 }, { m: 'boulder', n: 5, x: [1, 38], s: [1, 3], c: ['#8aa080', '#a0a890'] }],
    far: [{ m: 'stack', n: 2, x: [16, 50], s: [1.1, 2], c: ['#e8ffd8'] }, { m: 'spire', n: 1.3, x: [60, 190], s: [0.8, 1.7], c: ['#d8ffd0'] }] }),
  like('lagoon', { id: 'dusk', name: 'The Drop-off', sun: [-11, 6], sunCol: [2.7, 1.1, 1.35], ambT: [0.56, 0.36, 1.0], ambB: [0.50, 0.22, 0.52], shallow: [0.22, 0.30, 0.66], deep: [0.10, 0.03, 0.34], absorb: [0.056, 0.046, 0.022], sand: '#d8a0c8', sand2: '#5a3f8a', foam: [1, 0.82, 0.95], exposure: 1.14, rock: [0.80, 0.62, 0.92], glow: 1.7,
    decor: [{ m: 'fan', n: 10, x: [3, 32], s: [1.4, 3.4], c: ['#ff4d8d', '#8a4bff', '#ff8a5a'] }, { m: 'tubes', n: 7, x: [2, 30], s: [1.2, 2.6], c: ['#c07bff', '#ff6fa8', '#5fc8ff'] }, { m: 'boulder', n: 6, x: [1, 38], s: [1, 3.2], c: ['#a088b8', '#806898'] }, { m: 'anemone', n: 5, x: [1, 24], s: [1, 2], c: ['#ff7be0', '#7bffe8'], glow: 1.8 }],
    far: [{ m: 'spire', n: 3.4, x: [26, 160], s: [0.6, 1.9], c: ['#ffe0f0'] }, { m: 'arch', n: 0.6, x: [28, 60], s: [1.2, 2], c: ['#ffe0f0'] }] }),
  like('lagoon', { id: 'fog', name: 'The Breakers', sun: [9, 22], sunCol: [1.35, 1.32, 1.15], ambT: [0.74, 0.86, 0.86], ambB: [0.46, 0.55, 0.53], haze: 0.0125, shallow: [0.10, 0.40, 0.38], deep: [0.03, 0.15, 0.19], absorb: [0.10, 0.044, 0.046], disc: 0.15, sand: '#b8b49a', sand2: '#5a645a', caus: 1.3, exposure: 0.98, rock: [0.72, 0.76, 0.78], pillars: ['pile'], air: 'mist',
    decor: [{ m: 'boulder', n: 9, x: [1, 38], s: [1, 3], c: ['#a8a8a0', '#889088'] }, { m: 'log', n: 1.2, x: [2, 24], s: [0.6, 1], c: ['#ffffff'], y: 0.5 }, { m: 'grass', n: 16, x: [0, 34], s: [0.9, 1.8], c: ['#b0d8b0', '#90b8a0'] }, { m: 'starfish', n: 3, x: [0, 16], s: [0.8, 1.4], c: ['#e08a6a', '#d86a8a'] }, { m: 'kelp', n: 2, x: [10, 30], s: [0.7, 1.1], c: ['#c0d8a0'] }],
    far: [{ m: 'lighthouse', n: 0.30, x: [30, 52], s: [0.9, 1.25], c: ['#ffffff'] }, { m: 'wreck', n: 0.55, x: [19, 40], s: [0.8, 1.1], c: ['#ffffff'] }, { m: 'pile', n: 3, x: [14, 34], s: [0.7, 1.2], c: ['#ffffff'] }, { m: 'stack2', n: 1, x: [20, 44], s: [1, 1.6], c: ['#ffffff'] }] }),
  like('lagoon', { id: 'wreck', name: 'Ghost Nets', sky: 'fog', sun: [9, 22], sunCol: [1.5, 1.75, 1.3], ambT: [0.50, 0.80, 0.72], ambB: [0.24, 0.46, 0.38], haze: 0.0085, shallow: [0.07, 0.46, 0.36], deep: [0.01, 0.13, 0.15], absorb: [0.115, 0.036, 0.046], disc: 0.2, sand: '#a8b088', sand2: '#4a5a44', caus: 2.2, exposure: 1.08, rock: [0.74, 0.84, 0.76], pillars: ['pile'], glow: 1.6,
    decor: [{ m: 'barrel', n: 1.3, x: [2, 22], s: [0.8, 1.1], c: ['#c8b8a0'], y: 0.8 }, { m: 'anchor', n: 0.7, x: [3, 20], s: [1.2, 2.2], c: ['#ffffff'], y: 1.7 }, { m: 'boulder', n: 6, x: [1, 38], s: [0.8, 2.4], c: ['#90a090', '#a8a890'] }, { m: 'grass', n: 18, x: [0, 34], s: [0.9, 2.1], c: ['#a0e0a0', '#c8e890'] }, { m: 'tubes', n: 3, x: [2, 26], s: [0.9, 1.7], c: ['#e8c86a', '#d88a5a'] }, { m: 'kelp', n: 4, x: [10, 30], s: [0.8, 1.2], c: ['#d8ffb0'] }],
    far: [{ m: 'wreck', n: 1.7, x: [17, 46], s: [0.8, 1.35], c: ['#ffffff', '#e0f0e0'] }, { m: 'pile', n: 1.4, x: [15, 34], s: [0.7, 1.1], c: ['#ffffff'] }, { m: 'stack', n: 0.8, x: [30, 60], s: [1.2, 2], c: ['#ffffff'] }] }),
  like('lagoon', { id: 'storm', name: 'Thunderhead', sun: [-8, 24], sunCol: [0.92, 1.18, 1.32], ambT: [0.30, 0.42, 0.58], ambB: [0.12, 0.24, 0.30], haze: 0.0068, shallow: [0.03, 0.34, 0.40], deep: [0.01, 0.07, 0.19], absorb: [0.10, 0.040, 0.030], disc: 0, sand: '#7a8a90', sand2: '#36424e', foam: [0.92, 1.04, 1.1], caus: 1.2, exposure: 1.22, rock: [0.46, 0.52, 0.64], pillars: ['stack', 'stack2'], air: 'rain', glow: 2,
    decor: [{ m: 'boulder', n: 9, x: [1, 38], s: [1.2, 3.6], c: ['#606a78', '#788490'] }, { m: 'staghorn', n: 4, x: [2, 32], s: [1, 2], c: ['#5a8aa0', '#7a6aa8'] }, { m: 'grass', n: 12, x: [0, 34], s: [0.9, 1.9], c: ['#70b0a0', '#6090b0'] }, { m: 'anemone', n: 4, x: [1, 24], s: [0.9, 1.7], c: ['#5ad8ff', '#8a9bff'], glow: 1.4 }],
    far: [{ m: 'spire', n: 2.2, x: [28, 150], s: [0.8, 2], c: ['#b0c0d8'] }, { m: 'lighthouse', n: 0.16, x: [34, 60], s: [1, 1.4], c: ['#c0ccdc'] }, { m: 'stack', n: 1.6, x: [17, 46], s: [1.1, 2.1], c: ['#c0d0e0'] }] }),
  like('ember', { id: 'halls', name: 'The Sunken Halls', sky: 'ember', haze: 0.0040, sunCol: [2.5, 1.3, 0.7], ambT: [0.62, 0.42, 0.62], ambB: [0.70, 0.36, 0.26], shallow: [0.18, 0.34, 0.40], deep: [0.13, 0.06, 0.22], absorb: [0.040, 0.042, 0.034], caus: 1.5, exposure: 1.2, cave: { rock: '#c8a08e', vein: '#ffb347', vein2: '#ff5f3d', light: 0.62 }, fang: 'fang',
    decor: [{ m: 'column', n: 3.4, x: [7, 11], s: [0.62, 0.8], c: ['#ffffff', '#ffe0d0'] }, { m: 'fallen', n: 1.8, x: [1, 9], s: [0.6, 1.1], c: ['#ffffff', '#ffd9c4'], y: 0.5 }, { m: 'anemone', n: 5, x: [1, 10], s: [0.9, 1.7], c: ['#ffb03f', '#ff5f6f'], glow: 2.2 }, { m: 'boulder', n: 3, x: [2, 10], s: [0.7, 1.5], c: ['#e0b0a8'] }, { m: 'fan', n: 2, x: [5, 10], s: [1, 1.7], c: ['#ff3d6e', '#ffb03f'] }],
    far: [{ m: 'temple', n: 0.8, x: [24, 60], s: [0.9, 1.5], c: ['#ffffff'] }, { m: 'gate', n: 0.4, x: [34, 80], s: [0.9, 1.7], c: ['#ffffff'] }, { m: 'spire', n: 0.7, x: [80, 200], s: [0.8, 1.7], c: ['#ffd0c0'] }] }),
  like('ember', { id: 'ash', name: 'Mount Cinder', sun: [5, 11], sunCol: [3.0, 1.05, 0.40], ambT: [0.30, 0.26, 0.54], ambB: [0.80, 0.22, 0.09], haze: 0.0062, shallow: [0.30, 0.17, 0.15], deep: [0.13, 0.03, 0.08], absorb: [0.026, 0.062, 0.070], sand: '#5a3a3a', sand2: '#20141c', foam: [1, 0.70, 0.52], caus: 2.0, exposure: 1.18, rock: [0.36, 0.26, 0.30], pillars: ['stack', 'stack2'], bar: 'log', arch: 'arch', air: 'ash', glow: 3, falls: 'cinder',
    decor: [{ m: 'cinder', n: 6, x: [1, 34], s: [0.35, 1.4], c: ['#ffffff'], glow: 1.1 }, { m: 'boulder', n: 10, x: [1, 38], s: [0.9, 3.2], c: ['#4a3a42', '#382a34'] }, { m: 'fan', n: 3, x: [4, 30], s: [1, 2.2], c: ['#ff3d2e', '#ff8a2b'] }, { m: 'anemone', n: 4, x: [1, 24], s: [0.9, 1.7], c: ['#ff7a2b', '#ffd23f'], glow: 1.6 }],
    far: [{ m: 'volcano', n: 0.42, x: [120, 210], s: [0.8, 1.35], c: ['#ffffff'] }, { m: 'spire', n: 2.4, x: [24, 150], s: [0.6, 1.8], c: ['#ffffff'] }, { m: 'stack', n: 1.6, x: [16, 46], s: [1, 2], c: ['#ffffff'] }] }),
  like('glow', { id: 'hollow', name: 'Crystal Hollow', sky: 'glow', sunCol: [0.75, 0.9, 1.5], ambT: [0.40, 0.34, 1.0], ambB: [0.34, 0.20, 0.72], shallow: [0.15, 0.20, 0.66], deep: [0.10, 0.02, 0.34], absorb: [0.046, 0.044, 0.016], exposure: 1.4, caus: 1.6, cave: { rock: '#5f4fa8', vein: '#29e6ff', vein2: '#ff4be0', light: 0.9 }, fang: 'icefang',
    decor: [{ m: 'crystal', n: 11, x: [2, 11], s: [0.7, 2.2], c: ['#29e6ff', '#c04bff', '#ff4be0', '#8effd0'] }, { m: 'cspire', n: 0.8, x: [8, 11], s: [0.7, 0.9], c: ['#29c6ff', '#ff4be0'] }, { m: 'anemone', n: 5, x: [1, 9], s: [0.9, 1.7], c: ['#29ffd0', '#ff4be0'], glow: 1.4 }],
    far: glow.far }),
  like('glow', { id: 'abyss', name: 'Lights Out', sky: 'storm', sun: [13, 27], sunCol: [0.28, 0.42, 0.62], ambT: [0.13, 0.18, 0.36], ambB: [0.03, 0.10, 0.16], haze: 0.0085, shallow: [0.0, 0.085, 0.17], deep: [0.004, 0.012, 0.065], absorb: [0.10, 0.056, 0.036], exposure: 1.65, caus: 1.4, sand: '#3a4468', sand2: '#141430', rock: [0.26, 0.28, 0.48], glow: 5, pillars: ['stack', 'stack2'],
    decor: [{ m: 'anemone', n: 11, x: [1, 30], s: [0.9, 2.2], c: ['#29ffd0', '#5affff', '#ff4be0', '#d8ff5a'], glow: 1.2 }, { m: 'tubes', n: 5, x: [2, 30], s: [1, 2.2], c: ['#29c8ff', '#ff5fd0'], glow: 1.6 }, { m: 'boulder', n: 8, x: [1, 38], s: [1, 3], c: ['#3a4060', '#2c3050'] }, { m: 'grass', n: 12, x: [0, 34], s: [1, 2.2], c: ['#30ffd0', '#40a0ff'], glow: 1.5 }],
    far: [{ m: 'spire', n: 2, x: [30, 170], s: [0.8, 1.9], c: ['#a0b0e0'] }, { m: 'wreck', n: 0.5, x: [20, 44], s: [0.9, 1.3], c: ['#8090c0'] }] }),
  like('frost', { id: 'icecave', name: 'The Blue Cave', sky: 'frost', sunCol: [2.0, 2.1, 2.4], ambT: [0.46, 0.80, 1.15], ambB: [0.30, 0.62, 0.95], shallow: [0.10, 0.58, 0.86], deep: [0.03, 0.20, 0.56], absorb: [0.082, 0.026, 0.013], caus: 2.4, exposure: 1.1, cave: { rock: '#8fd0ff', vein: '#e8fbff', vein2: '#7ab8ff', light: 0.95 }, fang: 'icefang', falls: 'icefang',
    decor: [{ m: 'crystal', n: 6, x: [3, 11], s: [0.8, 2.2], c: ['#a8f0ff', '#d0d8ff', '#ffffff'] }, { m: 'boulder', n: 5, x: [1, 11], s: [0.7, 1.8], c: ['#c8e8ff', '#e8f4ff'] }, { m: 'fan', n: 2, x: [5, 10], s: [1, 1.7], c: ['#ff9fe0', '#c0c8ff'] }, { m: 'anemone', n: 3, x: [1, 9], s: [0.8, 1.5], c: ['#90f0ff', '#ffb0e8'], glow: 1.4 }],
    far: frost.far }),
  like('frost', { id: 'white', name: 'White Wind', sky: 'fog', sun: [9, 22], sunCol: [1.25, 1.35, 1.45], ambT: [0.88, 0.96, 1.12], ambB: [0.62, 0.70, 0.86], haze: 0.0145, shallow: [0.20, 0.50, 0.62], deep: [0.07, 0.20, 0.36], absorb: [0.076, 0.034, 0.026], disc: 0.1, sand: '#c8d8e8', sand2: '#7f90b0', caus: 1.2, exposure: 0.96, rock: [0.82, 0.92, 1.1], pillars: ['berg', 'pile'], air: 'snow',
    decor: [{ m: 'boulder', n: 8, x: [1, 38], s: [1, 3], c: ['#d8e4f4', '#c0d0e8'] }, { m: 'crystal', n: 4, x: [2, 34], s: [0.8, 2], c: ['#d0f0ff', '#e0e0ff'] }, { m: 'staghorn', n: 4, x: [2, 32], s: [1, 2], c: ['#ffffff', '#d8e0ff'] }],
    far: [{ m: 'berg', n: 3, x: [14, 44], s: [1, 2.2], c: ['#ffffff'] }, { m: 'bigberg', n: 1.2, x: [32, 80], s: [0.7, 1.5], c: ['#ffffff'] }, { m: 'wreck', n: 0.45, x: [20, 40], s: [0.8, 1.2], c: ['#e8f4ff'] }] }),
  like('frost', { id: 'aurora', name: 'Leviathan', sun: [-12, 19], sunCol: [0.95, 1.5, 1.6], ambT: [0.30, 0.54, 0.86], ambB: [0.12, 0.44, 0.50], haze: 0.0046, shallow: [0.03, 0.46, 0.56], deep: [0.02, 0.07, 0.30], absorb: [0.080, 0.030, 0.022], disc: 0, sand: '#8fa8d8', sand2: '#3f4f8a', foam: [0.76, 1.04, 1.08], caus: 2.6, exposure: 1.28, rock: [0.62, 0.84, 1.12], glow: 2.8,
    decor: [...only(glow, 'crystal', 'grass'), ...only(frost, 'staghorn', 'boulder'), { m: 'anemone', n: 6, x: [1, 28], s: [1, 2], c: ['#5affc0', '#90f0ff', '#c08bff'], glow: 1.4 }],
    far: [{ m: 'bigberg', n: 2, x: [28, 110], s: [0.8, 2], c: ['#d8fff4', '#e0e8ff'] }, { m: 'berg', n: 2.2, x: [14, 40], s: [1, 2], c: ['#ffffff'] }] }),
  like('frost', { id: 'breaking', name: 'Breaking Ice', sky: 'frost', bar: 'slab', far: [{ m: 'bigberg', n: 1.8, x: [30, 90], s: [0.7, 1.7], c: ['#ffffff'] }, { m: 'berg', n: 2.6, x: [14, 40], s: [1, 2.3], c: ['#ffffff'] }, { m: 'slab', n: 2, x: [10, 30], s: [0.9, 1.7], c: ['#ffffff'] }] }),
].map((b) => [b.id, b]));
/** The same mountain with the lid off: night, ash, and the only light coming from underneath. */
LOOKS['erupt'] = { ...LOOKS['ash']!, id: 'erupt', sky: 'ash', sunCol: [2.2, 0.80, 0.34], ambT: [0.14, 0.22, 0.46], ambB: [1.10, 0.32, 0.08], exposure: 0.98, glow: 4 };
LOOKS['lagoon'] = lagoon; LOOKS['ember'] = { ...ember, far: [...ember.far, { m: 'temple', n: 0.6, x: [22, 52], s: [0.9, 1.4], c: ['#ffffff'] }] };
/**
 * Every sea holds at least three colours: overhead, straight ahead, and below. The far distance is never the
 * same hue as the water above it, or the whole picture turns into one flat wash.
 */
const WATER: Record<string, Partial<Biome>> = {
  lagoon: { veil: [0.02, 0.30, 0.78], below: [0.10, 0.14, 0.05], giant: 'whale' },
  gold: { shallow: [0.10, 0.64, 0.52], veil: [0.46, 0.46, 0.24], below: [0.22, 0.12, 0.02], giant: 'manta' },
  kelp: { shallow: [0.09, 0.46, 0.24], deep: [0.0, 0.12, 0.26], veil: [0.22, 0.33, 0.10], below: [0.0, 0.10, 0.12], giant: 'manta' },
  dusk: { shallow: [0.20, 0.32, 0.74], veil: [0.62, 0.16, 0.38], below: [0.05, 0.0, 0.16], giant: 'whale' },
  fog: { veil: [0.36, 0.46, 0.42], below: [0.02, 0.05, 0.08], topple: 'pile', giant: 'shark' },
  wreck: { shallow: [0.05, 0.40, 0.46], deep: [0.02, 0.09, 0.20], absorb: [0.090, 0.036, 0.030], veil: [0.38, 0.40, 0.14], below: [0.03, 0.10, 0.03], topple: 'pile', giant: 'shark' },
  storm: { shallow: [0.03, 0.34, 0.46], deep: [0.02, 0.05, 0.20], veil: [0.07, 0.17, 0.40], below: [0.0, 0.06, 0.05], giant: 'whale' },
  ember: { shallow: [0.10, 0.40, 0.60], veil: [0.62, 0.24, 0.20], below: [0.16, 0.04, 0.10], giant: 'manta' },
  halls: { shallow: [0.14, 0.32, 0.46], veil: [0.44, 0.22, 0.10], below: [0.16, 0.05, 0.02] },
  ash: { shallow: [0.035, 0.24, 0.46], deep: [0.05, 0.04, 0.24], absorb: [0.042, 0.050, 0.036], veil: [0.34, 0.10, 0.22], below: [0.60, 0.15, 0.04], topple: 'stack', magma: 0.45 },
  erupt: { shallow: [0.02, 0.12, 0.26], deep: [0.012, 0.03, 0.13], absorb: [0.026, 0.032, 0.022], veil: [0.06, 0.05, 0.20], below: [0.20, 0.05, 0.02], topple: 'stack', magma: 1 },
  glow: { veil: [0.02, 0.27, 0.58], below: [0.18, 0.02, 0.26], giant: 'whale' },
  hollow: { shallow: [0.13, 0.22, 0.72], veil: [0.40, 0.07, 0.50], below: [0.0, 0.14, 0.20] },
  abyss: { veil: [0.0, 0.045, 0.13], below: [0.0, 0.05, 0.045], giant: 'whale' },
  frost: { veil: [0.44, 0.40, 0.84], below: [0.08, 0.10, 0.20], topple: 'berg', giant: 'whale' },
  icecave: { veil: [0.24, 0.66, 0.94], below: [0.10, 0.04, 0.22], topple: 'berg' },
  white: { veil: [0.36, 0.48, 0.62], below: [0.04, 0.07, 0.12], topple: 'berg', giant: 'whale' },
  aurora: { shallow: [0.05, 0.54, 0.36], deep: [0.07, 0.04, 0.32], veil: [0.30, 0.14, 0.62], below: [0.0, 0.12, 0.10], topple: 'berg', giant: 'whale' },
  breaking: { shallow: [0.14, 0.60, 0.84], veil: [0.56, 0.36, 0.72], below: [0.10, 0.08, 0.22], topple: 'berg', giant: 'whale' },
};
for (const b of new Set([...BIOME_LIST, ...Object.values(LOOKS)])) Object.assign(b, WATER[b.id]);
export function sunDir(b: Biome): THREE.Vector3 {
  const a = (b.sun[0] * Math.PI) / 180, e = (b.sun[1] * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
