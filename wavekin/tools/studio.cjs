/**
 * Photographs models with the game's own shaders, on nothing.
 *
 *   node tools/studio.cjs <dev server url> <out dir> <size> [name:spin:tilt[:model] ...]
 *
 * With no names it makes every menu picture in src/icons. Needs `blender -b -P blender/kit.py -- pictures` first.
 */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const [url, out, size = '192', ...names] = process.argv.slice(2);
const ALL = ['turtle:2.65:.32', 'puffer:2.65:.12', 'seahorse:2.35:.08', 'octo:2.65:.10', 'raylet:2.55:.55', 'drake:2.6:.30', 'tdash:.25:.05', 'tmagnet:.40:.10', 'tstorm:.30:.05', 'tbubble:.40:.08', 'purse:.25:.20', 'tail:.45:.05', 'fins:.35:.10', 'tide:.12:.04', 'medal:.30:.08', 'flag:.35:.10', 'pearls:.3:.2', 'calendar:.40:.15', 'chest:2.75:.35',
  ...['coral', 'reef', 'citrus', 'orchid', 'jade', 'abyss', 'pearl', 'sunset', 'nebula', 'leviathan', 'solar'].map((s) => `k-${s}:2.92:.16:kin`)];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 200, height: 200 } });
  p.on('pageerror', (e) => console.log(String(e))); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 500)); });
  await p.goto(`${url}/?debug&quality=low&sw=0`); await p.waitForFunction(() => window.wk, null, { timeout: 40000 }); await p.evaluate(() => wk.freeze(true));
  fs.mkdirSync(out, { recursive: true });
  await p.evaluate(async () => { const s = await import('/src/studio.ts'); window.studio = await s.open(wk.view, wk.pipe, '/blender/renders/pictures.json'); });
  for (const n of names.length ? names : ALL) { const [name, spin, tilt, model] = n.split(':'); const d = await p.evaluate((a) => studio(...a), [name, model || name, +spin, +tilt, +size]); fs.writeFileSync(path.join(out, `${name}.webp`), Buffer.from(d.split(',')[1], 'base64')); }
  await b.close();
})();
