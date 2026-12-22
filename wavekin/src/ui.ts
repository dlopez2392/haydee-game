import { glyph } from './boonart';
import { BOONS, boonInfo, type Boon } from './core/boons';
import { MATES, MAX_LEVEL, PATH, toolInfo, TOOLS, UPGRADES, type Mate, type Tool, type Upgrade } from './core/meta';
import { levelPicture, PICTURE, skinPicture, THING } from './pictures';
import { CHAPTERS, chapterOf, goalText, LEVELS, PER_CHAPTER, type Level } from './core/levels';
import { FAR, HEARTS, SURGES, type Lost } from './core/run';
import { BIOME_LIST } from './render/biomes';
import { SKINS } from './render/kin';
import { canBefriend, canClaim, canUpgrade, chapterOpen, endlessOpen, ENDLESS_AT, goalView, levelOpen, nextLevel, starsOf, starTotal, wonLevel, type Haul, levelOf, nextCost, nextStep, startPod, type Save, type Settings } from './save';

const I = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  pause: I('<rect x="6" y="5" width="4" height="14" rx="1.6"/><rect x="14" y="5" width="4" height="14" rx="1.6"/>'),
  kin: I('<path d="M3 13c3-6 9-8 14-5 1 .6 2 1.500 2.600 2.500L22 9l-.6 4.500L22 18l-2.600-1.700C15 21 6 20 3 13Z"/><circle cx="8" cy="12" r="1.500" fill="#fff"/>'),
  goal: I('<path d="m12 2.500 2.900 6 6.600.9-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.9Z"/>'),
  day: I('<path d="M5 5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm0 5v8h14v-8Z"/><rect x="7" y="2.500" width="2.600" height="4.500" rx="1.200"/><rect x="14.400" y="2.500" width="2.600" height="4.500" rx="1.200"/>'),
  up: I('<path d="M12 2.500 21 11.500h-5V15H8v-3.500H3ZM8 17h8v4.500H8Z"/>'),
  friend: I('<path d="M12 21C5.500 16.500 2.500 13 2.500 8.900A5 5 0 0 1 12 6.700a5 5 0 0 1 9.500 2.200C21.500 13 18.500 16.500 12 21Z"/>'),
  heart: I('<path d="M12 21C5.500 16.500 2.500 13 2.500 8.900A5 5 0 0 1 12 6.700a5 5 0 0 1 9.500 2.200C21.500 13 18.500 16.500 12 21Z"/>'),
  lock: I('<path d="M7 10V7.500a5 5 0 0 1 10 0V10h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2.600 0h4.800V7.500a2.400 2.400 0 0 0-4.800 0Z"/>'),
  hoop: I('<path fill-rule="evenodd" d="M12 2.500a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19Zm0 4a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11Z"/>'),
  spark: I('<path d="M12 1.500 14.400 9.600 22.500 12l-8.100 2.400L12 22.500l-2.400-8.100L1.500 12l8.100-2.400Z"/>'),
  bolt: I('<path d="M13.800 1.500 4.500 13.600h5.700L8.600 22.500l10.900-13.300h-6.300Z"/>'),
  shell: I('<path fill-rule="evenodd" d="M12 2.500a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19Zm0 2.400a7.100 7.100 0 1 0 0 14.200 7.100 7.100 0 0 0 0-14.200Zm-3.400 1.800a2.200 1.400 0 1 1-.8 3.400 2.200 1.400 0 0 1 .8-3.400Z"/>'),
  flag: I('<path d="M5 2.500h2.500v1.200c4-1.700 6.500 1.800 11.500 0V14c-5 1.800-7.500-1.700-11.500 0v7.500H5Z"/>'),
  jaws: I('<path d="M2 4h20v5l-2.500 4.500L17 9l-2.500 5L12 9l-2.500 5L7 9l-2.500 4.500L2 9Zm0 16v-2l3-3.500L8 18l4-3.500L16 18l3-3.500 3 3.500v2Z"/>'),
  check: I('<path d="m9.500 18.500-6-6 2.500-2.500 3.500 3.500 8.500-8.500 2.500 2.500Z"/>'),
  gear: I('<path d="M10.300 2.500h3.400l.5 2.500 1.900.8 2.200-1.400 2.400 2.400-1.400 2.200.8 1.900 2.400.4v3.400l-2.400.5-.8 1.900 1.400 2.200-2.400 2.400-2.200-1.400-1.900.8-.5 2.400h-3.400l-.5-2.400-1.900-.8-2.200 1.400-2.400-2.400 1.400-2.200-.8-1.900-2.400-.5v-3.400l2.400-.4.8-1.900-1.400-2.200 2.400-2.400 2.200 1.400 1.900-.8Zm1.700 6a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z"/>'),
};
const PEARL = '<i class="pearl"></i>';
const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const fmt = (n: number): string => Math.floor(n).toLocaleString('en');
export interface Handlers { play(daily: boolean): void; level(id: number): void; go(): void; retry(): void; help(): void; pause(): void; resume(): void; home(): void; again(): void; revive(): void; map(): void; shop(): void; buy(id: string): void; unpreview(): void; upgrade(u: Upgrade): void; mate(m: Mate): void; claim(): void; from(world: number): void; set(s: Partial<Settings>): void; click(): void }
export interface Result { score: number; best: boolean; metres: number; pearls: number; pod: number; rings: number; perfect: number; place: string; goals: { text: string; pay: number }[]; short: number; boons: Partial<Record<Boon, number>>; canRevive: boolean; daily: boolean; extra: number }
export interface LevelResult { level: Level; prizes: readonly number[]; hearts: number; pearls: number; haul: Haul | null; goals: { text: string; pay: number }[]; time: number; progress: number; best: number; lost: Lost | null; got: number; need: number; canRevive: boolean; help: boolean }
export const REVIVE_COST = 100;
const GOAL_ICON = { reach: ICON.flag, escape: ICON.jaws, rescue: ICON.heart, hoops: ICON.hoop, orbs: ICON.spark };

