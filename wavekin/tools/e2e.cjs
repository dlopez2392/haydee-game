/** Plays the built game through real touches on an emulated phone: node tools/e2e.cjs <url> [screenshot dir] */
const { chromium, devices } = require('playwright');
const [url, dir] = process.argv.slice(2); let bad = 0;
const ok = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`); if (!c) bad++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ ...devices['iPhone 13'] }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' || /INVALID_|incomplete|not compatible/i.test(m.text())) errs.push(m.text().slice(0, 300)); }); p.on('requestfailed', (r) => errs.push(r.url()));
  const shot = (n) => dir && p.screenshot({ path: `${dir}/${n}.png` });
  await p.goto(`${url}/?debug&quality=low&seed=5&sw=0`); await p.waitForFunction(() => window.wk, null, { timeout: 60000 }); await p.waitForSelector('#boot', { state: 'detached' });
  await p.evaluate(() => wk.freeze(true)); // time only moves when this script says so
  // share of pixels that carry the kin's own hot colours: proves the 3D world is really drawn
  const warm = async () => { const buf = (await p.screenshot({ clip: { x: 40, y: 150, width: 310, height: 330 } })).toString('base64'); return p.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); const q = x.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < q.length; k += 4) if (q[k] > 150 && q[k + 2] < 130) n++; return n / (q.length / 4); }, buf); };
  const run = (s) => p.evaluate((n) => { const g = wk.pipe, r = g.render; g.render = () => {}; for (let i = 1; i < n; i++) wk.advance(1 / 60); g.render = r; wk.advance(1 / 60); return { state: wk.state, y: wk.run?.body.y, x: wk.run?.body.x, s: wk.run?.body.s, pod: wk.run?.pod, tx: wk.run?.targetX }; }, Math.round(s * 60));
  for (const q of ['low', 'medium', 'high', 'ultra']) { await p.evaluate((v) => { history.replaceState(0, '', location.search.replace(/quality=\w+/, `quality=${v}`)); dispatchEvent(new Event('wk-quality')); }, q); await run(q === 'low' ? 1 : 0.05); const w = await warm(); ok(`the kin is drawn on ${q} graphics`, w > 0.04, `${(w * 100).toFixed(1)}%`); }
  await p.evaluate(() => { history.replaceState(0, '', location.search.replace(/quality=\w+/, 'quality=low')); dispatchEvent(new Event('wk-quality')); }); await run(0.1); await shot('1-menu');
  await p.evaluate(() => { wk.advance(-0.4); wk.advance(0); wk.advance(NaN); }); await run(0.1); ok('a clock that jumps backwards does no harm', (await warm()) > 0.04);
  for (const [k, sel] of [['kin', '.cards'], ['goals', '.goals'], ['settings', '.seg']]) { await p.tap(`[data-do=${k}]`); ok(`${k} opens`, await p.isVisible(sel)); await run(0.1); await shot(`2-${k}`); await p.tap('.back'); }
  await p.tap('[data-do=kin]'); await p.tap('[data-do="buy:reef"]'); await run(0.1); await shot('2-preview'); await p.tap('.back');
  ok('locked skins cannot be bought without pearls', await p.evaluate(() => wk.save.skin === 'coral'));
  await p.tap('.big'); let s = await run(0.3); ok('one tap starts a run', s.state === 'play');
  ok('first hint teaches the dive', /hold/i.test(await p.textContent('#tip')));
  const cdp = await c.newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 190, 500); s = await run(0.7); ok('holding dives', s.y < -3, `y=${s.y.toFixed(1)}`); await shot('3-dive');
  await touch('touchMove', 260, 500); s = await run(0.4); ok('sliding right steers right', s.x > 1, `x=${s.x.toFixed(1)}`);
  await touch('touchEnd'); let top = -9; for (let i = 0; i < 12; i++) { s = await run(0.1); top = Math.max(top, s.y); if (i === 7) await shot('4-leap'); } ok('letting go leaps out of the water', top > 2, `top=${top.toFixed(1)}`);
  // tricks: keep an empty lane and play the gestures for real
  const clearLane = () => p.evaluate(() => { for (const i of wk.run.course.items) if (i.kind !== 'gate') i.done = true; });
  const leap = async () => { for (let i = 0; i < 40; i++) { const q = await p.evaluate(() => { wk.run.pod = 5; return { air: wk.run.body.air, y: wk.run.body.y }; }); if (!q.air) break; await run(0.1); } await clearLane(); await touch('touchStart', 190, 500); await run(0.8); await touch('touchEnd'); for (let i = 0; i < 40 && !(await p.evaluate(() => wk.run.body.air)); i++) await run(0.05); await run(0.2); };
  const tricks = () => p.evaluate(() => wk.run.stats.tricks);
  await leap(); let n0 = await tricks(); await touch('touchStart', 190, 500); await touch('touchMove', 190, 450); await run(0.1); await shot('4-flutter'); ok('flicking up flutters', (await tricks()) === n0 + 1); await touch('touchEnd');
  await leap(); n0 = await tricks(); await touch('touchStart', 150, 500); await touch('touchMove', 215, 500); await run(0.15); await shot('4-roll'); ok('flicking sideways rolls', (await tricks()) === n0 + 1); await touch('touchEnd');
  // the Tide Gate: cards appear, the lane under the kin lights up, and flying through grants it
  for (let i = 0; i < 80 && !(await p.isVisible('#gate')); i++) { await clearLane(); await run(0.25); }
  ok('a gate offers three powers', (await p.locator('#gate > div').count()) === 3); await touch('touchStart', 190, 500); await touch('touchMove', 290, 500); await run(0.8); await touch('touchEnd'); await shot('4-gate'); ok('steering right picks the right-hand card', (await p.getAttribute('#gate > div:nth-child(3)', 'class')) === 'on');
  const want = await p.textContent('#gate > div:nth-child(3) b'); for (let i = 0; i < 40 && (await p.isVisible('#gate')); i++) { await clearLane(); await run(0.2); } ok('flying through it grants the power', (await p.getAttribute('#boons i', 'title')) === want, want); await run(0.1); await shot('4-power');
  await p.tap('#pause'); const a = (await run(0.2)).s; ok('pause stops the swim', (await run(0.5)).s === a); await shot('5-pause'); await p.tap('[data-do=resume]'); ok('resume carries on', (await run(0.3)).s > a);
  for (let i = 0; i < 200 && s.state !== 'over'; i++) s = await run(1); ok('an unattended run ends', s.state === 'over'); await p.waitForTimeout(1000); await shot('6-over');
  ok('best score is saved', await p.evaluate(() => JSON.parse(localStorage.getItem('wavekin.save')).best > 0));
  await p.tap('[data-do=again]'); s = await run(0.2); ok('again restarts at once', s.state === 'play' && s.s < 20);
  await p.setViewportSize({ width: 844, height: 390 }); await run(0.5); await shot('7-landscape');
  await p.setViewportSize({ width: 320, height: 568 }); await p.evaluate(() => { wk.start(false); wk.run.body.s = 245; wk.run.course.extend(505); wk.run.course.prune(280); }); await run(0.3); ok('gate cards fit a small phone', await p.evaluate(() => { const g = document.getElementById('gate'); return !g.hidden && [...g.children].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom < innerHeight * 0.45 && e.scrollWidth <= e.clientWidth + 1; }); })); await run(0.1); await shot('8-gate');
  await p.tap('#pause'); await p.tap('[data-do=home]'); await run(0.2); await shot('8-small');
  ok('nothing overflows a small phone', await p.evaluate(() => [...document.querySelectorAll('#sheet button')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })));
  ok('no errors', errs.length === 0, errs.slice(0, 3).join(' | ')); await b.close(); process.exit(bad ? 1 : 0);
})();
