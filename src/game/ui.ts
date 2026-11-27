/** DOM user interface: home, level select, settings, the in-game HUD and the win panel. */

import { LEVELS_PER_CHAPTER, chapterOf } from '../core/journey';
import { type QualitySetting, type Settings } from './save';

export interface UiHost {
  onPlayJourney(level?: number): void;
  onPlayDaily(): void;
  onBack(): void;
  onScrub(index: number): void;
  onUndo(): void;
  onRestart(): void;
  onHint(): void;
  onNext(): void;
  onShare(): void;
  onSettings(patch: Partial<Settings>): void;
  onResetProgress(): void;
  /** Any button press: lets the host unlock audio and play a click. */
  onUiTap(): void;
}

export interface HomeInfo {
  nextLevel: number;
  chapterName: string;
  totalStars: number;
  dailyKey: string;
  dailyDone: { stars: number; twists: number; par: number } | null;
  streak: number;
  bestStreak: number;
}

export interface LevelTile {
  level: number;
  stars: number;
  locked: boolean;
}

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export class Ui {
  private hud = el('hud');
  private home = el('home');
  private levels = el('levels');
  private settings = el('settings');
  private loading = el('loading');
  private twists = el('twists');
  private preview = el('preview');
  private toastEl = el('toast');
  private timeline = el('timeline');
  private scrub = el<HTMLInputElement>('scrub');
  private scrubLabel = el('scrubLabel');
  private undo = el<HTMLButtonElement>('undo');
  private win = el('win');
  private cascade = el('cascade');
  private shareText = el('shareText');
  private toastTimer = 0;
  private cascadeTimer = 0;
  private resetArmed = false;

  constructor(private host: UiHost) {
    const tap = (id: string, fn: () => void): void =>
      el(id).addEventListener('click', () => {
        host.onUiTap();
        fn();
      });
    this.scrub.addEventListener('input', () => host.onScrub(Number(this.scrub.value)));
    tap('undo', () => host.onUndo());
    tap('restart', () => host.onRestart());
    tap('hint', () => host.onHint());
    tap('back', () => host.onBack());
    tap('winNext', () => host.onNext());
    tap('winReplay', () => host.onRestart());
    tap('winShare', () => host.onShare());
    tap('playJourney', () => host.onPlayJourney());
    tap('playDaily', () => host.onPlayDaily());
    tap('openLevels', () => this.show('levels'));
    tap('openSettings', () => this.show('settings'));
    for (const close of document.querySelectorAll<HTMLElement>('[data-close]')) {
      close.addEventListener('click', () => {
        host.onUiTap();
        this.show('home');
      });
    }
    el<HTMLInputElement>('setSound').addEventListener('change', (e) => host.onSettings({ sound: (e.target as HTMLInputElement).checked }));
    el<HTMLInputElement>('setHaptics').addEventListener('change', (e) => host.onSettings({ haptics: (e.target as HTMLInputElement).checked }));
    el<HTMLInputElement>('setMotion').addEventListener('change', (e) => host.onSettings({ reduceMotion: (e.target as HTMLInputElement).checked }));
    el<HTMLSelectElement>('setQuality').addEventListener('change', (e) =>
      host.onSettings({ quality: (e.target as HTMLSelectElement).value as QualitySetting }),
    );
    // Destructive, so it takes two presses instead of a browser dialog (which embedded frames block).
    tap('resetProgress', () => {
      const button = el('resetProgress');
      if (!this.resetArmed) {
        this.resetArmed = true;
        button.textContent = 'Press again to erase';
        window.setTimeout(() => {
          this.resetArmed = false;
          button.textContent = 'Reset';
        }, 4000);
        return;
      }
      this.resetArmed = false;
      button.textContent = 'Reset';
      host.onResetProgress();
      el('resetNote').textContent = 'Progress erased.';
    });
  }

  // ----------------------------------------------------------- screens

  /** Show one of the full screens; 'game' shows the HUD over the cube. */
  show(screen: 'home' | 'levels' | 'settings' | 'game'): void {
    this.home.hidden = screen !== 'home';
    this.levels.hidden = screen !== 'levels';
    this.settings.hidden = screen !== 'settings';
    this.hud.hidden = screen !== 'game';
    if (screen !== 'game') this.hideWin();
  }

  get inGame(): boolean {
    return !this.hud.hidden;
  }

  setLoading(text: string | null): void {
    this.loading.hidden = text === null;
    if (text) el('loadingText').textContent = text;
  }

  setHome(info: HomeInfo): void {
    el('journeySub').textContent = `Level ${info.nextLevel} · ${info.chapterName}`;
    el('dailySub').textContent = info.dailyDone
      ? `${info.dailyKey} · done ${'★'.repeat(info.dailyDone.stars)} in ${info.dailyDone.twists}`
      : `${info.dailyKey} · today's cube is waiting`;
    const parts: string[] = [];
    if (info.totalStars > 0) parts.push(`${info.totalStars} ★`);
    if (info.streak > 0) parts.push(`Daily streak ${info.streak}`);
    if (info.bestStreak > info.streak) parts.push(`best ${info.bestStreak}`);
    el('homeStats').textContent = parts.join(' · ');
  }

  setLevels(tiles: LevelTile[], current: number): void {
    const grid = el('levelGrid');
    grid.textContent = '';
    for (let start = 0; start < tiles.length; start += LEVELS_PER_CHAPTER) {
      const chapterNumber = start / LEVELS_PER_CHAPTER;
      const chapter = chapterOf(start + 1);
      const head = document.createElement('div');
      head.className = 'chapterHead';
      const got = tiles.slice(start, start + LEVELS_PER_CHAPTER).reduce((sum, t) => sum + t.stars, 0);
      head.innerHTML = `<span></span><small></small>`;
      head.children[0].textContent = `${chapterNumber + 1}. ${chapter.name}`;
      head.children[1].textContent = `${got} / ${LEVELS_PER_CHAPTER * 3} ★`;
      grid.appendChild(head);
      const row = document.createElement('div');
      row.className = 'tiles';
      for (const tile of tiles.slice(start, start + LEVELS_PER_CHAPTER)) {
        const button = document.createElement('button');
        button.disabled = tile.locked;
        button.dataset.level = String(tile.level);
        if (tile.level === current) button.classList.add('current');
        const number = document.createElement('span');
        number.textContent = String(tile.level);
        const stars = document.createElement('small');
        stars.textContent = tile.stars > 0 ? '★'.repeat(tile.stars) : '';
        button.append(number, stars);
        button.addEventListener('click', () => {
          this.host.onUiTap();
          this.host.onPlayJourney(tile.level);
        });
        row.appendChild(button);
      }
      grid.appendChild(row);
    }
  }

  setSettings(settings: Settings, systemReducedMotion: boolean): void {
    el<HTMLInputElement>('setSound').checked = settings.sound;
    el<HTMLInputElement>('setHaptics').checked = settings.haptics;
    el<HTMLInputElement>('setMotion').checked = settings.reduceMotion ?? systemReducedMotion;
    el<HTMLSelectElement>('setQuality').value = settings.quality;
  }

  // --------------------------------------------------------------- HUD

  /** Heights of the top and bottom bars, so the 3D view can centre the cube between them. */
  insets(): { top: number; bottom: number } {
    if (this.hud.hidden) return { top: 130, bottom: 250 }; // home: leave room for title and menu
    return {
      top: el('top').getBoundingClientRect().height,
      bottom: el('bottom').getBoundingClientRect().height,
    };
  }

  setStage(title: string, subtitle: string, par: number, parProven: boolean): void {
    el('level').textContent = title;
    el('chapter').textContent = subtitle;
    const parEl = el('par');
    parEl.textContent = `par ${par}${parProven ? '' : '*'}`;
    parEl.title = parProven ? 'Proven minimum' : 'Best the solver found (not proven minimal)';
  }

  /** Shell pips: filled = cracked, half = current. Hidden for single-shell stages. */
  setShells(index: number, count: number): void {
    const shells = el('shells');
    shells.textContent = '';
    if (count < 2) return;
    for (let i = 0; i < count; i++) {
      const pip = document.createElement('i');
      pip.className = i < index ? 'done' : i === index ? 'now' : '';
      shells.appendChild(pip);
    }
  }

  setProgress(totalTwists: number, shellTwists: number, timelineLength: number): void {
    this.twists.textContent = String(totalTwists);
    this.scrub.max = String(Math.max(0, timelineLength - 1));
    this.scrub.value = String(shellTwists);
    this.scrub.disabled = timelineLength <= 1;
    this.undo.disabled = shellTwists === 0;
    this.scrubLabel.textContent = `${shellTwists} / ${timelineLength - 1}`;
  }

  /** Pulse the rewind controls: the shell cannot be finished from this state. */
  setDead(dead: boolean): void {
    this.timeline.classList.toggle('pulse', dead);
  }

  setPreview(text: string, warn = false): void {
    this.preview.textContent = text;
    this.preview.classList.toggle('warn', warn);
    this.preview.classList.toggle('show', text !== '');
  }

  toast(text: string, ms = 3200): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    if (ms > 0) this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  clearToast(): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.classList.remove('show');
  }

  showCascade(step: number): void {
    if (step < 2) return;
    this.cascade.textContent = `chain x${step}`;
    this.cascade.classList.remove('show');
    void this.cascade.offsetWidth; // restart the CSS animation
    this.cascade.classList.add('show');
    window.clearTimeout(this.cascadeTimer);
    this.cascadeTimer = window.setTimeout(() => this.cascade.classList.remove('show'), 900);
  }

  showWin(o: { stars: number; twists: number; par: number; extra: string; nextLabel: string; share: string | null }): void {
    el('winStars').textContent = '★'.repeat(o.stars) + '☆'.repeat(3 - o.stars);
    el('winText').textContent = o.twists < o.par ? `${o.twists} twists: under par ${o.par}!` : `${o.twists} twists (par ${o.par})`;
    el('winExtra').textContent = o.extra;
    el('winNext').textContent = o.nextLabel;
    el('winShare').hidden = o.share === null;
    this.shareText.hidden = o.share === null;
    this.shareText.textContent = o.share ?? '';
    this.win.hidden = false;
  }

  /** Feedback after a share attempt. */
  setShareStatus(text: string): void {
    el('winShare').textContent = text;
    window.setTimeout(() => (el('winShare').textContent = 'Share'), 2200);
  }

  hideWin(): void {
    this.win.hidden = true;
  }
}
