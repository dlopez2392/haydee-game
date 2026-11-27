/**
 * Colour-vision check for the blob palette.
 *
 * Simulates protanopia, deuteranopia and tritanopia (Machado, Oliveira & Fernandes 2009,
 * severity 1.0, applied in linear RGB) and reports the CIEDE2000 difference between every
 * pair of blob colours. Pairs under WARN are hard to tell apart by colour alone.
 *
 * Usage: npx tsx tools/cvd.ts
 */
import { PALETTE, SHAPE_NAMES } from '../src/game/palette';

const WARN = 15;

type RGB = [number, number, number];
export const MATRICES: Record<string, number[][]> = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const hexToLinear = (hex: number): RGB => [toLinear(((hex >> 16) & 255) / 255), toLinear(((hex >> 8) & 255) / 255), toLinear((hex & 255) / 255)];
export const apply = (m: number[][], c: RGB): RGB =>
  m.map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))) as RGB;

export function toLab([r, g, b]: RGB): RGB {
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIEDE2000 colour difference. */
export function deltaE00(lab1: RGB, lab2: RGB): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G);
  const a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h = (a: number, b: number): number => (a === 0 && b === 0 ? 0 : ((Math.atan2(b, a) / rad) + 360) % 360);
  const h1 = h(a1p, b1);
  const h2 = h(a2p, b2);
  const dL = L2 - L1;
  const dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
  const Lm = (L1 + L2) / 2;
  const Cpm = (C1p + C2p) / 2;
  let hm = h1 + h2;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1 - h2) <= 180) hm = (h1 + h2) / 2;
    else hm = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const Sc = 1 + 0.045 * Cpm;
  const Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

if (process.argv[1]?.endsWith('cvd.ts')) {
  let worst = Infinity;
  for (const [name, matrix] of Object.entries(MATRICES)) {
    const labs = [1, 2, 3, 4, 5, 6].map((i) => toLab(apply(matrix, hexToLinear(PALETTE[i]))));
    const pairs: { a: number; b: number; d: number }[] = [];
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) pairs.push({ a, b, d: deltaE00(labs[a], labs[b]) });
    pairs.sort((x, y) => x.d - y.d);
    const min = pairs[0];
    worst = Math.min(worst, min.d);
    const weak = pairs.filter((p) => p.d < WARN).map((p) => `${SHAPE_NAMES[p.a + 1]}/${SHAPE_NAMES[p.b + 1]} ${p.d.toFixed(1)}`);
    console.log(
      `${name.padEnd(13)} closest pair ${SHAPE_NAMES[min.a + 1]}/${SHAPE_NAMES[min.b + 1]} dE00 ${min.d.toFixed(1)}` +
        `  lightness L* ${labs.map((l) => l[0].toFixed(0)).join(' ')}` +
        (weak.length ? `  WEAK: ${weak.join(', ')}` : '  ok'),
    );
  }
  console.log(`\nSmallest difference under any condition: dE00 ${worst.toFixed(1)} (warn below ${WARN}).`);
}
