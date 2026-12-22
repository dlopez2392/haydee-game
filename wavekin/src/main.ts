import './style.css';
import { Bot, SKILLS } from './core/bot';
import { biomeAt, BIOME_LENGTH } from './core/course';
import { cruise } from './core/physics';
import { Run, RUSH_TIME, type GameEvent } from './core/run';
import { buzz, Sound } from './audio';
import { BIOME_LIST } from './render/biomes';
import { SKINS } from './render/kin';
import { loadKit } from './render/kit';
import { Pipeline, QUALITIES } from './render/pipeline';
import { View, type Pose } from './render/view';
import { daySeed, load, settle, startPod, store, today, type RunEnd } from './save';
import { REVIVE_COST, Ui } from './ui';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const boot = document.getElementById('boot')!, bar = document.getElementById('load')!, msg = document.getElementById('bootmsg')!;
const save = load(), sound = new Sound();
sound.apply(save.settings.sound, save.settings.music);
let run: Run | null = null, state: 'menu' | 'play' | 'paused' | 'dying' | 'over' = 'menu', daily = false, dying = 0, slow = 0, menuS = 40, bot: Bot | null = null, banked = 0, frozen = false;
let view: View, pipe: Pipeline;

const ui = new Ui(save, {
  play: (d) => start(d), again: () => start(daily), click: () => { sound.unlock(); sound.click(); },
  pause: () => { if (state === 'play') { state = 'paused'; ui.paused(); sound.suspend(true); } },
  resume: () => { state = 'play'; sound.suspend(false); ui.play(); input.lift(); },
  home: () => { sound.suspend(false); run = null; state = 'menu'; sound.heat = 0; sound.tune = 0; sound.rush = false; view.reset(); ui.menu(); },
  revive: () => { if (!run || save.pearls < REVIVE_COST) return; save.pearls -= REVIVE_COST; store(save); run.revive(); state = 'play'; ui.play(); input.lift(); },
  buy: (id) => { const k = SKINS.find((s) => s.id === id)!; if (!save.skins.includes(id)) { if (save.pearls < k.cost) { view.wear(k); return; } save.pearls -= k.cost; save.skins.push(id); sound.coin(); } save.skin = id; view.wear(k); store(save); },
  unpreview: () => view.wear(SKINS.find((s) => s.id === save.skin)!),
  set: (s) => { Object.assign(save.settings, s); store(save); sound.apply(save.settings.sound, save.settings.music); view.calm = save.settings.calm; if (s.quality) setQuality(); },
});

function start(d: boolean): void {
  daily = d; sound.unlock(); sound.suspend(false);
  run = new Run(d ? daySeed(today()) : Number(Q.get('seed')) || (Math.random() * 2 ** 31) | 0, d ? 1 : startPod(save));
  const at = Number(Q.get('at')); if (at) { run.body.s = at; run.course.extend(at + 260); run.course.prune(at + 30); }
  bot = Q.has('bot') ? new Bot(run, SKILLS.expert, Math.random) : null;
  banked = 0; state = 'play'; dying = 0; slow = 0; view.reset(); input.lift(); ui.play(); ui.place(BIOME_LIST[biomeAt(run.body.s) % 4]!.name, d ? 'Daily tide: everyone swims the same course today' : BIOME_LIST[biomeAt(run.body.s) % 4]!.line);
}

function finish(): void {
  if (!run) return; const st = run.stats, end: RunEnd = { score: Math.floor(run.score), metres: Math.floor(run.body.s), biome: biomeAt(run.body.s) };
  // after a second wind only bank what is new
  save.pearls += st.pearls - banked; banked = st.pearls;
  const best = end.score > save.best; if (best) save.best = end.score; save.runs++;
  if (daily) { const t = today(); if (save.daily.day !== t) save.daily = { day: t, best: 0 }; save.daily.best = Math.max(save.daily.best, end.score); }
  const goals = run.revived ? [] : settle(save, st, end); store(save); state = 'over'; sound.heat = 0.1; sound.rush = false;
  ui.over({ score: end.score, best, metres: end.metres, pearls: st.pearls, pod: st.maxPod, rings: st.rings, perfect: st.perfect, place: BIOME_LIST[end.biome % 4]!.name, goals, canRevive: !run.revived && save.pearls >= REVIVE_COST, daily });
}

