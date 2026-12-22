import './style.css';
import { Bot, SKILLS } from './core/bot';
import { biomeAt, BIOME_LENGTH, HAZARDS } from './core/course';
import { boonInfo } from './core/boons';
import { toolInfo } from './core/meta';
import { pace } from './core/physics';
import { Thumb } from './core/thumb';
import { goalText, LEVELS, type Level } from './core/levels';
import { Run, type GameEvent } from './core/run';
import { buzz, Sound } from './audio';
import { BIOME_LIST } from './render/biomes';
import { SKINS } from './render/kin';
import { loadKit } from './render/kit';
import { Pipeline, QUALITIES } from './render/pipeline';
import { View, type Pose } from './render/view';
import { bank, buyLevel, claim, daySeed, finishLevel, nextLevel, levelOf, load, perksOf, pickMate, settle, startPod, store, today, type RunEnd } from './save';
import { REVIVE_COST, Ui } from './ui';

const Q = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const boot = document.getElementById('boot')!, bar = document.getElementById('load')!, msg = document.getElementById('bootmsg')!;
const save = load(), sound = new Sound();
sound.apply(save.settings.sound, save.settings.music);
let run: Run | null = null, state: 'menu' | 'brief' | 'play' | 'paused' | 'dying' | 'won' | 'over' = 'menu', busy = false, marks: number[] = [], beat = 0, storm = 4, daily = false, dying = 0, slow = 0, menuS = 40, bot: Bot | null = null, banked = 0, frozen = false;
const losses: Record<number, number> = {}; let broke = 0;
const furthest: Record<number, number> = {}; // this visit's best tries, for the level you are stuck on
let view: View, pipe: Pipeline;

const ui = new Ui(save, {
  play: (d) => void start(d), level: (id) => void voyage(id), go: () => { if (state === 'brief') dive(); }, retry: () => void voyage(run?.level?.id ?? 0, true), help: () => void voyage(run?.level?.id ?? 0, true, true),
  map: () => { const id = run?.level?.id; rest(); ui.map(id !== undefined && nextLevel(save) !== id + 1 ? id : undefined); }, shop: () => { if (state !== 'menu') rest(); }, again: () => void start(daily), click: () => { sound.unlock(); sound.click(); },
  pause: () => { if (state === 'play') { state = 'paused'; ui.paused(run?.level ?? null); sound.suspend(true); } },
  resume: () => { state = 'play'; sound.suspend(false); ui.play(!!run?.level); input.lift(); },
  home: () => { rest(); ui.menu(); },
  revive: () => { if (!run || save.pearls < REVIVE_COST) return; save.pearls -= REVIVE_COST; store(save); run.revive(); state = 'play'; ui.play(!!run.level); ui.boons(run.boons, run.shells); input.lift(); },
  buy: (id) => { const k = SKINS.find((s) => s.id === id)!; if (!save.skins.includes(id)) { if (save.pearls < k.cost) { view.wear(k); return; } save.pearls -= k.cost; save.skins.push(id); sound.coin(); } save.skin = id; view.wear(k); store(save); },
  unpreview: () => { view.wear(SKINS.find((s) => s.id === save.skin)!); view.mate = save.mate; },
  upgrade: (u) => { if (buyLevel(save, u)) { sound.coin(); sound.ring(); buzz(save.settings.haptics, 20); store(save); } },
  mate: (m) => { const had = save.mates.includes(m); if (pickMate(save, m)) { if (had) sound.click(); else sound.rescue(); store(save); view.mate = save.mate; } else view.mate = m; },
  claim: () => { const p = claim(save); if (!p) return; sound.boon(); buzz(save.settings.haptics, [20, 30, 60]); store(save); view.mate = save.mate; view.wear(SKINS.find((s) => s.id === save.skin)!); },
  from: (w) => { save.start = Math.min(w, save.worlds); store(save); },
  set: (s) => { Object.assign(save.settings, s); store(save); sound.apply(save.settings.sound, save.settings.music); view.calm = save.settings.calm; if (s.quality) setQuality(); },
});

