/** Deterministic screenshots: steps the game by hand so slow software rendering does not matter.
 *  node tools/shot.cjs <url> <out-prefix> <seconds,seconds,...> [WxH] [query] */
const { chromium } = require('playwright');
(async () => {
  const [url, out, times, size = '390x844', query = ''] = process.argv.slice(2); const [w, h] = size.split('x').map(Number);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 1500)); }); p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`${url}/?debug&quality=high&${query}`); await p.waitForFunction(() => window.wk, null, { timeout: 60000 }).catch(() => {}); if (errs.length) console.log([...new Set(errs)].slice(0, 4).join('\n---\n'));
  await p.evaluate(() => wk.freeze(true)); let t = 0;
  for (const s of times.split(',').map(Number)) { await p.evaluate(({ n }) => { const g = wk.pipe, r = g.render; g.render = () => {}; for (let i = 0; i < n - 1; i++) wk.advance(1 / 60); g.render = r; wk.advance(1 / 60); }, { n: Math.max(1, Math.round((s - t) * 60)) }); t = s; await p.screenshot({ path: `${out}-${s}.png` }); }
  console.log(await p.evaluate(() => JSON.stringify({ state: wk.state, calls: wk.pipe.gl.info.render.calls, tris: wk.pipe.gl.info.render.triangles, s: wk.run?.body.s, pod: wk.run?.pod })));
  if (errs.length) console.log('ERR', errs.length); await b.close();
})();