// ---- one-thumb input: touch to dive, slide to steer, let go to leap
const input = {
  id: -1, x0: 0, t0: 0, lastX: 0, slideAt: -9, keys: new Set<string>(),
  lift(): void { this.id = -1; this.keys.clear(); run?.release(); if (run) run.glide = false; },
};
canvas.addEventListener('pointerdown', (e) => { sound.unlock(); if (state !== 'play' || !run || input.id >= 0) return; input.id = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ } input.x0 = input.lastX = e.clientX; input.t0 = run.targetX; run.press(); });
addEventListener('pointermove', (e) => { if (e.pointerId !== input.id || !run) return; const reach = Math.min(innerWidth, 520); run.targetX = Math.max(-6.4, Math.min(6.4, input.t0 + ((e.clientX - input.x0) / reach) * 17)); if (Math.abs(run.targetX) >= 6.4) { input.x0 = e.clientX; input.t0 = run.targetX; } if (Math.abs(e.clientX - input.lastX) > reach * 0.012) { input.slideAt = performance.now(); input.lastX = e.clientX; } });
for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, (e) => { if (e.pointerId === input.id) { input.id = -1; run?.release(); } });
addEventListener('keydown', (e) => {
  if (e.repeat) return; const k = e.key;
  if (k === 'Escape' || k === 'p') { if (state === 'play') document.getElementById('pause')!.click(); else if (state === 'paused') document.querySelector<HTMLElement>('[data-do=resume]')?.click(); return; }
  if (state === 'play' && run) { if ([' ', 'ArrowDown', 's'].includes(k)) { e.preventDefault(); run.press(); } input.keys.add(k); }
  else if ((k === ' ' || k === 'Enter') && (state === 'menu' || state === 'over') && document.activeElement === document.body) document.querySelector<HTMLElement>('#sheet .big')?.click();
});
addEventListener('keyup', (e) => { input.keys.delete(e.key); if ([' ', 'ArrowDown', 's'].includes(e.key)) run?.release(); });
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') document.getElementById('pause')!.click(); else sound.suspend(true); } else if (state !== 'paused') sound.suspend(false); });

// ---- first-run coaching: one hint at a time, gone once you have done it
const learned = (k: string): boolean => save.seen.includes(k);
const learn = (k: string): void => { if (!learned(k)) { save.seen.push(k); store(save); } };
let heldFor = 0, moved = 0;
function coach(dt: number): void {
  if (!run || bot) return ui.hint(null); const b = run.body; heldFor = run.hold ? heldFor + dt : 0; moved += Math.abs(b.vx) * dt;
  if (!learned('dive')) { ui.hint('Touch and hold to dive'); if (heldFor > 0.4) learn('dive'); }
  else if (!learned('leap')) { ui.hint(run.hold ? 'Now let go to leap' : 'Hold to dive, let go to leap'); if (b.air && b.y > 2.5) { learn('leap'); moved = 0; } }
  else if (!learned('steer')) { ui.hint('Slide your thumb to steer'); if (moved > 9) learn('steer'); }
  else if (!learned('perfect')) { if (run.stats.perfect > 0) learn('perfect'); else if (b.air && b.vy < 0 && b.airTime > 0.4 && run.body.s > 260) ui.hint('Touch right as you hit the water'); else if (!b.air) ui.hint(null); }
  else ui.hint(null);
}

const PRAISE = ['Perfect dive', 'Perfect x2', 'Perfect x3', 'Unreal x4', 'Mythic x'];
function react(e: GameEvent): void {
  view.on(e, run!); const h = save.settings.haptics;
  switch (e.type) {
    case 'pearl': sound.pearl(e.chain); if (e.chain % 25 === 0) ui.pop(`${e.chain} pearls in a row`, 'aqua'); break;
    case 'ring': sound.ring(); buzz(h, 12); break;
    case 'rescue': sound.rescue(); buzz(h, [14, 30, 14]); ui.pop(e.pod >= 12 ? 'Full pod!' : `Pod of ${e.pod}`, 'pink'); break;
    case 'near': sound.near(); ui.pop('Close!', ''); break;
    case 'smash': sound.smash(); buzz(h, 25); break;
    case 'perfect': sound.perfect(e.streak); buzz(h, 22); slow = Math.max(slow, 0.05); ui.pop(e.streak < 5 ? PRAISE[e.streak - 1]! : PRAISE[4]! + e.streak, 'hot'); break;
    case 'hit': sound.hit(); buzz(h, [60, 40, 60]); slow = 0.16; if (run!.pod > 0 || e.lost) ui.pop(e.lost === 1 ? 'Lost one!' : `Lost ${e.lost}!`, 'bad'); break;
    case 'rush': sound.rushStart(); sound.rush = true; buzz(h, [20, 20, 60]); ui.pop('Tide Rush!', 'huge'); break;
    case 'rushEnd': sound.rush = false; break;
    case 'out': sound.out(Math.min(1, e.vy / 14)); break;
    case 'in': sound.splash(Math.min(1, -e.vy / 13)); break;
    case 'biome': { const b = BIOME_LIST[e.index % 4]!; ui.place(b.name, b.line); sound.tune = e.index; sound.ring(); break; }
    case 'over': sound.over(); state = 'dying'; dying = 0; input.lift(); ui.hint(null); break;
  }
}