/** Back to the menus, with the next level's own sea behind them. */
function rest(): void {
  sound.suspend(false); const was = run?.level?.look, l = LEVELS[nextLevel(save)]!; run = null; bot = null; state = 'menu'; sound.heat = 0; sound.tune = l.tune; sound.rush = false; view.hold = false; void view.set(was && view.level?.look === was ? view.level : l, null);
}
/** Hides the change of scene, for as long as the new sky takes to arrive. */
async function change(level: Level | null, r: Run): Promise<void> {
  ui.curtain(true); await new Promise((done) => setTimeout(done, 190)); await view.set(level, r.stage); ui.hide();
}
async function voyage(id: number, straight = false, help = false): Promise<void> {
  if (busy) return; busy = true; daily = false; sound.unlock(); sound.suspend(false); const l = LEVELS[id]!, r = Run.voyage(l, perksOf(save));
  try { await change(l, r); } finally { busy = false; }
  if (help) r.shells++;
  run = r; view.mate = save.mate; banked = 0; dying = 0; slow = 0; beat = 0; input.lift(); sound.tune = l.tune; sound.heat = 0.1; sound.rush = false;
  marks = r.stage!.prizes.map((q) => r.course.items.find((i) => i.id === q)!.s / r.stage!.finish);
  const at = Number(Q.get('at')); if (at) { r.body.s = at; r.course.prune(at - 10); } bot = Q.has('bot') ? new Bot(r, SKILLS.expert, Math.random) : null;
  view.hold = !straight; if (straight) dive(); else { state = 'brief'; ui.brief(l); } advance(0.016); ui.curtain(false);
}
/** The card is gone and the kin is off. */
function dive(): void { if (!run?.level) return; view.hold = false; view.open(); state = 'play'; input.lift(); ui.play(true); ui.place(run.level.name, goalText(run.level)); if (run.level.chase) { sound.roar(); buzz(save.settings.haptics, [80, 40, 120]); } }

async function start(d: boolean): Promise<void> {
  if (busy) return; busy = true; daily = d; sound.unlock(); sound.suspend(false);
  const from = d ? 0 : Math.min(save.start, save.worlds) * BIOME_LENGTH; view.mate = d ? null : save.mate;
  const r = new Run(d ? daySeed(today()) : Number(Q.get('seed')) || (Math.random() * 2 ** 31) | 0, d ? 1 : startPod(save), perksOf(save, d), from); try { await change(null, r); } finally { busy = false; } run = r; view.hold = false; sound.tune = biomeAt(from); setTimeout(() => ui.curtain(false), 60);
  const at = Number(Q.get('at')); if (at) { run.body.s = at; run.course.extend(at + 260); run.course.prune(at + 30); }
  bot = Q.has('bot') ? new Bot(run, SKILLS.expert, Math.random) : null;
  banked = 0; state = 'play'; dying = 0; slow = 0; view.reset(); input.lift(); ui.play(); ui.boons(run.boons, run.shells); ui.place(BIOME_LIST[biomeAt(run.body.s) % 4]!.name, d ? 'Daily tide: everyone swims the same course today' : BIOME_LIST[biomeAt(run.body.s) % 4]!.line);
}