export class Ui {
  private el: HTMLElement;
  private hud!: HTMLElement; private sheet!: HTMLElement; private pops!: HTMLElement; private tip!: HTMLElement; private title!: HTMLElement;
  private q: Record<string, HTMLElement> = {}; private last: Record<string, string> = {};
  constructor(private save: Save, on: Handlers) {
    this.el = document.getElementById('ui')!;
    this.el.innerHTML = `<div id="hud" hidden><div id="lv"><div id="hearts"></div><div id="track"><i></i><u></u><div></div></div><div id="goal"></div><div id="behind" hidden></div></div><div class="l"><div id="score">0</div><div class="row"><span id="mult">x2</span><span id="pearls">${PEARL}<b>0</b></span></div><div id="boons"></div></div>
      <button id="pause" aria-label="Pause">${ICON.pause}</button><div id="flow"><i></i><em>Tide Rush</em></div></div>
      <div id="edge"></div><div id="curtain"></div><div id="thumb"><i></i></div><div id="tools"></div><div id="stars" hidden></div><div id="gate" hidden></div><div id="pops" aria-live="off"></div><div id="title" hidden></div><div id="tip" hidden></div><div id="sheet" hidden></div>`;
    const g = (i: string): HTMLElement => document.getElementById(i)!;
    this.hud = g('hud'); this.sheet = g('sheet'); this.pops = g('pops'); this.tip = g('tip'); this.title = g('title');
    for (const k of ['score', 'mult', 'pearls', 'flow', 'boons', 'stars', 'gate', 'thumb', 'tools', 'hearts', 'track', 'goal', 'behind', 'edge', 'curtain']) this.q[k] = g(k);
    g('pause').addEventListener('click', () => on.pause());
    this.sheet.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b || (b as HTMLButtonElement).disabled) return; on.click(); const [a, v] = b.dataset['do']!.split(':');
      switch (a) { case 'play': on.play(false); break; case 'daily': on.play(true); break; case 'go': on.go(); break; case 'lv': on.level(Number(v)); break; case 'retry': on.retry(); break; case 'help': on.help(); break; case 'map': on.map(); break; case 'endless': this.endless(); break; case 'again': on.again(); break; case 'home': on.home(); break; case 'resume': on.resume(); break; case 'revive': on.revive(); break; case 'kin': this.kin(); break; case 'goals': this.goals(); break; case 'settings': this.settings(); break; case 'ups': on.shop(); this.ups(); break; case 'level': on.upgrade(v as Upgrade); this.ups(v); break; case 'friends': this.friends(); break; case 'mate': on.mate(v as Mate); this.friends(v as Mate); break; case 'path': this.path(); break; case 'claim': on.claim(); this.path(); break; case 'from': on.from(Number(v)); this.endless(); break; case 'menu': on.unpreview(); this.menu(); break; case 'buy': on.buy(v!); this.kin(v!); break; case 'toggle': { const k = v as 'sound' | 'music' | 'haptics' | 'calm'; on.set({ [k]: !this.save.settings[k] }); this.settings(); break; } case 'touch': on.set({ touch: v as Settings['touch'] }); this.settings(); break; case 'quality': on.set({ quality: v as Settings['quality'] }); this.settings(); break; }
    });
  }
  /** Whether the friends page is open: the view brings the friend up close. */
  meeting = false;
  private show(cls: string, html: string): void { this.meeting = html.includes('<h2>Friends'); this.sheet.className = cls; this.sheet.innerHTML = html; this.sheet.hidden = false; }
  hide(): void { this.sheet.hidden = true; this.sheet.className = ''; this.sheet.innerHTML = ''; }
  get open(): boolean { return !this.sheet.hidden; }

  menu(): void {
    const s = this.save, next = LEVELS[nextLevel(s)]!; this.hud.hidden = true; this.tip.hidden = true; this.title.hidden = true; this.edge(0); this.pops.innerHTML = ''; this.q['gate']!.hidden = true;
    this.show('menu', `<div class="top"><span class="chip">${PEARL}${fmt(s.pearls)}</span><span>${s.best ? `<span class="chip">Best ${fmt(s.best)}</span>` : ''}<button class="cog" data-do="settings" aria-label="Settings">${ICON.gear}</button></span></div>
      <h1 class="logo"><b>Wave</b><b>kin</b></h1><div class="gap"></div>
      <button class="big two-line" data-do="lv:${next.id}">Play<small>Level ${next.id + 1}: ${next.name}</small></button>
      <div class="two ways"><button class="soft" data-do="map">Map <b>${ICON.goal}${starTotal(s)}</b></button><button class="soft" data-do="endless"${endlessOpen(s) ? '' : ` disabled aria-label="Endless, opens after level ${ENDLESS_AT}"`}>${endlessOpen(s) ? 'Endless' : `${ICON.lock} Endless`}</button></div>${this.pathBar()}
      <nav>${this.tab('ups', PICTURE.dash, 'Upgrades', canUpgrade(s))}${this.tab('friends', PICTURE[s.mate ?? 'puffer'], 'Friends', canBefriend(s))}${this.tab('kin', skinPicture(s.skin), 'Kin', false)}${this.tab('goals', THING.medal, 'Goals', false)}</nav>`);
  }
  // ---- the Voyage: the map, what a level asks for, and how it went
  map(look = nextLevel(this.save)): void {
    const s = this.save, total = starTotal(s); this.hud.hidden = true; this.tip.hidden = true; this.title.hidden = true; this.edge(0);
    this.show('panel tall map', `<header><button class="back" data-do="home">Home</button><h2>Voyage</h2><span class="chip star">${ICON.goal}${total}<small>/${LEVELS.length * 3}</small></span></header><div class="rows">${CHAPTERS.map((c, k) => {
      const open = chapterOpen(s, k), need = c.stars - total, why = !chapterOpen(s, k - 1) || !wonLevel(s, k * PER_CHAPTER - 1) ? `Finish ${LEVELS[k * PER_CHAPTER - 1]?.name ?? ''} first` : `${need} more ${need === 1 ? 'star' : 'stars'} to open`;
      return `<section class="${open ? '' : 'shut'}"><h3>${c.name}<small>${open ? c.line : k ? `${ICON.lock}${why}` : ''}</small></h3><div class="shots">${LEVELS.filter((l) => chapterOf(l.id) === k).map((l) => { const can = levelOpen(s, l.id), n = starsOf(s, l.id); return `<button class="shot${l.id === look ? ' now' : ''}${l.boss || l.chase ? ' boss' : ''}" data-do="lv:${l.id}"${can ? '' : ' disabled'}><img src="${levelPicture(l.id)}" alt="" loading="lazy"><i>${can ? l.id + 1 : ICON.lock}</i><b>${l.name}</b><em>${wonLevel(s, l.id) ? this.three(n) : ''}</em></button>`; }).join('')}</div></section>`;
    }).join('')}</div>`);
    this.sheet.querySelector('.now')?.scrollIntoView({ block: 'center' });
  }
  private three(n: number, cls = ''): string { return Array.from({ length: 3 }, (_, i) => `<u class="${i < n ? 'got' : ''} ${cls}">${ICON.goal}</u>`).join(''); }
  /** The card before a level, over a live look at the place itself. */
  brief(l: Level): void {
    const had = this.save.voyage[l.id]?.stars ?? 0; this.hud.hidden = true; this.tip.hidden = true; this.title.hidden = true;
    this.show('brief', `<div class="top"><button class="back" data-do="map">Map</button></div><div class="gap"></div><div class="card2"><p>Level ${l.id + 1}</p><h2>${l.name}</h2><q>${l.line}</q>
      <div class="ask"><i>${GOAL_ICON[l.goal.kind]}</i><b>${goalText(l)}</b><span>${[0, 1, 2].map((k) => `<u class="${had & (1 << k) ? 'got' : ''}">${ICON.goal}</u>`).join('')}</span></div>
      ${l.fresh ? `<div class="fresh"><em>New</em><b>${l.fresh.name}</b><span>${l.fresh.line}</span></div>` : ''}<button class="big" data-do="go">Dive in</button></div>`);
  }
  /** Finished: the stars land one by one. */
  won(r: LevelResult): void {
    const l = r.level, all = this.save.voyage[l.id]?.stars ?? 0, h = r.haul!, last = l.id === LEVELS.length - 1, nx = l.id + 1, can = !last && levelOpen(this.save, nx); this.hud.hidden = true; this.tip.hidden = true;
    const miss = 3 - starsOf(this.save, l.id), gate = !last && !can ? CHAPTERS[chapterOf(nx)]! : null;
    this.show('panel over win', `<p class="where">Level ${l.id + 1}</p><h2>${l.name}</h2><div class="medals">${[0, 1, 2].map((k) => `<u class="${all & (1 << k) ? 'got' : ''}${r.prizes.includes(k) ? ' new' : ''}" style="--d:${0.25 + k * 0.28}s">${ICON.goal}</u>`).join('')}</div>
      <p class="note">${last && h.first ? 'You swam to the end of the world and back. Well done.' : gate ? `${gate.name} opens at ${gate.stars} stars. You have ${starTotal(this.save)}.` : miss ? `${miss} ${miss === 1 ? 'star is' : 'stars are'} still out there` : 'Every star found'}</p>
      <div class="stats three"><span>${PEARL}<b>${fmt(r.pearls)}</b>pearls</span><span><b>${r.hearts} of ${HEARTS}</b>hearts left</span><span><b>${clock(r.time)}</b>time</span></div>
      <ul class="won">${h.opened !== null ? `<li class="open">${CHAPTERS[h.opened]!.name} is open!</li>` : ''}${h.pay ? `<li>${h.first ? 'Level finished' : `${h.fresh} new ${h.fresh === 1 ? 'star' : 'stars'}`}<span>${PEARL}+${h.pay}</span></li>` : ''}${r.goals.map((g) => `<li>${g.text}<span>${PEARL}+${g.pay}</span></li>`).join('')}</ul>
      ${can ? `<button class="big two-line" data-do="lv:${nx}">Next<small>${LEVELS[nx]!.name}</small></button>` : gate || last ? '<button class="big" data-do="map">Map</button>' : ''}<div class="two"><button class="soft" data-do="retry">${miss ? 'Find the rest' : 'Swim it again'}</button>${can ? '<button class="soft" data-do="map">Map</button>' : ''}</div>`);
  }
  /** Lost: how close it was, and straight back in. */
  failed(r: LevelResult): void {
    const pc = Math.floor(r.progress * 100), left = r.need - r.got; this.hud.hidden = true; this.tip.hidden = true;
    const what = { reach: '', escape: '', rescue: left === 1 ? 'baby' : 'babies', hoops: left === 1 ? 'hoop' : 'hoops', orbs: left === 1 ? 'spark' : 'sparks' }[r.level.goal.kind];
    this.show('panel over fail', `<p class="where">Level ${r.level.id + 1}, ${r.level.name}</p><h2>${r.lost === 'caught' ? 'Caught!' : r.lost === 'short' ? 'Too many missed' : pc >= 85 ? 'So close!' : 'Out of hearts'}</h2>
      <div class="far"><i class="prog"><u style="width:${pc}%"></u></i><b style="left:${Math.max(6, Math.min(94, pc))}%">${pc}%</b></div><p class="note">${r.lost === 'short' ? `You had ${r.got} of ${r.need}. ${left} more ${what} would have done it` : r.progress > r.best && r.best > 0 ? 'Your furthest yet' : r.best < 1 && r.best > r.progress ? `Your furthest is ${Math.floor(r.best * 100)}%` : goalText(r.level)}</p>
      ${r.goals.length ? `<ul class="won">${r.goals.map((g) => `<li>${g.text}<span>${PEARL}+${g.pay}</span></li>`).join('')}</ul>` : ''}
      ${r.help ? `<button class="big two-line" data-do="help">Try with a shell<small>It takes the first hit for you</small></button><button class="soft" data-do="retry">Try again without</button>` : '<button class="big" data-do="retry">Try again</button>'}${r.canRevive ? `<button class="soft" data-do="revive">Carry on from here ${PEARL}${REVIVE_COST}</button>` : ''}<div class="two"><button class="soft" data-do="map">Map</button><button class="soft${canUpgrade(this.save) ? ' dot' : ''}" data-do="ups">Upgrades</button></div>`);
  }
  private endless(): void {
    const s = this.save;
    this.show('panel mid', `<h2>Endless</h2><p class="note">No finish, no hearts. How far can you take your pod?</p>${s.worlds ? `<div class="seg from"><div>${BIOME_LIST.slice(0, s.worlds + 1).map((b, i) => `<button data-do="from:${i}" aria-pressed="${s.start === i}">${b.name}</button>`).join('')}</div></div>` : ''}<button class="big two-line" data-do="play">Swim<small>${s.best ? `Best ${fmt(s.best)}` : 'Set your first best'}</small></button><button class="soft" data-do="daily">Daily tide</button><button class="soft" data-do="menu">Back</button>`);
  }
  /** What the level needs you to know, and nothing else. */
  level(l: Level, r: { hearts: number; got: number; need: number; progress: number; prizes: readonly number[]; gap: number; marks: readonly number[]; last: number }): void {
    this.put('hearts', `${r.hearts}`, () => { this.q['hearts']!.innerHTML = Array.from({ length: Math.max(HEARTS, r.hearts) }, (_, i) => `<i class="${i < r.hearts ? 'on' : i === r.hearts ? 'off' : 'gone'}">${ICON.heart}</i>`).join(''); });
    const p = Math.round(r.progress * 400) / 4; this.put('track', `${p}|${r.prizes.join()}`, () => { const e = this.q['track']!; if (!e.lastElementChild!.childElementCount) e.lastElementChild!.innerHTML = r.marks.map((m) => `<b style="left:${m * 100}%">${ICON.goal}</b>`).join('') + `<s style="left:${r.last * 100}%"></s><em>${ICON.flag}</em>`; [...e.querySelectorAll('b')].forEach((b, k) => b.classList.toggle('got', r.prizes.includes(k))); (e.children[0] as HTMLElement).style.width = `${p}%`; (e.children[1] as HTMLElement).style.left = `${p}%`; });
    this.put('goal', `${r.got}/${r.need}`, () => { const e = this.q['goal']!; e.hidden = !r.need; e.innerHTML = `${GOAL_ICON[l.goal.kind]}<b>${Math.min(r.got, r.need)}</b>/${r.need}`; e.className = r.got >= r.need ? 'done' : ''; if (r.got) { void e.offsetWidth; e.classList.add('bump'); } });
    const near = l.chase ? Math.max(0, 1 - r.gap / 20) : 0, m = Math.max(1, Math.round(r.gap)); this.put('behind', `${l.chase ? m : ''}`, () => { const e = this.q['behind']!; e.hidden = !l.chase; e.innerHTML = `${ICON.jaws}<b>${m} m</b><i><u style="width:${(1 - r.gap / FAR) * 100}%"></u></i>`; e.classList.toggle('hot', m < 12); });
    this.edge(near);
  }
  /** The last act: the bar's hot stretch lights up. */
  finale(): void { this.hud.classList.add('last'); }
  private edge(k: number): void { const v = `${Math.round(k * 20) / 20}`; this.put('edge', v, () => (this.q['edge']!.style.opacity = v)); }
  /** Covers the change of scene. */
  curtain(on: boolean): void { this.q['curtain']!.classList.toggle('on', on); }

  private tab(go: string, pic: string, name: string, dot: boolean): string { return `<button data-do="${go}"${dot ? ' class="dot"' : ''}><img src="${pic}" alt=""><span>${name}</span></button>`; }
  /** The next reward on the Pearl Path: always in sight, on the way in and on the way out. */
  private pathBar(): string {
    const s = this.save, n = nextStep(s); if (!n) return ''; const was = PATH[s.path - 1]?.at ?? 0, ready = canClaim(s);
    return `<button class="pathbar${ready ? ' ready' : ''}" data-do="path"><span><b>${n.name}</b><em>${ready ? 'Claim it!' : `${fmt(Math.min(s.earned, n.at))} of ${fmt(n.at)} ${PEARL}`}</em></span><i class="prog"><u style="width:${Math.max(3, Math.min(100, ((s.earned - was) / (n.at - was)) * 100))}%"></u></i></button>`;
  }
  private purse(): string { return `<span class="chip">${PEARL}${fmt(this.save.pearls)}</span>`; }
  private ups(just = ''): void {
    const s = this.save, was = this.sheet.querySelector('.rows')?.scrollTop ?? 0;
    this.show('panel tall', `<header><button class="back" data-do="menu">Back</button><h2>Upgrades</h2>${this.purse()}</header><div class="rows">${UPGRADES.map((u) => { const n = levelOf(s, u.id), c = nextCost(s, u.id); return `<div class="row2${just === u.id ? ' just' : ''}" style="--c:${u.colour}"><i class="lv"><img src="${PICTURE[u.id]}" alt=""><b>${n}</b></i><div><b>${u.name}</b><small>${u.line(Math.min(MAX_LEVEL, n + 1))}</small><em>${Array.from({ length: MAX_LEVEL }, (_, k) => `<u${k < n ? ' class="f"' : ''}></u>`).join('')}</em></div>${c === null ? '<span class="full">Full</span>' : `<button class="buy" data-do="level:${u.id}"${s.pearls < c ? ' disabled' : ''}>${PEARL}${fmt(c)}</button>`}</div>`; }).join('')}</div><p class="note">Upgrades last for good. The daily tide is swum without them.</p>`);
    this.sheet.querySelector('.rows')!.scrollTop = was;
  }
  private friends(look?: Mate): void {
    const s = this.save, was = this.sheet.querySelector('.cards')?.scrollLeft ?? 0, m = MATES.find((x) => x.id === (look ?? s.mate ?? 'turtle'))!, met = s.mates.includes(m.id);
    this.show('panel kin', `<header><button class="back" data-do="menu">Back</button><h2>Friends</h2>${this.purse()}</header><div class="gap"></div><p class="about"><b>${m.name}</b>${m.line}${met ? '' : m.cost ? '' : `. Waiting on the Pearl Path at ${fmt(PATH.find((p) => 'mate' in p.give && p.give.mate === m.id)!.at)}`}</p><div class="cards">${MATES.map((k) => { const own = s.mates.includes(k.id), sel = s.mate === k.id; return `<button class="card pal${sel ? ' sel' : ''}${m.id === k.id && !sel ? ' look' : ''}${!own && (!k.cost || s.pearls < k.cost) ? ' dear' : ''}" data-do="mate:${k.id}"><img src="${PICTURE[k.id]}" alt=""><b>${k.name}</b><small>${sel ? 'With you' : own ? 'Choose' : k.cost ? PEARL + fmt(k.cost) : 'Pearl Path'}</small></button>`; }).join('')}</div>`);
    this.sheet.querySelector('.cards')!.scrollLeft = was;
  }
  private path(): void {
    const s = this.save;
    this.show('panel tall', `<header><button class="back" data-do="menu">Back</button><h2>Pearl Path</h2>${this.purse()}</header><p class="note">Every pearl you ever collect counts here, even after you spend it. You have found ${fmt(s.earned)}.</p><ol class="rows path">${PATH.map((p, i) => { const got = i < s.path, now = i === s.path, ready = now && canClaim(s), g = p.give, pic = 'mate' in g ? `<img src="${PICTURE[g.mate]}" alt="">` : `<img src="${'bag' in g ? PICTURE.storm : 'slot' in g ? PICTURE.magnet : 'pearls' in g ? THING.pearls : 'level' in g ? PICTURE[g.level] : 'skin' in g ? skinPicture(g.skin) : THING.flag}" alt="">`; return `<li class="${got ? 'got' : now ? 'now' : ''}"><i class="pic">${pic}</i><div><b>${p.name}</b><small>${got ? 'Claimed' : `${p.line} at ${fmt(p.at)}`}</small></div>${ready ? '<button class="buy" data-do="claim">Claim</button>' : got ? `<span class="tick">${ICON.check}</span>` : ''}</li>`; }).join('')}</ol>`);
    this.sheet.querySelector('.now')?.scrollIntoView({ block: 'center' });
  }
  private kin(look = ''): void {
    const s = this.save, was = this.sheet.querySelector('.cards')?.scrollLeft ?? 0;
    this.show('panel kin', `<header><button class="back" data-do="menu">Back</button><h2>Choose your kin</h2><span class="chip">${PEARL}${fmt(s.pearls)}</span></header><div class="gap"></div><div class="cards">${SKINS.filter((k) => k.cost >= 0 || s.skins.includes(k.id)).map((k) => { const own = s.skins.includes(k.id), sel = s.skin === k.id; return `<button class="card${sel ? ' sel' : ''}${look === k.id && !own ? ' look' : ''}${!own && s.pearls < k.cost ? ' dear' : ''}" data-do="buy:${k.id}"><img src="${skinPicture(k.id)}" alt=""><b>${k.name}</b><small>${sel ? 'Swimming' : own ? 'Choose' : PEARL + fmt(k.cost)}</small></button>`; }).join('')}</div>`);
    this.sheet.querySelector('.cards')!.scrollLeft = was;
  }
  private goalRows(): string { return this.save.goals.map((g) => { const v = goalView(g); return `<li><div><b>${v.text}</b><span>${PEARL}${v.pay}</span></div><i class="prog"><u style="width:${(v.got / v.need) * 100}%"></u></i><small>${fmt(v.got)} of ${fmt(v.need)}</small></li>`; }).join(''); }
  private goals(): void { const n = 5 - (this.save.done % 5); this.show('panel', `<header><button class="back" data-do="menu">Back</button><h2>Goals</h2><span class="chip">${this.save.done} done</span></header><ul class="goals">${this.goalRows()}</ul><p class="note">${startPod(this.save) < 4 ? `Finish ${n} more to start every run with a bigger pod.` : 'You start every run with a full family of four.'}</p>`); }
  private settings(): void {
    const s = this.save.settings, t = (k: 'sound' | 'music' | 'haptics' | 'calm', n: string): string => `<button class="tog" role="switch" aria-checked="${s[k]}" data-do="toggle:${k}"><span>${n}</span><i></i></button>`;
    this.show('panel', `<header><button class="back" data-do="menu">Back</button><h2>Settings</h2><span></span></header>${t('sound', 'Sound effects')}${t('music', 'Music')}${t('haptics', 'Vibration')}${t('calm', 'Reduce motion')}<div class="seg"><span>Steering</span><div>${([['calm', 'Gentle'], ['normal', 'Normal'], ['quick', 'Quick']] as const).map(([k, n]) => `<button data-do="touch:${k}" aria-pressed="${s.touch === k}">${n}</button>`).join('')}</div></div><div class="seg"><span>Graphics</span><div>${(['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => `<button data-do="quality:${q}" aria-pressed="${s.quality === q}">${q[0]!.toUpperCase() + q.slice(1)}</button>`).join('')}</div></div>`);
  }
  paused(l: Level | null): void { this.show('panel mid', `<h2>Paused</h2>${l ? `<p class="note">${l.name}. ${goalText(l)}</p>` : ''}<button class="big" data-do="resume">Keep swimming</button><button class="soft" data-do="${l ? 'retry' : 'again'}">Start over</button><button class="soft" data-do="${l ? 'map' : 'home'}">${l ? 'Map' : 'Home'}</button>`); }
  over(r: Result): void {
    this.hud.hidden = true; this.tip.hidden = true;
    this.show('panel over', `<p class="where">${r.daily ? 'Daily tide, ' : ''}${fmt(r.metres)} m, ${r.place}</p><div class="total${r.best ? ' best' : ''}"><small>${r.best ? 'New best!' : 'Score'}</small><strong id="tot">0</strong>${!r.best && r.short > 0 && r.short < r.score * 0.6 ? `<em>Only ${fmt(r.short)} short of your best</em>` : ''}</div>${Object.keys(r.boons).length ? `<div class="build">${this.chips(r.boons)}</div>` : ''}
      <div class="stats"><span>${PEARL}<b>${fmt(r.pearls)}</b>${r.extra ? `+${fmt(r.extra)} ` : ''}pearls</span><span><b>${r.pod}</b>biggest pod</span><span><b>${r.rings}</b>rings</span><span><b>${r.perfect}</b>perfect dives</span></div>
      ${r.goals.length ? `<ul class="won">${r.goals.map((g) => `<li>${g.text}<span>${PEARL}+${g.pay}</span></li>`).join('')}</ul>` : `<ul class="goals mini">${this.goalRows()}</ul>`}
      ${this.pathBar()}<button class="big" data-do="again">Again</button><div class="two">${r.canRevive ? `<button class="soft" data-do="revive">Second wind ${PEARL}${REVIVE_COST}</button>` : ''}<button class="soft${canUpgrade(this.save) ? ' dot' : ''}" data-do="home">${canUpgrade(this.save) ? 'Upgrade' : 'Home'}</button></div>`);
    const el = document.getElementById('tot')!, t0 = performance.now(); const tick = (): void => { if (!el.isConnected) return; const k = Math.min(1, (performance.now() - t0) / 900); el.textContent = fmt(r.score * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(tick); }; tick();
  }
  play(level = false): void { this.hide(); this.hud.hidden = false; this.hud.className = level ? 'level' : ''; this.q['track']!.lastElementChild!.innerHTML = ''; this.last = {}; this.pops.innerHTML = ''; this.q['tools']!.innerHTML = ''; this.q['boons']!.innerHTML = ''; this.stars(-1); this.q['gate']!.hidden = true; }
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
  /** Tools in hand, big and ready to tap, and the ones running, with the time they have left. */
  tools(bag: readonly Tool[], on: Record<'dash' | 'magnet' | 'bubble', number>, long: number, surge = -1, going = false): void {
    const run = TOOLS.filter((t) => t.id !== 'storm' && on[t.id as 'dash'] > 0);
    this.put('tools', `${bag.join()}|${run.map((t) => t.id).join()}|${Math.floor(surge)}|${going}`, () => { this.q['tools']!.innerHTML = run.map((t) => `<i class="run" data-t="${t.id}" style="--c:${t.colour}"><img src="${PICTURE[t.id]}" alt=""></i>`).join('') + bag.map((t, k) => `<i class="${k ? 'next' : 'held'}" style="--c:${toolInfo(t).colour}"><img src="${PICTURE[t]}" alt="">${k ? '' : '<b>Tap</b>'}</i>`).reverse().join('') + (surge < 0 ? '' : `<i class="surge${surge >= 1 ? ' ready' : ''}${going ? ' going' : ''}${bag.length ? ' wait' : ''}">${ICON.bolt}<s>${Array.from({ length: SURGES }, (_, k) => `<u${k < Math.floor(surge) ? ' class="f"' : ''}></u>`).join('')}</s>${surge >= 1 && !bag.length ? '<b>Tap</b>' : ''}</i>`); });
    if (surge >= 0) { const k = `${Math.round((surge >= SURGES ? 1 : surge % 1) * 40) * 9}deg`; this.put('charge', `${k}|${this.last['tools']}`, () => this.q['tools']!.querySelector<HTMLElement>('.surge')?.style.setProperty('--k', k)); }
    for (const e of this.q['tools']!.querySelectorAll<HTMLElement>('.run')) { const t = e.dataset['t'] as 'dash'; e.style.setProperty('--k', `${Math.min(1, on[t] / (toolInfo(t).secs * long)) * 360}deg`); }
  }
  boons(have: Partial<Record<Boon, number>>, shells: number): void { this.q['boons']!.innerHTML = this.chips(have, shells); }
  private chips(have: Partial<Record<Boon, number>>, shells = 9): string { return BOONS.filter((b) => have[b.id] || (b.id === 'shell' && shells > 0 && shells < 9)).map((b) => { const n = b.id === 'shell' ? (shells === 9 ? have[b.id]! : shells) : have[b.id]!; return `<i class="${n ? '' : 'out'}" style="--c:${b.colour}" title="${b.name}">${glyph(b.id)}${n > 1 ? `<b>${n}</b>` : ''}</i>`; }).join(''); }
  stars(got: number): void { const e = this.q['stars']!; e.hidden = got < 0; if (got >= 0) e.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < got ? 'got' : ''}${i === got - 1 ? ' new' : ''}">${ICON.goal}</i>`).join(''); }
  /** A soft ring that shows the game has hold of your thumb. */
  thumb(x: number | null, y = 0): void { const e = this.q['thumb']!; e.classList.toggle('on', x !== null); if (x !== null) e.style.transform = `translate(${x}px,${y}px)`; }
  pop(text: string, cls = ''): void { while (this.pops.childElementCount > 2) this.pops.firstElementChild!.remove(); const d = document.createElement('div'); d.className = cls; d.textContent = text; this.pops.append(d); setTimeout(() => d.remove(), 1000); }
  place(name: string, line: string): void { this.title.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = name; s.textContent = line; this.title.append(b, s); this.title.hidden = false; this.title.className = ''; void this.title.offsetWidth; this.title.className = 'go'; }
  hint(t: string | null): void { if (t === null) { this.tip.hidden = true; return; } if (this.tip.textContent !== t || this.tip.hidden) { this.tip.textContent = t; this.tip.hidden = false; } }
}
