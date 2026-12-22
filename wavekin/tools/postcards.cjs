// Photographs every level for the map, using the game itself.
//   node tools/postcards.cjs <url of a dev server> <out folder> [level ...]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const WHEN = { 1: 385, 2: 580, 3: 205, 4: 0, 5: 520, 6: 330, 7: 326, 8: 270, 9: 390, 10: 374, 11: 735, 12: 0, 13: 200, 14: 680, 15: 370, 16: 0, 17: 118, 18: 300, 19: 126, 20: 0 }; // metres in; 0 is the opening shot
const LEAP = [1, 2, 6, 8, 9, 11, 13, 15]; // taken at the top of the next leap, with the sky behind
(async () => {
  const [url, out, ...only] = process.argv.slice(2), ids = only.length ? only.map(Number) : Object.keys(WHEN).map(Number); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 294 }, deviceScaleFactor: 1 });
  await p.goto(`${url}/?debug&quality=high&sw=0&bot`); await p.waitForFunction(() => window.wk && window.wk.state === 'menu', null, { timeout: 60000 });
  await p.evaluate(() => { window.wk.freeze(true); document.getElementById('ui').style.visibility = 'hidden'; });
  for (const id of ids) {
    await p.evaluate(async ([id, at, leap]) => {
      const w = window.wk; await w.voyage(id - 1, at > 0); w.view.twirl = () => undefined; const r = w.run;
      if (at > 0) { const draw = w.pipe.render; w.pipe.render = () => undefined; while ((r.body.s < at || (leap && !(r.body.y > 1.6 && r.body.y < 4 && r.body.vy < 3))) && r.body.s < at + 260 && !r.over) { r.hearts = 3; w.advance(1 / 40); } w.pipe.render = draw; } else for (let i = 0; i < 12; i++) w.advance(0.05);
      for (let i = 0; i < 3; i++) w.advance(0.012);
    }, [id, WHEN[id], LEAP.includes(id)]);
    const png = (await p.screenshot()).toString('base64');
    const webp = await p.evaluate(async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = 320; c.height = 235; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 320, 235); return c.toDataURL('image/webp', 0.82).split(',')[1]; }, png);
    fs.writeFileSync(path.join(out, String(id).padStart(2, '0') + '.webp'), Buffer.from(webp, 'base64')); console.log(id);
  }
  await b.close();
})();