/** The end of a level, won or lost. */
function settleLevel(): void {
  if (!run?.level) return; const l = run.level, st = run.stats, won = run.won, end: RunEnd = { score: 0, metres: Math.floor(run.body.s), biome: 0 };
  const found = st.pearls - banked, extra = Math.round(found * 0.1 * levelOf(save, 'purse')); bank(save, found + extra); banked = st.pearls; save.runs++;
  const haul = won ? finishLevel(save, l.id, run.prizes, run.time) : null, goals = run.revived && !won ? [] : settle(save, st, end), best = furthest[l.id] ?? 0; store(save); state = 'over'; sound.heat = won ? 0.35 : 0.1;
  const r = { level: l, prizes: run.prizes, hearts: Math.max(0, run.hearts), pearls: st.pearls + extra, haul, goals, time: run.time, progress: run.progress, best, lost: run.lost, got: run.got, need: run.need, canRevive: !won && !run.revived && run.lost !== 'short' && save.pearls >= REVIVE_COST, help: (losses[l.id] = won ? 0 : (losses[l.id] ?? 0) + 1) >= 3 };
  furthest[l.id] = Math.max(best, run.progress); if (won) { ui.won(r); run.prizes.forEach((_, k) => setTimeout(() => { sound.star(k + 1); buzz(save.settings.haptics, 18); }, 400 + k * 280)); } else ui.failed(r);
}
function finish(): void {
  if (!run) return; if (run.level) return settleLevel(); const st = run.stats, end: RunEnd = { score: Math.floor(run.score), metres: Math.floor(run.body.s - run.from), biome: biomeAt(run.body.s) };
  // after a second wind only bank what is new
  const found = st.pearls - banked, extra = daily ? 0 : Math.round(found * 0.1 * levelOf(save, 'purse')); bank(save, found + extra); banked = st.pearls;
  const best = end.score > save.best; if (best) save.best = end.score; save.runs++;
  if (daily) { const t = today(); if (save.daily.day !== t) save.daily = { day: t, best: 0 }; save.daily.best = Math.max(save.daily.best, end.score); }
  const goals = run.revived ? [] : settle(save, st, end); store(save); state = 'over'; sound.heat = 0.1; sound.rush = false;
  ui.over({ score: end.score, best, metres: end.metres, pearls: st.pearls, pod: st.maxPod, rings: st.rings, perfect: st.perfect, place: BIOME_LIST[end.biome % 4]!.name, goals, short: save.best - end.score, boons: run.boons, canRevive: !run.revived && save.pearls >= REVIVE_COST, daily, extra });
}

// ---- one-thumb input: the kin goes where the thumb goes (the rules are in core/thumb.ts)
const thumb = new Thumb();
const input = { id: -1, keys: new Set<string>(), lift(): void { this.id = -1; this.keys.clear(); thumb.drop(); ui.thumb(null); run?.release(); } };
const sweep = (): number => Math.min(innerWidth, 480);
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock(); if (state !== 'play' || !run || e.button > 0) return;
  if (input.id >= 0) { run.tap(); return; } // a tap with a second finger, without letting go
  input.id = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
  thumb.gain = { calm: 0.72, normal: 1, quick: 1.4 }[save.settings.touch]; thumb.down(e.clientX, e.clientY, e.timeStamp / 1000, run); ui.thumb(e.clientX, e.clientY);
});
addEventListener('pointermove', (e) => { if (e.pointerId !== input.id || !run || state !== 'play') return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) thumb.move(q.clientX, q.clientY, q.timeStamp / 1000, sweep(), run); ui.thumb(e.clientX, e.clientY); });
for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, (e) => { if (e.pointerId !== input.id) return; input.id = -1; ui.thumb(null); if (run) thumb.up(e.timeStamp / 1000, run); });
addEventListener('keydown', (e) => {
  if (e.repeat) return; const k = e.key;
  if (k === 'Escape' || k === 'p') { if (state === 'play') document.getElementById('pause')!.click(); else if (state === 'paused') document.querySelector<HTMLElement>('[data-do=resume]')?.click(); return; }
  if (state === 'play' && run) { if ([' ', 'ArrowDown', 's'].includes(k)) { e.preventDefault(); run.press(); } if (['ArrowUp', 'w'].includes(k)) { run.release(); run.flick(); } if (k === 'Shift' || k === 'x') run.tap(); input.keys.add(k); }
  else if ((k === ' ' || k === 'Enter') && (state === 'menu' || state === 'over' || state === 'brief') && document.activeElement === document.body) document.querySelector<HTMLElement>('#sheet .big')?.click();
});
addEventListener('keyup', (e) => { input.keys.delete(e.key); if ([' ', 'ArrowDown', 's'].includes(e.key)) run?.release(); });
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') document.getElementById('pause')!.click(); else sound.suspend(true); } else if (state !== 'paused') sound.suspend(false); });