// ---- quality: start high, measure real frames, step down (never up) until it holds
let level = 2, scale = 1, slowFor = 0, W = 0, H = 0;
function setQuality(): void { const q = (Q.get('quality') as typeof save.settings.quality | null) ?? save.settings.quality; if (q !== 'auto') { level = QUALITIES.findIndex((x) => x.name === q); scale = 1; } else { level = Math.min(level, 2); } resize(); }
function resize(): void { W = innerWidth; H = innerHeight; pipe.quality = QUALITIES[level]!; pipe.resize(W, H, scale); }
let acc = 0, frames = 0, settleT = 0;
function govern(ms: number): void {
  if (save.settings.quality !== 'auto' || Q.has('quality') || document.hidden) return; if (settleT > 0) { settleT -= ms; return; } if (ms > 250) return;
  acc += ms; if (++frames < 40) return; const avg = acc / frames; acc = frames = 0; slowFor = avg > 21 ? slowFor + 1 : 0;
  if (slowFor >= 2) { slowFor = 0; settleT = 700; if (avg > 34 && level > 0) level--; else if (scale > 0.8) scale -= 0.12; else if (level > 0) { level--; scale = 1; } else if (scale > 0.55) scale -= 0.1; else return; resize(); }
}

const pose: Pose = { x: 0, y: -0.2, s: 40, vx: 0, vy: 0, speed: 12, air: false };
let clock = 0;
function advance(dt: number): void {
  if (!(dt > 0)) return;
  let sim = dt; if (slow > 0) { slow -= dt; if (!save.settings.calm) sim *= 0.25; }
  if (run && (state === 'play' || state === 'dying')) {
    if (state === 'play') {
      bot?.update(); if (!bot) { const k = input.keys, d = (k.has('ArrowRight') || k.has('d') ? 1 : 0) - (k.has('ArrowLeft') || k.has('a') ? 1 : 0); if (d) run.targetX = Math.max(-6.4, Math.min(6.4, run.body.x + d * 3.4)); run.glide = performance.now() - input.slideAt < 170; }
      run.step(sim); const ev = run.events.splice(0); for (const e of ev) react(e); coach(dt);
      ui.update(run.score, run.mult, run.stats.pearls, run.flow, run.rush / RUSH_TIME);
      sound.heat = Math.min(1, 0.25 + run.body.s / 1800 + run.pod * 0.04); sound.depth(run.body.y);
    }
    const b = run.body; if (state === 'dying') { dying += dt; if (dying > 1.15) finish(); }
    Object.assign(pose, { x: b.x, y: b.y, s: b.s, vx: b.vx, vy: b.vy, speed: cruise(b.s) + b.boost, air: b.air });
    view.frame(pose, run, state === 'dying' ? dt * 0.4 : sim, W / H, state === 'dying' ? Math.min(1, dying) : 0);
  } else if (state === 'menu') {
    clock += dt; menuS += dt * 9; if (menuS > BIOME_LENGTH - 180) menuS = 40; const w = clock * 1.7;
    Object.assign(pose, { x: Math.sin(clock * 0.5) * 0.5, y: Math.sin(w) * 0.5 + 0.12, s: menuS, vx: Math.cos(clock * 0.5) * 0.6, vy: Math.cos(w) * 2.2, speed: 12, air: Math.sin(w) > 0.2 });
    view.frame(pose, null, dt, W / H);
  } else if (run) view.frame(pose, run, state === 'over' ? dt * 0.15 : 0, W / H, state === 'over' ? 1 : 0);
}
let last = 0;
function loop(now: number): void { requestAnimationFrame(loop); const ms = Math.max(0, now - last); last = Math.max(last, now); // the first frame's stamp can predate our own clock
   if (frozen) return; govern(ms); advance(Math.min(0.05, ms / 1000)); }

async function main(): Promise<void> {
  pipe = new Pipeline(canvas); let p = 0; const bump = (v: number): void => { p = Math.max(p, v); bar.style.transform = `scaleX(${p})`; };
  const base = import.meta.env.BASE_URL, kit = await loadKit(`${base}assets/kit.json`, (f) => bump(0.05 + f * 0.6));
  view = new View(pipe, kit, base); view.calm = save.settings.calm; view.wear(SKINS.find((s) => s.id === save.skin) ?? SKINS[0]!);
  const first = BIOME_LIST[biomeAt(Number(Q.get('at')) || 0) % 4]!.id; await Promise.all([view.loadTextures(), view.loadSky('lagoon'), view.loadSky(first)]); bump(0.85); msg.textContent = 'Waking the kin';
  setQuality(); addEventListener('resize', resize); await new Promise((r) => setTimeout(r, 30));
  advance(0.016); bump(1); ui.menu(); boot.classList.add('off'); setTimeout(() => boot.remove(), 600);
  if (Q.has('debug')) addEventListener('wk-quality', () => { level = QUALITIES.findIndex((x) => x.name === new URLSearchParams(location.search).get('quality')); resize(); });
  if (Q.has('debug')) Object.assign(window, { wk: { view, pipe, ui, save, sound, start, advance, get run() { return run; }, get state() { return state; }, freeze: (v: boolean) => (frozen = v) } });
  if (Q.has('play')) start(false);
  last = performance.now(); requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && import.meta.env.MODE === 'production' && Q.get('sw') !== '0' && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register(`${base}sw.js`).catch(() => undefined);
}
main().catch((e: unknown) => { console.error(e); msg.textContent = 'This device could not start the 3D view. Try updating your browser.'; });
