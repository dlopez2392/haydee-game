/**
 * Plays the game through real touches on an emulated phone: node tools/e2e.cjs <url> [part] [screenshot dir]
 * Parts: looks, menus, touch, run, sizes. Without one, all of them run side by side.
 */
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process');
const [url, part = 'all', dir] = process.argv.slice(2), PARTS = ['looks', 'menus', 'touch', 'run', 'sizes']; let bad = 0;
if (part === 'all') { let code = 0, left = PARTS.length; for (const q of PARTS) { let out = ''; const k = spawn(process.execPath, [__filename, url, q, ...(dir ? [dir] : [])]); k.stdout.on('data', (d) => (out += d)); k.stderr.on('data', (d) => (out += d)); k.on('close', (c) => { console.log(`-- ${q}\n${out.trimEnd()}`); if (c) code = 1; if (!--left) process.exit(code); }); } return; }
const ok = (n, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`); if (!c) bad++; };
const RICH = { v: 0, best: 48210, pearls: 9000, earned: 7200, skins: ['coral'], skin: 'coral' };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ ...devices['iPhone 13'] }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' || /INVALID_|incomplete|not compatible/i.test(m.text())) errs.push(m.text().slice(0, 300)); }); p.on('requestfailed', (r) => errs.push(r.url()));
  if (part === 'menus' || part === 'sizes') await p.addInitScript((s) => { if (!localStorage.getItem('wavekin.save')) localStorage.setItem('wavekin.save', JSON.stringify(s)); }, RICH);
  const shot = (n) => dir && p.screenshot({ path: `${dir}/${n}.png` });
  await p.goto(`${url}/?debug&quality=low&seed=5&sw=0`); await p.waitForFunction(() => window.wk, null, { timeout: 60000 }); await p.waitForSelector('#boot', { state: 'detached' });
  await p.evaluate(() => wk.freeze(true)); // time only moves when this script says so
  const warm = async () => { const buf = (await p.screenshot({ clip: { x: 40, y: 150, width: 310, height: 330 } })).toString('base64'); return p.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); const q = x.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < q.length; k += 4) if (q[k] > 150 && q[k + 2] < 130) n++; return n / (q.length / 4); }, buf); };
  const run = (s, draw = true) => p.evaluate(([n, draw]) => { if (!n) return {}; const g = wk.pipe, r = g.render; g.render = () => {}; for (let i = 1; i < n; i++) wk.advance(1 / 60); if (draw) g.render = r; wk.advance(1 / 60); g.render = r; const q = wk.run; return { state: wk.state, y: q?.body.y, x: q?.body.x, s: q?.body.s, air: q?.body.air, bag: q?.bag.length }; }, [s ? Math.max(1, Math.round(s * 60)) : 0, draw]);
  const cdp = await c.newCDPSession(p), touch = (type, x, y, id = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  const clearLane = () => p.evaluate(() => { for (const i of wk.run.course.items) if (i.kind !== 'gate') i.done = true; });
  const swipe = async (y0, y1) => { await touch('touchStart', 190, y0); for (let i = 1; i <= 5; i++) { await touch('touchMove', 190, y0 + ((y1 - y0) * i) / 5); await run(0); } }; // gestures are timed by the clock on the wall, so nothing slow may happen inside one
  const water = async () => { for (let i = 0; i < 60; i++) { if (!(await p.evaluate(() => wk.run.body.air))) break; await clearLane(); await run(0.1, false); } await clearLane(); };
  const tricks = () => p.evaluate(() => wk.run.stats.tricks);
  const inside = (sel) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent && !e.closest('.cards,.rows')).every((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }), sel);

  if (part === 'looks') {
    for (const q of ['low', 'medium', 'high', 'ultra']) { await p.evaluate((v) => { history.replaceState(0, '', location.search.replace(/quality=\w+/, `quality=${v}`)); dispatchEvent(new Event('wk-quality')); }, q); await run(q === 'low' ? 1 : 0.05); const w = await warm(); ok(`the kin is drawn on ${q} graphics`, w > 0.04, `${(w * 100).toFixed(1)}%`); }
    await p.evaluate(() => { history.replaceState(0, '', location.search.replace(/quality=\w+/, 'quality=low')); dispatchEvent(new Event('wk-quality')); }); await p.evaluate(() => { wk.advance(-0.4); wk.advance(0); wk.advance(NaN); }); await run(0.1); ok('a clock that jumps backwards does no harm', (await warm()) > 0.04);
  }
  if (part === 'menus') {
    await run(0.1); await shot('1-menu'); const full = () => p.evaluate(() => [...document.querySelectorAll('#sheet img')].every((i) => i.complete && i.naturalWidth > 0)); ok('home has its pictures', await full());
    for (const [k, sel] of [['ups', '.rows'], ['friends', '.cards'], ['kin', '.cards'], ['goals', '.goals'], ['settings', '.seg'], ['path', '.path']]) { await p.tap(`[data-do=${k}]`); await run(0.05); await p.waitForTimeout(60); ok(`${k} opens with every picture`, (await p.isVisible(sel)) && (await full())); await shot(`2-${k}`); await p.tap('.back'); }
    const g = () => p.evaluate(() => JSON.parse(JSON.stringify(wk.save))); let s0 = await g();
    await p.tap('[data-do=ups]'); await p.tap('[data-do="level:spring"]'); let s1 = await g(); ok('an upgrade can be bought', s1.up.spring === (s0.up.spring ?? 0) + 1 && s1.pearls < s0.pearls && s1.earned === s0.earned); await p.tap('.back');
    await p.tap('[data-do=friends]'); await p.tap('[data-do="mate:puffer"]'); if (!(await g()).mates.includes('puffer')) await p.tap('[data-do="mate:puffer"]'); s1 = await g(); ok('a friend joins', s1.mates.includes('puffer') && s1.mate === 'puffer'); await run(0.1); await shot('2-friend'); await p.tap('.back');
    await p.tap('.pathbar'); s0 = await g(); await p.tap('[data-do=claim]'); s1 = await g(); ok('the Pearl Path pays out', s1.path === s0.path + 1); while (await p.locator('[data-do=claim]').count()) await p.tap('[data-do=claim]'); s1 = await g(); ok('every reward reached can be claimed', s1.path === 9 && s1.worlds === 2, `step ${s1.path}, worlds ${s1.worlds}`); await p.tap('.back');
    await p.tap('[data-do="from:1"]'); await p.tap('[data-do=play]'); const r = await run(0.2); ok('a run can start in a later world', r.state === 'play' && r.s > 500, `s=${r.s | 0}`); ok('the packed bag holds a tool', r.bag > 0); await shot('2-start');
  }
  if (part === 'touch') {
    await p.tap('.big'); let s = await run(0.5); ok('one tap starts a run', s.state === 'play'); ok('the first hint teaches the jump', /swipe up to jump/i.test(await p.textContent('#tip'))); await water(); await run(0.4); await water();
    await swipe(520, 430); let top = -9; for (let i = 0; i < 9; i++) { s = await run(0.1, i === 3); top = Math.max(top, s.y); if (i === 3) await shot('3-jump'); } await touch('touchEnd'); ok('swiping up jumps, with no dive first', top > 1.8, `top=${top.toFixed(1)}`); await water();
    await touch('touchStart', 190, 420); for (let i = 1; i <= 8; i++) { await touch('touchMove', 190, 420 + i * 18); await run(0.05, false); } s = await run(0.5); ok('dragging down dives', s.y < -3, `y=${s.y.toFixed(1)}`); await shot('3-dive');
    const x0 = s.x; for (let i = 1; i <= 6; i++) { await touch('touchMove', 190 + i * 12, 564); await run(0.03, false); } s = await run(0.3); ok('sliding right steers right', s.x > x0 + 1, `x=${s.x.toFixed(1)}`); await clearLane();
    await swipeFrom(564); top = -9; for (let i = 0; i < 14; i++) { s = await run(0.1, false); top = Math.max(top, s.y); } await touch('touchEnd'); ok('swiping up from the deep leaps higher', top > 3, `top=${top.toFixed(1)}`); await water();
    async function swipeFrom(y) { for (let i = 1; i <= 5; i++) { await touch('touchMove', 262, y - i * 20); await run(0); } }
    const leap = async () => { await water(); await swipe(520, 430); await touch('touchEnd'); for (let i = 0; i < 30 && !(await p.evaluate(() => wk.run.body.air)); i++) await run(0.04, false); await clearLane(); await run(0.2, false); };
    await leap(); let n0 = await tricks(); await swipe(520, 430); await run(0.05); await shot('4-flutter'); ok('swiping up in the air flutters', (await tricks()) === n0 + 1); await touch('touchEnd');
    await leap(); await p.evaluate(() => { wk.run.bag.length = 0; }); n0 = await tricks(); await touch('touchStart', 190, 500); await touch('touchEnd'); await run(0.1); await shot('4-roll'); ok('a tap in the air rolls', (await tricks()) === n0 + 1);
    await water(); await p.evaluate(() => { wk.run.bag.length = 0; wk.run.bag.push('magnet'); }); await run(0.1); await shot('4-tool'); ok('the tool button shows', await p.isVisible('#tools .held')); await touch('touchStart', 190, 500); await touch('touchEnd'); s = await run(0.1); ok('a tap uses the tool', s.bag === 0 && (await p.isVisible('#tools .run')));
  }
  if (part === 'run') {
    await p.tap('.big'); let s = await run(0.5); for (let i = 0; i < 80 && !(await p.isVisible('#gate')); i++) { await clearLane(); await p.evaluate(() => { wk.run.pod = 5; }); await run(0.25, false); } await run(0.02);
    ok('a gate offers three powers', (await p.locator('#gate > div').count()) === 3); await touch('touchStart', 190, 500); await touch('touchMove', 290, 500); await run(0.8); await touch('touchEnd'); await shot('4-gate'); ok('steering right picks the right-hand card', (await p.getAttribute('#gate > div:nth-child(3)', 'class')) === 'on');
    const want = await p.textContent('#gate > div:nth-child(3) b'); for (let i = 0; i < 40 && (await p.isVisible('#gate')); i++) { await clearLane(); await run(0.2, false); } ok('flying through it grants the power', (await p.getAttribute('#boons i', 'title')) === want, want);
    await p.tap('#pause'); const a = (await run(0.2)).s; ok('pause stops the swim', (await run(0.5)).s === a); await shot('5-pause'); await p.tap('[data-do=resume]'); ok('resume carries on', (await run(0.3)).s > a);
    for (let i = 0; i < 200 && s.state !== 'over'; i++) s = await run(1, false); ok('an unattended run ends', s.state === 'over'); await p.waitForTimeout(1000); await shot('6-over');
    ok('best score is saved', await p.evaluate(() => JSON.parse(localStorage.getItem('wavekin.save')).best > 0)); await p.tap('[data-do=again]'); s = await run(0.2); ok('again restarts at once', s.state === 'play' && s.s < 20);
  }
  if (part === 'sizes') {
    const pages = ['ups', 'friends', 'kin', 'goals', 'settings', 'path'], all = async (n) => { await run(0.05); ok(`home fits ${n}`, await inside('#sheet button')); await shot(`8-home-${n}`); for (const k of pages) { await p.tap(`[data-do=${k}]`); await run(0.02); const f = await inside('#sheet button, #sheet .chip'); if (!f || k === 'ups') await shot(`8-${k}-${n}`); ok(`${k} fits ${n}`, f); await p.tap('.back'); } };
    await p.setViewportSize({ width: 320, height: 568 }); await all('a small phone'); await p.evaluate(() => { wk.start(false); wk.run.body.s = 245; wk.run.course.extend(505); wk.run.course.prune(280); }); await run(0.3); ok('gate cards fit a small phone', await p.evaluate(() => { const g = document.getElementById('gate'); return !g.hidden && [...g.children].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom < innerHeight * 0.45 && e.scrollWidth <= e.clientWidth + 1; }); })); await run(0.1); await shot('8-gate');
    await p.tap('#pause'); await p.tap('[data-do=home]'); ok('going home clears the gate cards', !(await p.isVisible('#gate'))); await p.setViewportSize({ width: 844, height: 390 }); await all('a phone on its side');
  }
  ok('no errors', errs.length === 0, errs.slice(0, 3).join(' | ')); await b.close(); process.exit(bad ? 1 : 0);
})();