// ---- first-run coaching: one hint at a time, gone once you have done it
const learned = (k: string): boolean => save.seen.includes(k);
const learn = (k: string): void => { if (!learned(k)) { save.seen.push(k); store(save); } };
let moved = 0, rolled = false;
function coach(dt: number): void {
  if (!run || bot) return ui.hint(null); const b = run.body; moved += Math.abs(b.vx) * dt;
  if (!learned('launch')) { ui.hint('Swipe up to jump'); if (b.air && b.y > 1.5) learn('launch'); }
  else if (!learned('pull')) { ui.hint(b.air ? null : 'Drag down to dive'); if (b.y < -4) { learn('pull'); moved = 0; } }
  else if (!learned('stream') && run.course.items.some((i) => i.kind === 'flow' && !i.done && i.s < b.s + 40)) ui.hint('Stay inside the bright water');
  else if (!learned('slide')) { ui.hint('Slide left and right to steer'); if (moved > 9) learn('slide'); }
  else if (!learned('entry')) { if (run.stats.perfect > 0) learn('entry'); else if (b.air && b.vy < 0 && b.airTime > 0.35) ui.hint('Pull down just as you land'); else if (!b.air) ui.hint(null); }
  else if (!learned('surge') && run.level && run.surge >= 1 && !run.bag.length && !b.air && run.course.items.some((i) => !i.done && HAZARDS.has(i.kind) && i.s > b.s + 7 && i.s < b.s + 34 && Math.abs(i.x - b.x) < i.half + 2.2)) ui.hint('Tap to smash through');
  else if (!learned('flutter')) { if (run.stats.tricks > 0) learn('flutter'); else ui.hint(b.air && b.airTime > 0.15 && b.y > 1.5 ? 'Swipe up again to flutter' : null); }
  else if (!learned('tool') && run.bag.length) { ui.hint('Tap to use your tool'); }
  else if (!learned('roll')) { if (rolled) learn('roll'); else ui.hint(b.air && b.airTime > 0.15 && b.y > 2 ? 'Tap in the air to roll' : null); }
  else ui.hint(null);
}

