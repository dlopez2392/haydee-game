/** DOM heads-up display for the greybox: counters, timeline scrubber, hint, win panel. */

export interface HudHost {
  onScrub(index: number): void;
  onUndo(): void;
  onRestart(): void;
  onHint(): void;
  onLevel(delta: number): void;
  onNext(): void;
}

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export class Hud {
  private level = el('level');
  private profile = el('profile');
  private twists = el('twists');
  private par = el('par');
  private preview = el('preview');
  private toastEl = el('toast');
  private timeline = el('timeline');
  private scrub = el<HTMLInputElement>('scrub');
  private scrubLabel = el('scrubLabel');
  private undo = el<HTMLButtonElement>('undo');
  private win = el('win');
  private winStars = el('winStars');
  private winText = el('winText');
  private cascade = el('cascade');
  private toastTimer = 0;
  private cascadeTimer = 0;

  constructor(host: HudHost) {
    this.scrub.addEventListener('input', () => host.onScrub(Number(this.scrub.value)));
    this.undo.addEventListener('click', () => host.onUndo());
    el('restart').addEventListener('click', () => host.onRestart());
    el('hint').addEventListener('click', () => host.onHint());
    el('prevLevel').addEventListener('click', () => host.onLevel(-1));
    el('nextLevel').addEventListener('click', () => host.onLevel(1));
    el('winNext').addEventListener('click', () => host.onNext());
    el('winReplay').addEventListener('click', () => host.onRestart());
  }

  /** Heights of the top and bottom bars, so the 3D view can centre the cube between them. */
  insets(): { top: number; bottom: number } {
    return {
      top: el('top').getBoundingClientRect().height,
      bottom: el('bottom').getBoundingClientRect().height,
    };
  }

  setLevel(number: number, total: number, counts: number[], par: number, parProven: boolean): void {
    this.level.textContent = `Level ${number} / ${total}`;
    this.profile.textContent = `${counts.length} colours (${counts.join('-')})`;
    this.par.textContent = `par ${par}${parProven ? '' : '*'}`;
    this.par.title = parProven ? 'Proven minimum' : 'Best the solver found (not proven minimal)';
  }

  setProgress(twists: number, timelineLength: number): void {
    this.twists.textContent = String(twists);
    this.scrub.max = String(Math.max(0, timelineLength - 1));
    this.scrub.value = String(twists);
    this.scrub.disabled = timelineLength <= 1;
    this.undo.disabled = twists === 0;
    this.scrubLabel.textContent = `${twists} / ${timelineLength - 1}`;
  }

  /** Pulse the rewind controls: the level cannot be finished from this state. */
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

  showWin(stars: number, twists: number, par: number, last: boolean): void {
    this.winStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    this.winText.textContent =
      twists < par ? `${twists} twists: under par ${par}!` : `${twists} twists (par ${par})`;
    el('winNext').textContent = last ? 'Back to level 1' : 'Next level';
    this.win.hidden = false;
  }

  hideWin(): void {
    this.win.hidden = true;
  }
}
