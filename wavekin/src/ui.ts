import { glyph } from './boonart';
import { BOONS, boonInfo, type Boon } from './core/boons';
import { SKINS } from './render/kin';
import { goalView, startPod, type Save, type Settings } from './save';

const I = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  pause: I('<rect x="6" y="5" width="4" height="14" rx="1.6"/><rect x="14" y="5" width="4" height="14" rx="1.6"/>'),
  kin: I('<path d="M3 13c3-6 9-8 14-5 1 .6 2 1.500 2.600 2.500L22 9l-.6 4.500L22 18l-2.600-1.700C15 21 6 20 3 13Z"/><circle cx="8" cy="12" r="1.500" fill="#fff"/>'),
  goal: I('<path d="m12 2.500 2.900 6 6.600.9-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.9Z"/>'),
  day: I('<path d="M5 5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm0 5v8h14v-8Z"/><rect x="7" y="2.500" width="2.600" height="4.500" rx="1.200"/><rect x="14.400" y="2.500" width="2.600" height="4.500" rx="1.200"/>'),
  gear: I('<path d="M10.300 2.500h3.400l.5 2.500 1.900.8 2.200-1.400 2.400 2.400-1.400 2.200.8 1.900 2.400.4v3.400l-2.400.5-.8 1.900 1.400 2.200-2.400 2.400-2.200-1.400-1.900.8-.5 2.400h-3.400l-.5-2.400-1.900-.8-2.200 1.400-2.400-2.400 1.400-2.200-.8-1.900-2.400-.5v-3.400l2.400-.4.8-1.900-1.400-2.200 2.400-2.400 2.200 1.400 1.900-.8Zm1.700 6a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z"/>'),
};
const PEARL = '<i class="pearl"></i>';
const fmt = (n: number): string => Math.floor(n).toLocaleString('en');
export interface Handlers { play(daily: boolean): void; pause(): void; resume(): void; home(): void; again(): void; revive(): void; buy(id: string): void; unpreview(): void; set(s: Partial<Settings>): void; click(): void }
export interface Result { score: number; best: boolean; metres: number; pearls: number; pod: number; rings: number; perfect: number; place: string; goals: { text: string; pay: number }[]; short: number; boons: Partial<Record<Boon, number>>; canRevive: boolean; daily: boolean }
export const REVIVE_COST = 100;