const ROLLS = ['', 'Nice', 'Double', 'Triple', 'Wild'];
const PRAISE = ['Perfect dive', 'Perfect x2', 'Perfect x3', 'Unreal x4', 'Mythic x'];
function react(e: GameEvent): void {
  view.on(e, run!); const h = save.settings.haptics, lv = run!.level, tally = (): string => `${Math.min(run!.got, run!.need)} of ${run!.need}`;
  switch (e.type) {
    case 'pearl': sound.pearl(e.chain); if (e.chain % 25 === 0) ui.pop(`${e.chain} pearls in a row`, 'aqua'); break;
    case 'ring': sound.ring(); buzz(h, 12); if (lv?.goal.kind === 'hoops' && run!.got <= run!.need) ui.pop(tally(), 'aqua'); break;
    case 'rescue': sound.rescue(); buzz(h, [14, 30, 14]); ui.pop(lv ? (lv.goal.kind === 'rescue' ? tally() : 'Got one!') : e.pod >= 12 ? 'Full pod!' : `Pod of ${e.pod}`, 'pink'); break;
    case 'near': sound.near(); ui.pop('Close!', ''); break;
    case 'smash': sound.smash(); buzz(h, 25); if (e.item.kind === 'star') { slow = Math.max(slow, 0.07); ui.pop('Cracked it!', 'hot'); } else if (run!.surging > 0) { broke++; slow = Math.max(slow, 0.05); ui.pop(broke === 1 ? 'Smash!' : `Smash x${broke}`, broke > 1 ? 'huge' : 'hot'); } break;
    case 'surge': learn('surge'); broke = 0; sound.surge(); buzz(h, [30, 15, 50]); break;
    case 'full': sound.full(e.n); buzz(h, 14); if (e.n === 1) ui.pop('Surge ready', 'aqua'); break;
    case 'charge': sound.gift(); buzz(h, [12, 20, 12]); break;
    case 'clink': sound.clink(); ui.pop('Surge to break it', ''); break;
    case 'finale': if (lv) { sound.finale(); buzz(h, [50, 60, 50, 60, 120]); ui.place(lv.end.name, lv.end.line); ui.finale(); } break;
    case 'perfect': sound.perfect(e.streak); buzz(h, 22); slow = Math.max(slow, 0.05); ui.pop(e.tricks > 1 ? `${ROLLS[Math.min(4, e.tricks)]} trick dive` : e.streak < 5 ? PRAISE[e.streak - 1]! : PRAISE[4]! + e.streak, 'hot'); break;
    case 'hit': sound.hit(); buzz(h, [60, 40, 60]); slow = 0.16; if (lv) ui.pop(run!.hearts > 1 ? `${run!.hearts} hearts left` : run!.hearts === 1 ? 'Last heart!' : 'Ouch!', 'bad'); else if (run!.pod > 0 || e.lost) ui.pop(e.lost === 1 ? 'Lost one!' : `Lost ${e.lost}!`, 'bad'); break;
    case 'trick': if (e.kind !== 'up') rolled = true; sound.trick(e.n); buzz(h, 8); if (e.kind === 'up') ui.pop('Flutter', 'small'); break;
    case 'gift': sound.gift(); buzz(h, [12, 20, 12]); ui.pop(toolInfo(e.tool).name, 'aqua'); break;
    case 'use': learn('tool'); sound.use(e.tool); buzz(h, [30, 20, 60]); slow = Math.max(slow, e.tool === 'storm' ? 0.08 : 0.04); ui.pop(e.tool === 'storm' ? 'Thunderclap!' : toolInfo(e.tool).name + '!', 'hot'); break;
    case 'spent': sound.near(); break;
    case 'barrel': sound.barrel(); buzz(h, 24); if (e.tool) ui.pop(toolInfo(e.tool).name, 'aqua'); break;
    case 'chest': sound.chest(); buzz(h, [30, 20, 30, 20, 70]); slow = Math.max(slow, 0.06); ui.pop(`Treasure! +${e.n}`, 'huge'); break;
    case 'manta': sound.geyser(); sound.rescue(); buzz(h, [30, 20, 50]); ui.pop('Manta ride!', 'aqua'); break;
    case 'dismount': sound.trick(3); break;
    case 'mate': sound.near(); ui.pop('Pop!', 'hot'); break;
    case 'jump': sound.trick(1); buzz(h, 6); break;
    case 'whirl': sound.whirl(e.n); buzz(h, 6); break;
    case 'flow': learn('stream'); sound.flow(e.n); if (e.n % 3 === 0) buzz(h, 4); break;
    case 'ride': if (e.clean) { sound.ride(); buzz(h, [20, 20, 60]); slow = Math.max(slow, 0.05); ui.pop('Perfect ride!', 'huge'); } else { sound.ring(); ui.pop('Good ride', 'aqua'); } break;
    case 'geyser': sound.geyser(); buzz(h, [30, 20, 50]); ui.pop('Skyward!', 'hot'); break;
    case 'bell': sound.bell(e.n); buzz(h, [18, 20, 10]); if (e.n > 1) ui.pop(`Bounce x${e.n}`, 'pink'); break;
    case 'plate': sound.crack(); buzz(h, 28); slow = Math.max(slow, 0.04); break;
    case 'boon': { const i = boonInfo(e.boon); sound.boon(); buzz(h, [15, 25, 40]); ui.pop(e.level > 1 ? `${i.name} ${e.level}` : i.name, 'huge'); ui.boons(run!.boons, run!.shells); break; }
    case 'shield': sound.shield(); buzz(h, 45); slow = 0.12; ui.pop('Shell held!', 'aqua'); ui.boons(run!.boons, run!.shells); break;
    case 'coil': sound.roar(); buzz(h, [80, 40, 120]); if (!lv) { ui.place('The Great Serpent', 'Gather its stars to befriend it'); ui.stars(0); } break;
    case 'star': sound.star(e.got); buzz(h, 20); slow = Math.max(slow, 0.05); ui.stars(e.got); break;
    case 'coilEnd': if (lv) break; ui.stars(-1); if (e.bond) { sound.roar(); sound.ring(); buzz(h, [40, 30, 90]); ui.pop('Serpent befriended!', 'aqua'); } else ui.pop('It swims away', ''); break;
    case 'rush': sound.rushStart(); sound.rush = true; buzz(h, [20, 20, 60]); ui.pop('Tide Rush!', 'huge'); break;
    case 'rushEnd': sound.rush = false; break;
    case 'out': thumb.breach(); sound.out(Math.min(1, e.vy / 14)); break;
    case 'in': sound.splash(Math.min(1, -e.vy / 13)); break;
    case 'prize': sound.prize(e.got); buzz(h, [20, 20, 50]); slow = Math.max(slow, 0.07); ui.pop(e.got === 3 ? 'All three stars!' : 'Star!', 'huge'); break;
    case 'orb': sound.orb(); buzz(h, 18); if (run!.got <= run!.need) ui.pop(tally(), 'aqua'); break;
    case 'strike': sound.strike(); buzz(h, [60, 30, 120]); slow = Math.max(slow, 0.1); ui.pop(e.n >= 3 ? 'It lets go!' : e.n === 2 ? 'Strike two!' : 'Strike one!', 'huge'); break;
    case 'goal': sound.goal(); buzz(h, [20, 30, 60]); ui.place('That is enough!', 'Now reach the light'); break;
    case 'won': sound.won(); buzz(h, [40, 40, 40, 40, 120]); state = 'won'; dying = 0; input.lift(); ui.hint(null); ui.pop('You made it!', 'huge'); break;
    case 'lost': if (e.why === 'caught') { sound.roar(); buzz(h, [120, 40, 160]); } break;
    case 'biome': { if (lv) break; ui.boons(run!.boons, run!.shells); const b = BIOME_LIST[e.index % 4]!; ui.place(b.name, b.line); sound.tune = e.index; sound.ring(); break; }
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
let clock = 0, thick = 1;
function advance(dt: number): void {
  if (!(dt > 0)) return;
  let sim = dt; const door = state === 'play' && run ? run.gate : null, away = door && run ? door.s - run.body.s : 99;
  thick += ((away < 60 ? 0.6 : 1) - thick) * (1 - Math.exp(-7 * dt)); if (state === 'play') sim *= thick; // time thickens while you choose
  if (slow > 0) { slow -= dt; if (!save.settings.calm) sim *= 0.25; }
  if (run && state === 'brief') {
    clock += dt; const w = clock * 1.9; Object.assign(pose, { x: Math.sin(clock * 0.6) * 0.35, y: Math.sin(w) * 0.32 + 0.1, s: run.body.s, vx: Math.cos(clock * 0.6) * 0.4, vy: Math.cos(w) * 1.6, speed: 12, air: false }); view.frame(pose, run, dt, W / H); return;
  }
  if (run && state === 'won') {
    dying += dt; run.coast(sim); if (run.body.y < -1.2 || (!run.body.air && run.body.y > -0.4)) run.flick(); for (const e of run.events.splice(0)) if (e.type === 'in' || e.type === 'out') react(e); const b = run.body; run.targetX = Math.sin(dying * 1.6) * 2.4;
    Object.assign(pose, { x: b.x, y: b.y, s: b.s, vx: b.vx, vy: b.vy, speed: 16, air: b.air }); view.frame(pose, run, sim, W / H); if (dying > 2.5) settleLevel(); return;
  }
  if (run && (state === 'play' || state === 'dying')) {
    if (state === 'play') {
      bot?.update(); if (!bot) { const k = input.keys, d = (k.has('ArrowRight') || k.has('d') ? 1 : 0) - (k.has('ArrowLeft') || k.has('a') ? 1 : 0); if (d) run.targetX = Math.max(-6.4, Math.min(6.4, run.body.x + d * 3.4)); }
      run.reflex = Math.min(2.4, dt / Math.max(1e-4, sim)); run.step(sim); const ev = run.events.splice(0); for (const e of ev) react(e); coach(dt);
      ui.update(run.score, run.mult, run.stats.pearls, run.flow, run.rush / run.rushTime); ui.tools(run.bag, run.on, 1 + 0.12 * run.rank('tools') + (run.perks.mate === 'octo' ? 0.4 : 0), run.level ? run.surge : -1, run.surging > 0);
      if (run.level) { ui.level(run.level, { hearts: run.hearts + run.shells, got: run.got, need: run.need, progress: run.progress, prizes: run.prizes, gap: run.gap, marks, last: run.stage!.finale / run.stage!.finish }); ambience(dt); }
      const g = run.gate; ui.gate(g && g.s - run.body.s < 82 ? run.offers(g) : null, Run.lane(run.body.x), run);
      sound.heat = run.finale ? 1 : run.level ? Math.min(0.85, 0.3 + run.progress * 0.5 + (run.level.chase ? 0.3 : 0)) : Math.min(1, 0.25 + run.body.s / 1800 + run.pod * 0.04); sound.depth(run.body.y);
    }
    const b = run.body; if (state === 'dying') { dying += dt; if (dying > 1.15) finish(); }
    Object.assign(pose, { x: b.x, y: b.y, s: b.s, vx: b.vx, vy: b.vy, speed: pace(b) + b.boost, air: b.air });
    view.frame(pose, run, state === 'dying' ? dt * 0.4 : sim, W / H, state === 'dying' ? Math.min(1, dying) : 0);
  } else if (state === 'menu') {
    clock += dt; menuS += dt * 9; if (menuS > BIOME_LENGTH - 180) menuS = 40; const w = clock * 1.7;
    Object.assign(pose, { x: Math.sin(clock * 0.5) * 0.5, y: Math.sin(w) * 0.5 + 0.12, s: menuS, vx: Math.cos(clock * 0.5) * 0.6, vy: Math.cos(w) * 2.2, speed: 12, air: Math.sin(w) > 0.2 });
    view.star = ui.meeting; view.frame(pose, null, dt, W / H);
  } else if (run) view.frame(pose, run, state === 'over' ? dt * 0.15 : 0, W / H, state === 'over' ? 1 : 0);
}
/** Heartbeat when hunted, thunder when it storms. */
function ambience(dt: number): void {
  const l = run!.level!; if (l.chase) { const k = Math.max(0, 1 - run!.gap / 22); if (k > 0 && (beat -= dt) <= 0) { beat = 1 - 0.55 * k; sound.thump(0.35 + 0.65 * k); buzz(save.settings.haptics, 6); } }
  if (l.look === 'storm' && (storm -= dt) <= 0) { storm = 3 + Math.random() * 5; sound.thunder(0.5 + Math.random() * 0.5); }
}
let last = 0;
function loop(now: number): void { requestAnimationFrame(loop); const ms = Math.max(0, now - last); last = Math.max(last, now); // the first frame's stamp can predate our own clock
   if (frozen) return; govern(ms); advance(Math.min(0.05, ms / 1000)); }

async function main(): Promise<void> {
  pipe = new Pipeline(canvas); let p = 0; const bump = (v: number): void => { p = Math.max(p, v); bar.style.transform = `scaleX(${p})`; };
  const base = import.meta.env.BASE_URL, kit = await loadKit(`${base}assets/kit.json`, (f) => bump(0.05 + f * 0.6));
  view = new View(pipe, kit, base); view.calm = save.settings.calm; view.mate = save.mate; view.heard = (w, near) => sound.great(w, near); view.wear(SKINS.find((s) => s.id === save.skin) ?? SKINS[0]!);
  const first = BIOME_LIST[biomeAt(Number(Q.get('at')) || 0) % 4]!.id; await Promise.all([view.loadTextures(), view.loadSky('lagoon'), view.loadSky(first)]); bump(0.85); msg.textContent = 'Waking the kin';
  setQuality(); addEventListener('resize', resize); await new Promise((r) => setTimeout(r, 30));
  advance(0.016); bump(1); void view.set(LEVELS[nextLevel(save)]!, null); ui.menu(); boot.classList.add('off'); setTimeout(() => boot.remove(), 600);
  if (Q.has('debug')) addEventListener('wk-quality', () => { level = QUALITIES.findIndex((x) => x.name === new URLSearchParams(location.search).get('quality')); resize(); });
  if (Q.has('debug')) Object.assign(window, { wk: { view, pipe, ui, save, sound, start, voyage, dive, advance, get run() { return run; }, get state() { return state; }, freeze: (v: boolean) => (frozen = v) } });
  if (Q.has('level')) void voyage(Number(Q.get('level')) - 1, Q.has('play')); else if (Q.has('play')) void start(false);
  last = performance.now(); requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && import.meta.env.MODE === 'production' && Q.get('sw') !== '0' && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register(`${base}sw.js`).catch(() => undefined);
}
main().catch((e: unknown) => { console.error(e); msg.textContent = 'This device could not start the 3D view. Try updating your browser.'; });
