/**
 * Blob colours. Index 0 is empty; 1-6 are the six hues; 7 is the inert stone.
 * Keep the hex values in sync with PALETTE in blender/common.py.
 *
 * The hues were tuned with tools/cvd.ts so that the closest pair stays apart under simulated
 * protanopia, deuteranopia and tritanopia. The original acid lime and sun yellow were nearly
 * identical to red-green colour-blind players, so the lime moved toward green. Each colour
 * also has its own silhouette and face, so colour is never the only cue.
 */
export const PALETTE = [
  0x000000,
  0xfc2cc5, // 1 hot magenta   (Kit)
  0x0ffaf4, // 2 electric cyan (Drip)
  0x20d95e, // 3 acid green    (Block): moved from lime toward green, see tools/cvd.ts
  0xfff019, // 4 sun yellow    (Star)
  0x570af5, // 5 ultraviolet   (Ghost)
  0xf35905, // 6 tangerine     (Gourd)
  0x9097a8, // 7 stone
];
export const STONE = 7;
export const STRANDED_GREY = 0x4a4f5c;
export const SHAPE_NAMES = ['', 'Kit', 'Drip', 'Block', 'Star', 'Ghost', 'Gourd', 'Stone'];