export class Ui {
  private el: HTMLElement;
  private hud!: HTMLElement; private sheet!: HTMLElement; private pops!: HTMLElement; private tip!: HTMLElement; private title!: HTMLElement;
  private q: Record<string, HTMLElement> = {}; private last: Record<string, string> = {};
  constructor(private save: Save, on: Handlers) {
    this.el = document.getElementById('ui')!;
    this.el.innerHTML = `<div id="hud" hidden><div class="l"><div id="score">0</div><div class="row"><span id="mult">x2</span><span id="pearls">${PEARL}<b>0</b></span></div><div id="boons"></div></div>
      <button id="pause" aria-label="Pause">${ICON.pause}</button><div id="flow"><i></i><em>Tide Rush</em></div></div>
      <div id="stars" hidden></div><div id="gate" hidden></div><div id="pops" aria-live="off"></div><div id="title" hidden></div><div id="tip" hidden></div><div id="sheet" hidden></div>`;
    const g = (i: string): HTMLElement => document.getElementById(i)!;
    this.hud = g('hud'); this.sheet = g('sheet'); this.pops = g('pops'); this.tip = g('tip'); this.title = g('title');
    for (const k of ['score', 'mult', 'pearls', 'flow', 'boons', 'stars', 'gate']) this.q[k] = g(k);
    g('pause').addEventListener('click', () => on.pause());
    this.sheet.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b || (b as HTMLButtonElement).disabled) return; on.click(); const [a, v] = b.dataset['do']!.split(':');
      switch (a) { case 'play': on.play(false); break; case 'daily': on.play(true); break; case 'again': on.again(); break; case 'home': on.home(); break; case 'resume': on.resume(); break; case 'revive': on.revive(); break; case 'kin': this.kin(); break; case 'goals': this.goals(); break; case 'settings': this.settings(); break; case 'menu': on.unpreview(); this.menu(); break; case 'buy': on.buy(v!); this.kin(v!); break; case 'toggle': { const k = v as 'sound' | 'music' | 'haptics' | 'calm'; on.set({ [k]: !this.save.settings[k] }); this.settings(); break; } case 'quality': on.set({ quality: v as Settings['quality'] }); this.settings(); break; }
    });
  }
  private show(cls: string, html: string): void { this.sheet.className = cls; this.sheet.innerHTML = html; this.sheet.hidden = false; }
  hide(): void { this.sheet.hidden = true; this.sheet.className = ''; this.sheet.innerHTML = ''; }
  get open(): boolean { return !this.sheet.hidden; }

  menu(): void {
    const s = this.save; this.hud.hidden = true; this.tip.hidden = true; this.title.hidden = true; this.pops.innerHTML = '';
    this.show('menu', `<div class="top"><span class="chip">${PEARL}${fmt(s.pearls)}</span>${s.best ? `<span class="chip">Best ${fmt(s.best)}</span>` : ''}</div>
      <h1 class="logo"><b>Wave</b><b>kin</b></h1><div class="gap"></div>
      <button class="big" data-do="play">Play</button>
      <nav><button data-do="kin">${ICON.kin}<span>Kin</span></button><button data-do="goals">${ICON.goal}<span>Goals</span></button><button data-do="daily">${ICON.day}<span>Daily tide</span></button><button data-do="settings">${ICON.gear}<span>Settings</span></button></nav>`);
  }
  private kin(look = ''): void {
    const s = this.save, was = this.sheet.querySelector('.cards')?.scrollLeft ?? 0;
    this.show('panel kin', `<header><button class="back" data-do="menu">Back</button><h2>Choose your kin</h2><span class="chip">${PEARL}${fmt(s.pearls)}</span></header><div class="gap"></div><div class="cards">${SKINS.map((k) => { const own = s.skins.includes(k.id), sel = s.skin === k.id; return `<button class="card${sel ? ' sel' : ''}${look === k.id && !own ? ' look' : ''}${!own && s.pearls < k.cost ? ' dear' : ''}" data-do="buy:${k.id}" style="--a:${k.back};--b:${k.belly};--c:${k.mark};--d:${k.fin};--e:${k.tip}"><i class="sw"></i><b>${k.name}</b><small>${sel ? 'Swimming' : own ? 'Choose' : PEARL + fmt(k.cost)}</small></button>`; }).join('')}</div>`);
    this.sheet.querySelector('.cards')!.scrollLeft = was;
  }
  private goalRows(): string { return this.save.goals.map((g) => { const v = goalView(g); return `<li><div><b>${v.text}</b><span>${PEARL}${v.pay}</span></div><i class="prog"><u style="width:${(v.got / v.need) * 100}%"></u></i><small>${fmt(v.got)} of ${fmt(v.need)}</small></li>`; }).join(''); }
  private goals(): void { const n = 5 - (this.save.done % 5); this.show('panel', `<header><button class="back" data-do="menu">Back</button><h2>Goals</h2><span class="chip">${this.save.done} done</span></header><ul class="goals">${this.goalRows()}</ul><p class="note">${startPod(this.save) < 4 ? `Finish ${n} more to start every run with a bigger pod.` : 'You start every run with a full family of four.'}</p>`); }
  private settings(): void {
    const s = this.save.settings, t = (k: 'sound' | 'music' | 'haptics' | 'calm', n: string): string => `<button class="tog" role="switch" aria-checked="${s[k]}" data-do="toggle:${k}"><span>${n}</span><i></i></button>`;
    this.show('panel', `<header><button class="back" data-do="menu">Back</button><h2>Settings</h2><span></span></header>${t('sound', 'Sound effects')}${t('music', 'Music')}${t('haptics', 'Vibration')}${t('calm', 'Reduce motion')}<div class="seg"><span>Graphics</span><div>${(['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => `<button data-do="quality:${q}" aria-pressed="${s.quality === q}">${q[0]!.toUpperCase() + q.slice(1)}</button>`).join('')}</div></div>`);
  }
  paused(): void { this.show('panel mid', `<h2>Paused</h2><button class="big" data-do="resume">Keep swimming</button><button class="soft" data-do="again">Start over</button><button class="soft" data-do="home">Home</button>`); }
  over(r: Result): void {
    this.hud.hidden = true; this.tip.hidden = true;
    this.show('panel over', `<p class="where">${r.daily ? 'Daily tide, ' : ''}${fmt(r.metres)} m, ${r.place}</p><div class="total${r.best ? ' best' : ''}"><small>${r.best ? 'New best!' : 'Score'}</small><strong id="tot">0</strong>${!r.best && r.short > 0 && r.short < r.score * 0.6 ? `<em>Only ${fmt(r.short)} short of your best</em>` : ''}</div>${Object.keys(r.boons).length ? `<div class="build">${this.chips(r.boons)}</div>` : ''}
      <div class="stats"><span>${PEARL}<b>${fmt(r.pearls)}</b>pearls</span><span><b>${r.pod}</b>biggest pod</span><span><b>${r.rings}</b>rings</span><span><b>${r.perfect}</b>perfect dives</span></div>
      ${r.goals.length ? `<ul class="won">${r.goals.map((g) => `<li>${g.text}<span>${PEARL}+${g.pay}</span></li>`).join('')}</ul>` : `<ul class="goals mini">${this.goalRows()}</ul>`}
      <button class="big" data-do="again">Again</button><div class="two">${r.canRevive ? `<button class="soft" data-do="revive">Second wind ${PEARL}${REVIVE_COST}</button>` : ''}<button class="soft" data-do="home">Home</button></div>`);
    const el = document.getElementById('tot')!, t0 = performance.now(); const tick = (): void => { if (!el.isConnected) return; const k = Math.min(1, (performance.now() - t0) / 900); el.textContent = fmt(r.score * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(tick); }; tick();
  }
  play(): void { this.hide(); this.hud.hidden = false; this.last = {}; this.pops.innerHTML = ''; this.q['boons']!.innerHTML = ''; this.stars(-1); this.q['gate']!.hidden = true; }
  private put(k: string, v: string, f: () => void): void { if (this.last[k] !== v) { this.last[k] = v; f(); } }
  update(score: number, mult: number, pearls: number, flow: number, rush: number): void {
    this.put('score', fmt(score), () => { const e = this.q['score']!; e.textContent = fmt(score); e.style.fontSize = score >= 1e5 ? 'clamp(24px,7.200vw,56px)' : score >= 1e4 ? 'clamp(28px,8.600vw,56px)' : ''; });
    this.put('mult', `x${mult}`, () => { const e = this.q['mult']!; e.textContent = `x${mult}`; e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); });
    this.put('pearls', `${pearls}`, () => (this.q['pearls']!.lastElementChild!.textContent = `${pearls}`));
    const w = Math.round((rush > 0 ? rush : flow) * 200) / 2; this.put('flow', `${w}${rush > 0}`, () => { const e = this.q['flow']!; (e.firstElementChild as HTMLElement).style.transform = `scaleX(${w / 100})`; e.classList.toggle('on', rush > 0); });
  }
  /** Cards for the Tide Gate ahead, in the same order as its curtains. */
  gate(offers: Boon[] | null, lane: number, run: { has(b: Boon): number }): void {
    const g = this.q['gate']!; if (!offers) { if (!g.hidden) g.hidden = true; return; }
    this.put('gate', offers.join(), () => { g.innerHTML = offers.map((b) => { const i = boonInfo(b), n = run.has(b); return `<div style="--c:${i.colour}"><i>${glyph(b)}</i><b>${i.name}</b><span>${i.line}</span><em>${'<u class="f"></u>'.repeat(n)}<u class="n"></u>${'<u></u>'.repeat(i.max - n - 1)}</em></div>`; }).join(''); this.last['lane'] = ''; });
    g.hidden = false; this.put('lane', `${lane}`, () => [...g.children].forEach((c, k) => c.classList.toggle('on', k === lane)));
  }
  boons(have: Partial<Record<Boon, number>>, shells: number): void { this.q['boons']!.innerHTML = this.chips(have, shells); }
  private chips(have: Partial<Record<Boon, number>>, shells = 9): string { return BOONS.filter((b) => have[b.id]).map((b) => { const n = b.id === 'shell' ? Math.min(shells, have[b.id]!) : have[b.id]!; return `<i class="${n ? '' : 'out'}" style="--c:${b.colour}" title="${b.name}">${glyph(b.id)}${n > 1 ? `<b>${n}</b>` : ''}</i>`; }).join(''); }
  stars(got: number): void { const e = this.q['stars']!; e.hidden = got < 0; if (got >= 0) e.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < got ? 'got' : ''}${i === got - 1 ? ' new' : ''}">${ICON.goal}</i>`).join(''); }
  pop(text: string, cls = ''): void { while (this.pops.childElementCount > 2) this.pops.firstElementChild!.remove(); const d = document.createElement('div'); d.className = cls; d.textContent = text; this.pops.append(d); setTimeout(() => d.remove(), 1000); }
  place(name: string, line: string): void { this.title.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = name; s.textContent = line; this.title.append(b, s); this.title.hidden = false; this.title.className = ''; void this.title.offsetWidth; this.title.className = 'go'; }
  hint(t: string | null): void { if (t === null) { this.tip.hidden = true; return; } if (this.tip.textContent !== t || this.tip.hidden) { this.tip.textContent = t; this.tip.hidden = false; } }
}
