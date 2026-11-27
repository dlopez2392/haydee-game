/**
 * End-to-end playtest in a headless phone-sized browser, using real pointer drags.
 * Covers: menus and saves, twisting by drag, ghost preview, resolve and feel, win and stars,
 * rewind, dead-state warning, hints, orbit, reduce motion, multi-shell stages, stones,
 * the Daily Cube and on-device level generation. Screenshots land in tools/out/.
 *
 * Usage: npm run e2e        (needs Playwright with Chromium available to Node)
 */
const fs = require('node:fs');
const path = require('node:path');

let playwright;
try {
  playwright = require('playwright');
} catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
const { chromium, devices } = playwright;

const OUT = path.join(__dirname, 'out');
const PORT = 5199;
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${message}`);
  if (!ok) failures.push(message);
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const vite = await import('vite');
  const server = await vite.createServer({ root: path.join(__dirname, '..'), server: { port: PORT, strictPort: true }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  const state = () => page.evaluate(() => window.__meltcube.state());
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

  /** Wait for the move to finish resolving. Returns the peak feel values seen on the way. */
  const settle = async (burst) => {
    const peak = { particles: 0, shake: 0, punch: 0 };
    const deadline = Date.now() + 60000;
    let frame = 0;
    for (;;) {
      const st = await state();
      peak.particles = Math.max(peak.particles, st.feel.particles);
      peak.shake = Math.max(peak.shake, st.feel.shake);
      peak.punch = Math.max(peak.punch, st.feel.punch);
      if (burst && st.feel.particles > 0 && frame < 3) await shot(`${burst}-${++frame}`);
      if (!st.busy) break;
      if (Date.now() > deadline) throw new Error('move did not finish resolving');
      await page.waitForTimeout(12);
    }
    await page.waitForTimeout(60);
    return peak;
  };

  // Functional checks run at low quality: the headless browser renders on the CPU, and bloom plus
  // physically based shading there is far slower than on any real GPU.
  const openUrl = async (query) => {
    await page.goto(`http://localhost:${PORT}/?quality=low${query}`);
    await page.waitForFunction(() => window.__meltcube, null, { timeout: 60000 });
    await page.waitForTimeout(300);
  };
  const open = async (level, extra = '') => {
    await openUrl(`&level=${level}${extra}`);
    await page.waitForFunction(() => window.__meltcube.state().screen === 'game', null, { timeout: 60000 });
    await settle();
  };

  /** Perform one move with a real drag. Returns false if no gesture could be found. */
  const play = async (move, { screenshotAt, burst } = {}) => {
    const twist = Math.floor(move / 6);
    const down = move % 6;
    await page.evaluate((d) => window.__meltcube.orient(d), down);
    await settle();
    let g = null;
    for (let attempt = 0; attempt < 6 && !g; attempt++) {
      g = await page.evaluate((t) => window.__meltcube.gesture(t), twist);
      if (!g) {
        // Spin about the vertical with a real background drag; this keeps the same face down.
        const box = await page.locator('#stage').boundingBox();
        await page.mouse.move(box.x + 30, box.y + 150);
        await page.mouse.down();
        await page.mouse.move(box.x + 170, box.y + 150, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(50);
      }
    }
    if (!g) return false;
    const before = await state();
    if (before.down !== down) return false;
    const expected = await page.evaluate(([t, d]) => window.__meltcube.preview(t, d), [twist, down]);
    const start = await page.evaluate((c) => window.__meltcube.blobScreen(c), g.cell);
    await page.mouse.move(g.x0, g.y0);
    await page.mouse.down();
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(g.x0 + ((g.x1 - g.x0) * i) / steps, g.y0 + ((g.y1 - g.y0) * i) / steps);
      await page.waitForTimeout(16);
      if (i === 5) {
        await page.waitForTimeout(80);
        const mid = await page.evaluate((c) => window.__meltcube.blobScreen(c), g.cell);
        const follow = (mid.x - start.x) * (g.x1 - g.x0) + (mid.y - start.y) * (g.y1 - g.y0);
        if (g.travels) check(follow > 0, `twist ${twist}: the dragged blob follows the finger`);
        if (screenshotAt) await shot(screenshotAt);
      }
    }
    await page.mouse.up();
    const peak = await settle(burst);
    const after = await state();
    check(after.twists === before.twists + 1, `twist ${twist}: counted as one twist`);
    if (!expected.clears) {
      // (When a move clears the shell the game moves on, so there is no board left to compare.)
      check(after.board === expected.board, `twist ${twist} down ${down}: board matches the rules`);
      check(after.viewBoard === after.board, `twist ${twist}: view matches the rules`);
    }
    return { peak, popped: expected.popped, steps: expected.steps, clears: expected.clears };
  };

  /** Finish the current stage by asking the solver for each move and performing it by drag. */
  const playWithSolver = async (limit = 40) => {
    for (let n = 0; n < limit; n++) {
      const st = await state();
      if (st.cleared) return true;
      const moves = await page.evaluate(() => window.__meltcube.solve());
      if (!moves || moves.length === 0) return false;
      if (!(await play(moves[0]))) return false;
    }
    return (await state()).cleared;
  };

  // ---- 1. Menus: home, level select, settings that persist.
  await openUrl('');
  let s = await state();
  check(s.screen === 'menu' && (await page.locator('#home').isVisible()), 'the game opens on the home screen');
  check((await page.locator('#journeySub').textContent()).startsWith('Level 1'), 'Journey starts at level 1');
  await page.waitForTimeout(1200);
  await shot('00-home');
  await page.locator('#openLevels').click();
  check(await page.locator('#levels').isVisible(), 'level select opens');
  check((await page.locator('#levelGrid button').count()) >= 80, 'level select lists the 80 built-in levels');
  check(await page.locator('#levelGrid button[data-level="2"]').isDisabled(), 'levels past the first are locked at the start');
  await shot('00-levels');
  await page.locator('#levels [data-close]').click();
  await page.locator('#openSettings').click();
  await page.locator('#setSound').uncheck();
  await page.locator('#setMotion').check();
  await shot('00-settings');
  await openUrl('');
  await page.locator('#openSettings').click();
  check(!(await page.locator('#setSound').isChecked()), 'the sound setting persists across reloads');
  check((await state()).reduceMotion === true, 'the reduce-motion setting persists and is applied');
  await page.locator('#setSound').check();
  await page.locator('#setMotion').uncheck();
  await page.locator('#settings [data-close]').click();
  await page.locator('#playJourney').click();
  await page.waitForFunction(() => window.__meltcube.state().screen === 'game', null, { timeout: 30000 });
  check((await page.locator('#level').textContent()) === 'Level 1', 'the Journey button starts level 1');
  await page.locator('#back').click();
  check((await state()).screen === 'menu', 'the back button returns to the menu');

  // ---- 2. Play level 9 (four colours) to a three-star win along the stored solution.
  await open(9);
  await page.waitForFunction(() => window.__meltcube.state().art.worldLoaded, null, { timeout: 30000 }).catch(() => {});
  s = await state();
  console.log(`renderer backend: ${s.backend}`);
  const initial = s.board;
  await shot('01-start');
  check(s.art.models && s.art.shards > 0, `Blender models loaded (${s.art.shards} Core shards)`);
  check(s.art.worldLoaded, `backdrop world "${s.art.world}" loaded`);
  check(s.feel.eyes === s.blobs * 2, `every blob has two eyes (${s.feel.eyes} eyes, ${s.blobs} blobs)`);
  for (let i = 0; i < s.solution.length; i++) {
    const ok = await play(s.solution[i], {
      screenshotAt: i === 0 ? '02-ghost-preview' : null,
      burst: i === 0 ? '03-burst' : null,
    });
    check(ok, `level 9 move ${i + 1}: gesture found`);
    if (ok && ok.popped > 0) {
      check(ok.peak.particles > 0, `move ${i + 1}: the fuse throws particles (peak ${ok.peak.particles})`);
      check(ok.peak.shake > 0 && ok.peak.punch > 0, `move ${i + 1}: the fuse shakes and punches the camera`);
    }
    if (i === 0) check((await state()).audio === 'running', 'audio unlocked by the first touch');
  }
  await page.waitForTimeout(600);
  s = await state();
  check(s.cleared, 'level 9 cleared by the stored solution');
  check(s.twists === s.par, `finished in par (${s.twists} / ${s.par})`);
  check(await page.locator('#win').isVisible(), 'win panel shown');
  check((await page.locator('#winStars').textContent()) === '★★★', 'three stars at par');
  check(s.unlocked === 10, 'clearing level 9 is saved and unlocks level 10');
  await shot('04-win');

  // ---- 3. Rewind (level 10, par 3): restart, undo, then scrub to the start.
  await page.locator('#winReplay').click();
  await settle();
  s = await state();
  check(s.twists === 0 && s.board === initial && s.timeline === 1, 'replay returns to the initial board');
  await open(10);
  s = await state();
  const start10 = s.board;
  check(s.solution.length >= 3, `level 10 needs at least three twists (par ${s.par})`);
  await play(s.solution[0]);
  const afterOne = (await state()).board;
  await play(s.solution[1]);
  await page.locator('#undo').click();
  await settle();
  s = await state();
  check(s.twists === 1 && s.board === afterOne, 'undo steps back one twist');
  await page.locator('#scrub').evaluate((el) => {
    el.value = '0';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  s = await state();
  check(s.twists === 0 && s.board === start10, 'scrubbing the timeline to 0 restores the start');
  check(s.timeline === 3, 'the rewound future stays on the timeline until a new twist');
  await page.locator('#restart').click();
  await settle();
  s = await state();
  check(s.twists === 0 && s.timeline === 1 && s.board === start10, 'restart clears the timeline');

  // ---- 4. Dead state: make a move that strands a colour, expect the warning and the pulse.
  await open(62);
  let trap = null;
  for (const twist of await page.evaluate(() => window.__meltcube.legalTwists())) {
    for (let down = 0; down < 6 && trap === null; down++) {
      const p = await page.evaluate(([t, d]) => window.__meltcube.preview(t, d), [twist, down]);
      if (p.stranded > 0) trap = twist * 6 + down;
    }
  }
  check(trap !== null, 'level 62 has a stranding move to test with');
  if (trap !== null) {
    check(await play(trap, { screenshotAt: '06-strand-warning' }), 'stranding move performed');
    check((await state()).dead, 'dead state detected');
    check((await page.locator('#timeline.pulse').count()) === 1, 'rewind control pulses in a dead state');
    await shot('07-dead-state');
    await page.locator('#undo').click();
    await settle();
    check(!(await state()).dead, 'undo leaves the dead state');
    check((await page.locator('#timeline.pulse').count()) === 0, 'pulse stops after rewinding');
  }

  // ---- 5. Hint: the solver's move, with the cube turned so the right face is down.
  await open(12);
  s = await state();
  await page.locator('#hint').click();
  await page.waitForTimeout(1500);
  await settle();
  s = await state();
  check(s.down === s.solution[0] % 6, 'hint turns the cube so the required face is down');
  await shot('08-hint');
  const solved = await page.evaluate(() => window.__meltcube.solve());
  check(Array.isArray(solved) && solved.length > 0, `solver worker answers (${solved ? solved.length : 'no'} moves)`);

  // ---- 6. Orbit: dragging the background changes which face is down, and is not a move.
  await open(9);
  const box = await page.locator('#stage').boundingBox();
  const downBefore = (await state()).down;
  await page.mouse.move(box.x + 40, box.y + 160);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 370, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  s = await state();
  check(s.down !== downBefore, `orbiting changes the down face (${downBefore} -> ${s.down})`);
  check(s.twists === 0, 'orbiting is not a move');

  // ---- 7. Reduce motion: no shake, no camera punch.
  await open(9, '&reduce-motion=1');
  s = await state();
  const calm = await play(s.solution[0]);
  check(calm && calm.peak.shake === 0 && calm.peak.punch === 0, 'reduce motion: no shake or camera punch');
  check(calm && calm.peak.particles > 0, 'reduce motion: the fuse itself still plays');

  // ---- 8. Idle hint: after 8 seconds without input a fusing slice shimmers; a touch dismisses it.
  await open(7);
  const tapBackground = async () => {
    await page.mouse.move(box.x + 30, box.y + 150);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(100);
  };
  await tapBackground(); // restart the idle clock at a known moment
  check((await state()).shimmering === 0, 'no shimmer right after a touch');
  await page.waitForTimeout(5500);
  check((await state()).shimmering === 0, 'still no shimmer after 5.5 s');
  await page.waitForFunction(() => window.__meltcube.state().shimmering > 0, null, { timeout: 9000 }).catch(() => {});
  s = await state();
  check(s.shimmering > 0, `a slice shimmers after 8 s idle (${s.shimmering} blobs)`);
  await page.mouse.move(box.x + 30, box.y + 150);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(100);
  check((await state()).shimmering === 0, 'touching the screen dismisses the shimmer');

  // ---- 9. Double shell (level 21): clearing the first shell forms the second.
  await open(21);
  s = await state();
  check(s.shells === 2 && s.shell === 0, 'level 21 has two shells');
  check((await page.locator('#shells i').count()) === 2, 'shell pips are shown');
  let sawSecond = false;
  for (let n = 0; n < 30; n++) {
    s = await state();
    if (s.shell === 1 && !sawSecond) {
      sawSecond = true;
      check(s.blobs > 0 && s.shellTwists === 0 && s.twists > 0, `second shell formed; ${s.twists} twists banked`);
      await shot('09-second-shell');
    }
    if (s.cleared) break;
    const moves = await page.evaluate(() => window.__meltcube.solve());
    if (!moves || !moves.length || !(await play(moves[0]))) break;
  }
  await page.waitForTimeout(600);
  s = await state();
  check(sawSecond && s.cleared, `both shells cleared in ${s.twists} twists (par ${s.par})`);
  check(await page.locator('#win').isVisible(), 'win panel shown after the last shell');

  // ---- 10. Stones (level 31): colours melt, stones crumble.
  await open(31);
  s = await state();
  const stones = (s.board.match(/7/g) || []).length;
  check(stones > 0 && s.feel.eyes === s.blobs * 2, `level 31 has ${stones} stones, and stones have no eyes`);
  await shot('10-stones');
  check(await playWithSolver(), 'stone level cleared');
  await page.waitForTimeout(600);
  s = await state();
  check(/^[.C]+$/.test(s.viewBoard), 'the stones crumble once the colours are gone');

  // ---- 11. Six colours (level 72) via solver hints.
  await open(72);
  check(await playWithSolver(), 'level 72 (six colours) cleared via the solver');
  await page.waitForTimeout(600);
  await shot('11-six-colours-win');

  // ---- 12. Daily Cube: generated on the device, two shells, shareable result, streak.
  await openUrl('&daily=2026-11-27');
  await page.waitForFunction(() => window.__meltcube.state().screen === 'game', null, { timeout: 120000 });
  await settle();
  s = await state();
  check(s.mode.kind === 'daily' && s.shells === 2 && s.par > 0, `Daily Cube generated on the device (par ${s.par})`);
  const dailyBoard = s.board;
  check(await playWithSolver(), 'Daily Cube cleared');
  await page.waitForTimeout(600);
  const share = await page.locator('#shareText').textContent();
  check(share.includes('MELTCUBE Daily 2026-11-27') && share.includes('twists (par'), 'a shareable result string is shown');
  console.log(share.split('\n').map((l) => `      | ${l}`).join('\n'));
  await page.locator('#winShare').click();
  await page.waitForTimeout(200);
  check(['Copied', 'Select the text to copy'].includes(await page.locator('#winShare').textContent()), 'share button responds');
  await shot('12-daily-win');
  await openUrl('&daily=2026-11-27');
  await page.waitForFunction(() => window.__meltcube.state().screen === 'game', null, { timeout: 120000 });
  check((await state()).board === dailyBoard, 'the Daily Cube is the same on reload');

  // ---- 13. A level beyond the built-in pack is generated on the device.
  await open(81);
  s = await state();
  check(s.screen === 'game' && s.par > 0 && s.blobs > 0, `level 81 generated on the device (par ${s.par})`);

  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);

  await browser.close();
  await server.close();
  console.log(failures.length === 0 ? '\nALL E2E CHECKS PASSED' : `\n${failures.length} FAILED`);
  process.exit(failures.length === 0 ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
