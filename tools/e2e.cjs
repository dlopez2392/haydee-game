/**
 * End-to-end playtest in a headless phone-sized browser, using real pointer drags.
 * Verifies: twisting by drag, ghost preview, resolve, win and stars, rewind, dead-state warning,
 * hint, and orbit changing "down". Screenshots land in tools/out/.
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
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));

  const state = () => page.evaluate(() => window.__meltcube.state());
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
  const open = async (level, extra = '') => {
    await page.goto(`http://localhost:${PORT}/?level=${level}&quality=low${extra}`);
    await page.waitForFunction(() => window.__meltcube, null, { timeout: 30000 });
    await page.waitForTimeout(400);
  };
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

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
        await page.mouse.move(box.x + 30, box.y + 110);
        await page.mouse.down();
        await page.mouse.move(box.x + 170, box.y + 110, { steps: 6 });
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
        check(follow > 0, `twist ${twist}: the dragged blob follows the finger`);
        if (screenshotAt) await shot(screenshotAt);
      }
    }
    await page.mouse.up();
    const peak = await settle(burst);
    const after = await state();
    check(after.board === expected.board, `twist ${twist} down ${down}: board matches the rules`);
    check(after.viewBoard === after.board, `twist ${twist}: view matches the rules`);
    check(after.twists === before.twists + 1, `twist ${twist}: counted as one twist`);
    return { peak, popped: expected.popped, steps: expected.steps };
  };

  // ---- 1. Play level 5 to a three-star win along the stored solution.
  await open(5);
  let s = await state();
  console.log(`renderer backend: ${s.backend}`);
  const initial = s.board;
  await page.waitForFunction(() => window.__meltcube.state().art.worldLoaded, null, { timeout: 30000 }).catch(() => {});
  s = await state();
  await shot('01-start');
  check(s.art.models && s.art.shards > 0, `Blender models loaded (${s.art.shards} Core shards)`);
  check(s.art.worldLoaded, `backdrop world "${s.art.world}" loaded`);
  const blobsAtStart = s.board.replace(/[.C]/g, '').length;
  check(s.feel.eyes === blobsAtStart * 2, `every blob has two eyes (${s.feel.eyes} eyes, ${blobsAtStart} blobs)`);
  for (let i = 0; i < s.solution.length; i++) {
    const ok = await play(s.solution[i], {
      screenshotAt: i === 0 ? '02-ghost-preview' : null,
      burst: i === 0 ? '03-burst' : null,
    });
    check(ok, `level 5 move ${i + 1}: gesture found`);
    if (ok && ok.popped > 0) {
      check(ok.peak.particles > 0, `move ${i + 1}: the fuse throws particles (peak ${ok.peak.particles})`);
      check(ok.peak.shake > 0 && ok.peak.punch > 0, `move ${i + 1}: the fuse shakes and punches the camera`);
    }
    if (i === 0) {
      await shot('03-after-first-twist');
      check((await state()).audio === 'running', 'audio unlocked by the first touch');
    }
  }
  await page.waitForTimeout(900);
  s = await state();
  check(s.cleared, 'level 5 cleared by the stored solution');
  check(s.twists === s.par, `finished in par (${s.twists} / ${s.par})`);
  check(await page.locator('#win').isVisible(), 'win panel shown');
  check((await page.locator('#winStars').textContent()) === '★★★', 'three stars at par');
  await shot('04-win');

  // ---- 2. Rewind: undo, then scrub to the start.
  await page.locator('#winReplay').click();
  await settle();
  s = await state();
  check(s.twists === 0 && s.board === initial && s.timeline === 1, 'restart returns to the initial board at once');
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
  check(s.twists === 0 && s.board === initial, 'scrubbing the timeline to 0 restores the start');
  check(s.timeline === 3, 'the rewound future stays on the timeline until a new twist');
  await shot('05-rewound');

  // ---- 3. Dead state: make a move that strands a colour, expect the warning and the pulse.
  await open(22);
  s = await state();
  let trap = null;
  const legal = await page.evaluate(() => window.__meltcube.legalTwists());
  for (const twist of legal) {
    for (let down = 0; down < 6 && !trap; down++) {
      const p = await page.evaluate(([t, d]) => window.__meltcube.preview(t, d), [twist, down]);
      if (p.stranded > 0) trap = twist * 6 + down;
    }
  }
  check(trap !== null, 'level 22 has a stranding move to test with');
  if (trap !== null) {
    const ok = await play(trap, { screenshotAt: '06-strand-warning' });
    check(ok, 'stranding move performed');
    s = await state();
    check(s.dead, 'dead state detected');
    check(await page.locator('#timeline.pulse').count() === 1, 'rewind control pulses in a dead state');
    await shot('07-dead-state');
    await page.locator('#undo').click();
    await settle();
    check(!(await state()).dead, 'undo leaves the dead state');
    check(await page.locator('#timeline.pulse').count() === 0, 'pulse stops after rewinding');
  }

  // ---- 4. Hint: the solver's move, with the cube turned so the right face is down.
  await open(12);
  s = await state();
  await page.locator('#hint').click();
  await page.waitForTimeout(1200);
  await settle();
  s = await state();
  check(s.down === s.solution[0] % 6, 'hint turns the cube so the required face is down');
  await shot('08-hint');
  // Off the stored line the hint comes from the solver worker.
  const solved = await page.evaluate(() => window.__meltcube.solve());
  check(Array.isArray(solved) && solved.length > 0, `solver worker answers (${solved ? solved.length : 'no'} moves)`);

  // ---- 5. Orbit: dragging the background changes which face is down, and is not a move.
  await open(4);
  const box = await page.locator('#stage').boundingBox();
  const downBefore = (await state()).down;
  await page.mouse.move(box.x + 40, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 330, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  s = await state();
  check(s.down !== downBefore, `orbiting changes the down face (${downBefore} -> ${s.down})`);
  check(s.twists === 0, 'orbiting is not a move');
  await shot('09-orbited');

  // ---- 5b. Reduce motion: no shake, no camera punch.
  await open(5, '&reduce-motion=1');
  s = await state();
  check(s.reduceMotion === true, 'reduce-motion flag is on');
  const calm = await play(s.solution[0]);
  check(calm && calm.peak.shake === 0 && calm.peak.punch === 0, 'reduce motion: no shake or camera punch');
  check(calm && calm.peak.particles > 0, 'reduce motion: the fuse itself still plays');

  // ---- 6. Idle hint: after 8 seconds without input a fusing slice shimmers; a touch dismisses it.
  await open(6);
  check((await state()).shimmering === 0, 'no shimmer at level start');
  await page.waitForTimeout(7000);
  check((await state()).shimmering === 0, 'still no shimmer after 7 s');
  await page.waitForFunction(() => window.__meltcube.state().shimmering > 0, null, { timeout: 8000 }).catch(() => {});
  s = await state();
  check(s.shimmering > 0, `a slice shimmers after 8 s idle (${s.shimmering} blobs)`);
  await shot('11-idle-shimmer');
  await page.mouse.move(box.x + 30, box.y + 110);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(100);
  check((await state()).shimmering === 0, 'touching the screen dismisses the shimmer');

  // ---- 7. Play a hard level (6 colours) to completion using the solver from each position.
  await open(28);
  let guard = 0;
  while (!(await state()).cleared && guard++ < 20) {
    const moves = await page.evaluate(() => window.__meltcube.solve());
    if (!moves || moves.length === 0) break;
    if (!(await play(moves[0]))) break;
  }
  await page.waitForTimeout(900);
  s = await state();
  check(s.cleared, `level 28 (6 colours) cleared via solver hints in ${s.twists} twists (par ${s.par})`);
  await shot('10-hard-level-win');

  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''}`);

  await browser.close();
  await server.close();
  console.log(failures.length === 0 ? '\nALL E2E CHECKS PASSED' : `\n${failures.length} FAILED`);
  process.exit(failures.length === 0 ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
