/** Game controller: wires saves, stages, the session (rules), the 3D view, input, UI and hints together. */

import { type Stage } from '../core/generator';
import { LEVELS_PER_CHAPTER, chapterIndex, chapterOf, dailyKey, shareString } from '../core/journey';
import { TWIST_CELLS, TWIST_PERM, twistAxis, twistDir, twistLayer } from '../core/lattice';
import { hashSeed } from '../core/rng';
import { type MovePreview, blobCount, boardKey, boardToString, legalTwists, makeMove, moveDown, moveTwist, previewMove } from '../core/rules';
import { WORLD_NAMES } from './assets';
import { Haptics, Sfx } from './audio';
import { Input, type InputHost } from './input';
import { Save, type Settings } from './save';
import { Session } from './session';
import { SolverClient } from './solverClient';
import { PACK_SIZE, Stages } from './stages';
import { type LevelTile, Ui, type UiHost } from './ui';
import { type CubeView } from './view';

const IDLE_HINT_MS = 8000;

const TIPS: Record<number, string> = {
  1: 'Drag a blob to twist its slice. Three of a colour touching melt away.',
  2: 'Drag empty space to spin the cube. The lit plate marks DOWN: blobs fall that way after each twist.',
  3: 'Never leave 1 or 2 of a colour behind. Hold a twist to preview it: grey blobs would be stranded.',
};

type Mode = { kind: 'journey'; level: number } | { kind: 'daily'; key: string };

export class Game implements InputHost, UiHost {
  readonly save = new Save();
  readonly sfx = new Sfx();
  readonly haptics = new Haptics();
  private view: CubeView;
  private ui: Ui;
  private input: Input;
  private solver = new SolverClient();
  private stages: Stages;
  private session: Session | null = null;
  private mode: Mode | null = null;
  private busy = false;
  private warned = false;
  private lastActivity = performance.now();
  private idleHintShown = false;
  private hintToken = 0;
  private loadToken = 0;
  private systemReducedMotion: boolean;
  /** Dev and test switch (?unlock=1): every level can be started. */
  unlockAll = false;
  /** Smoothed real frame time in milliseconds. */
  frameMs = 16;
  /** False when a URL switch fixed the graphics level: then "Auto" does not step down. */
  autoQuality = true;
  private tune = { frames: 0, total: 0, step: 0, warmup: 20 };

  constructor(view: CubeView) {
    this.view = view;
    this.systemReducedMotion = view.reduceMotion;
    this.stages = new Stages(this.solver, this.save);
    this.ui = new Ui(this);
    this.input = new Input(view, this);
    window.addEventListener('resize', () => this.fit());
    this.applySettings();
  }

  private fit(): void {
    const { top, bottom } = this.ui.insets();
    this.view.setInsets(top, bottom);
  }

  private applySettings(): void {
    const s = this.save.settings;
    this.sfx.enabled = s.sound;
    this.haptics.enabled = s.haptics;
    this.view.reduceMotion = s.reduceMotion ?? this.systemReducedMotion;
    if (s.quality !== 'auto') {
      this.view.setQuality(s.quality);
      this.view.setMaxPixelRatio(2);
    } else if (this.tune.step === 0) {
      this.view.setQuality('high');
    }
    this.ui.setSettings(s, this.systemReducedMotion);
  }

  // -------------------------------------------------------------- home

  /** Show the home screen, with the next journey cube turning quietly behind the menu. */
  showHome(): void {
    this.loadToken++;
    this.hintToken++;
    this.session = null;
    this.mode = null;
    this.view.setGhost(null);
    this.view.setWiggle(null);
    this.view.setShimmer(null);
    const next = this.nextLevel();
    const key = dailyKey(new Date());
    const daily = this.save.dailyResult(key);
    this.ui.setHome({
      nextLevel: next,
      chapterName: chapterOf(next).name,
      totalStars: this.save.totalStars,
      dailyKey: key,
      dailyDone: daily ? { stars: daily.stars, twists: daily.twists, par: daily.par } : null,
      streak: this.save.streakOn(key),
      bestStreak: this.save.bestStreak,
    });
    this.refreshLevels();
    this.ui.show('home');
    this.fit();
    this.view.setWorld(WORLD_NAMES[chapterIndex(next) % WORLD_NAMES.length]);
    if (this.stages.journeyReady(next)) {
      const token = this.loadToken;
      void this.stages.journey(next).then((stage) => {
        if (token === this.loadToken) this.view.setBoard(new Session(stage).board);
      });
    }
  }

  /** The level "Journey" continues from: the first uncleared one. */
  private nextLevel(): number {
    return this.save.unlocked;
  }

  private refreshLevels(): void {
    const unlocked = this.save.unlocked;
    // Show whole chapters: everything in the pack, or further if the player is beyond it.
    const shown = Math.max(PACK_SIZE, Math.ceil(unlocked / LEVELS_PER_CHAPTER) * LEVELS_PER_CHAPTER);
    const tiles: LevelTile[] = [];
    for (let level = 1; level <= shown; level++) {
      tiles.push({ level, stars: this.save.journeyStars(level), locked: !this.unlockAll && level > unlocked });
    }
    this.ui.setLevels(tiles, unlocked);
  }

  // ------------------------------------------------------------ stages

  async playJourney(level: number): Promise<void> {
    if (!this.unlockAll && level > this.save.unlocked) return;
    const token = ++this.loadToken;
    if (!this.stages.journeyReady(level)) this.ui.setLoading(`Forming level ${level}`);
    try {
      const stage = await this.stages.journey(level);
      if (token !== this.loadToken) return;
      this.startStage(stage, { kind: 'journey', level });
    } finally {
      if (token === this.loadToken) this.ui.setLoading(null);
    }
  }

  async playDaily(key = dailyKey(new Date())): Promise<void> {
    const token = ++this.loadToken;
    this.ui.setLoading("Forming today's cube");
    try {
      const stage = await this.stages.daily(key);
      if (token !== this.loadToken) return;
      this.startStage(stage, { kind: 'daily', key });
    } finally {
      if (token === this.loadToken) this.ui.setLoading(null);
    }
  }

  private startStage(stage: Stage, mode: Mode): void {
    this.mode = mode;
    this.session = new Session(stage);
    const parProven = stage.shells.every((s) => s.parProven);
    if (mode.kind === 'journey') {
      const chapter = chapterOf(mode.level);
      this.view.setWorld(WORLD_NAMES[chapterIndex(mode.level) % WORLD_NAMES.length]);
      this.ui.setStage(`Level ${mode.level}`, chapter.name, stage.par, parProven);
    } else {
      this.view.setWorld(WORLD_NAMES[hashSeed(mode.key) % WORLD_NAMES.length]);
      this.ui.setStage('Daily Cube', mode.key, stage.par, parProven);
    }
    this.ui.show('game');
    this.fit();
    this.syncView(true);
    this.ui.clearToast();
    if (mode.kind === 'journey') {
      const firstOfChapter = (mode.level - 1) % LEVELS_PER_CHAPTER === 0;
      const tip = TIPS[mode.level] ?? (firstOfChapter ? chapterOf(mode.level).intro : null);
      if (tip) this.ui.toast(tip, 7000);
    } else {
      this.ui.toast('Everyone gets this same cube today. Two shells.', 5000);
    }
  }

  /** Rebuild the view from the session (stage start, restart, rewind). Instant, so restart is immediate. */
  private syncView(form = false): void {
    const session = this.session;
    if (!session) return;
    this.hintToken++;
    if (form) {
      // The idle-hint clock starts once the cube has finished forming.
      void this.view.formBoard(session.board).then(() => session === this.session && this.touch());
    } else {
      this.view.setBoard(session.board);
    }
    this.view.setDeadColours(session.stranded);
    this.ui.hideWin();
    this.ui.setShells(session.shellIndex, session.shellCount);
    this.ui.setProgress(session.twists, session.shellTwists, session.timelineLength);
    this.ui.setDead(session.dead);
    this.ui.setPreview('');
    this.touch();
  }

  private touch(): void {
    this.lastActivity = performance.now();
    if (this.idleHintShown) {
      this.idleHintShown = false;
      this.view.setShimmer(null);
    }
  }

  // ------------------------------------------------------- input host

  canTwist(): boolean {
    return this.session !== null && this.ui.inGame && !this.busy && !this.session.shellCleared;
  }

  onActivity(): void {
    this.sfx.unlock(); // browsers only start audio from a user gesture
    this.touch();
    this.view.setWiggle(null);
  }

  onTwistTick(): void {
    this.sfx.tick();
    this.haptics.tick();
  }

  onTwistPreview(twist: number | null): void {
    const session = this.session;
    if (twist === null || !session) {
      this.view.setGhost(null);
      this.ui.setPreview('');
      this.warned = false;
      return;
    }
    const p = session.preview(makeMove(twist, this.view.down));
    this.view.setGhost({
      popped: new Map(p.popped.map((x) => [x.origin, x.step])),
      stranded: new Set(p.stranded),
    });
    if (p.stranded.length > 0 && !this.warned) this.sfx.warn();
    this.warned = p.stranded.length > 0;
    if (p.stranded.length > 0) this.ui.setPreview('Would strand a colour', true);
    else if (p.result.popped === 0) this.ui.setPreview('Nothing melts');
    else if (p.result.steps > 1) this.ui.setPreview(`Melts ${p.result.popped}, chain x${p.result.steps}`);
    else this.ui.setPreview(`Melts ${p.result.popped}`);
  }

  onTwistCommit(twist: number): void {
    void this.commit(twist);
  }

  onTwistCancel(): void {
    this.busy = true;
    this.warned = false;
    this.view.setGhost(null);
    this.ui.setPreview('');
    this.sfx.cancel();
    void this.view.animateSlice(0, 160).then(() => {
      this.view.setSlice(null);
      this.busy = false;
    });
  }

  private async commit(twist: number): Promise<void> {
    const session = this.session;
    if (!session) return;
    this.busy = true;
    this.hintToken++;
    this.warned = false;
    this.view.setGhost(null);
    this.ui.setPreview('');
    const down = this.view.down;
    // If there is no drag in progress (bot or hint-driven), start the slice from rest.
    if (this.view.sliceAngle === 0) {
      this.view.setSlice({ axis: twistAxis(twist), layer: twistLayer(twist), angle: 0 });
    }
    await this.view.animateSlice((twistDir(twist) * Math.PI) / 2, 190, true);
    const result: MovePreview = session.commit(makeMove(twist, down));
    this.view.commitTwist(twist);
    this.sfx.snap();
    this.haptics.snap();
    this.ui.setProgress(session.twists, session.shellTwists, session.timelineLength);
    await this.view.playTrace(
      result.trace,
      {
        onLand: (count) => {
          this.sfx.land(count);
          this.haptics.land();
        },
        onFuse: (step, count) => {
          this.sfx.pop(step, count);
          this.haptics.pop(step);
          this.ui.showCascade(step);
        },
      },
      session.cleared,
    );
    if (session !== this.session) return; // the player left while the move was resolving
    if (boardKey(this.view.readBoard()) !== boardKey(session.board)) {
      console.error('view and rules disagree after a move; resyncing');
      this.view.setBoard(session.board);
    }
    this.view.setDeadColours(session.stranded);
    this.ui.setDead(session.dead);
    if (session.shellCleared) {
      await this.view.crumble(); // any stones left behind
      if (session.cleared) await this.finishStage(session);
      else await this.nextShell(session);
    } else if (session.dead) {
      this.sfx.dead();
      this.haptics.dead();
      this.ui.toast('A colour is stranded with too few blobs to melt. Rewind.', 4500);
    }
    this.busy = false;
    this.touch();
  }

  /** A shell is cleared with more to go: the Core flares and the next shell forms. */
  private async nextShell(session: Session): Promise<void> {
    this.sfx.shell();
    this.haptics.snap();
    await this.view.shedShell();
    if (session !== this.session) return;
    session.advanceShell();
    this.ui.toast(`Shell ${session.shellIndex + 1} of ${session.shellCount}`, 2200);
    this.ui.setShells(session.shellIndex, session.shellCount);
    this.ui.setProgress(session.twists, session.shellTwists, session.timelineLength);
    await this.view.formBoard(session.board);
  }

  private async finishStage(session: Session): Promise<void> {
    const stars = session.stars();
    const mode = this.mode;
    this.sfx.win(stars);
    this.haptics.win();
    this.ui.setShells(session.shellCount, session.shellCount);
    let extra = '';
    let share: string | null = null;
    let nextLabel = 'Next level';
    if (mode?.kind === 'journey') {
      const best = this.save.recordJourney(mode.level, stars, session.twists);
      if (best && stars === 3) extra = 'Three stars: a perfect melt.';
      if (mode.level % LEVELS_PER_CHAPTER === 0) {
        const upcoming = chapterOf(mode.level + 1);
        extra = `Chapter complete. Next: ${upcoming.name}.`;
      }
    } else if (mode?.kind === 'daily') {
      this.save.recordDaily(mode.key, {
        stars,
        twists: session.twists,
        par: session.stage.par,
        chain: session.chainLog(),
        rewinds: session.rewinds,
      });
      const streak = this.save.streakOn(mode.key);
      extra = streak > 1 ? `Daily streak: ${streak} days.` : 'Come back tomorrow for a new cube.';
      share = shareString(mode.key, session.twists, session.stage.par, stars, session.chainLog());
      nextLabel = 'Home';
    }
    await this.view.celebrate();
    if (session !== this.session) return;
    this.ui.showWin({ stars, twists: session.twists, par: session.stage.par, extra, nextLabel, share });
  }

  // ---------------------------------------------------------- UI host

  onUiTap(): void {
    this.sfx.unlock();
    this.sfx.ui();
  }

  onPlayJourney(level?: number): void {
    void this.playJourney(level ?? this.nextLevel());
  }

  onPlayDaily(): void {
    void this.playDaily();
  }

  onBack(): void {
    this.showHome();
  }

  onScrub(index: number): void {
    const session = this.session;
    if (!session || this.busy || session.shellCleared) return;
    this.sfx.unlock();
    if (index !== session.shellTwists) this.sfx.rewind();
    session.jump(index);
    this.syncView();
  }

  onUndo(): void {
    if (this.session) this.onScrub(this.session.shellTwists - 1);
  }

  onRestart(): void {
    const session = this.session;
    if (!session || this.busy) return;
    // A fresh session rather than a jump to 0, so the timeline and banked shells are cleared too.
    this.session = new Session(session.stage);
    this.syncView(true);
  }

  onNext(): void {
    if (this.mode?.kind === 'journey') void this.playJourney(this.mode.level + 1);
    else this.showHome();
  }

  onShare(): void {
    const session = this.session;
    if (!session || this.mode?.kind !== 'daily') return;
    const text = shareString(this.mode.key, session.twists, session.stage.par, session.stars(), session.chainLog());
    // The text is also shown on the panel, so it can always be selected and copied by hand.
    navigator.clipboard
      ?.writeText(text)
      .then(() => this.ui.setShareStatus('Copied'))
      .catch(() => this.ui.setShareStatus('Select the text to copy'));
    if (!navigator.clipboard) this.ui.setShareStatus('Select the text to copy');
  }

  onSettings(patch: Partial<Settings>): void {
    this.save.updateSettings(patch);
    this.applySettings();
    if (patch.sound) {
      this.sfx.unlock();
      this.sfx.ui();
    }
  }

  onResetProgress(): void {
    this.save.reset();
    this.refreshLevels();
  }

  onHint(): void {
    void this.showSolverHint();
  }

  // ------------------------------------------------------------ hints

  /** Hint ladder, rung 2: show the solver's next move. */
  private async showSolverHint(): Promise<void> {
    const session = this.session;
    if (!session || this.busy || session.shellCleared) return;
    this.sfx.unlock();
    this.touch();
    if (session.dead) {
      this.ui.toast('No way through from here: a colour is stranded. Rewind.', 4000);
      return;
    }
    const token = ++this.hintToken;
    let move = session.nextOnParLine();
    if (move === null) {
      const moves = await this.solver.solve(session.board);
      if (token !== this.hintToken) return; // the board changed while the solver ran
      move = moves && moves.length > 0 ? moves[0] : null;
    }
    if (move === null) {
      this.ui.toast('The solver cannot find a way through from here. Rewind.', 4000);
      this.ui.setDead(true);
      return;
    }
    this.busy = true;
    await this.view.orientDown(moveDown(move));
    this.busy = false;
    if (token !== this.hintToken) return;
    this.view.setWiggle(moveTwist(move));
    this.sfx.hint();
    this.ui.toast('Twist the rocking slice the way it leans.', 5000);
    this.touch();
  }

  /** Hint ladder, rung 1: after a pause, shimmer a slice that would fuse something. */
  private showIdleHint(session: Session): void {
    this.idleHintShown = true;
    if (session.dead) return; // the rewind control is already pulsing
    const board = session.board;
    let best: { twist: number; popped: number } | null = null;
    for (const twist of legalTwists(board)) {
      const p = previewMove(board, makeMove(twist, this.view.down));
      if (p.result.popped === 0 || p.stranded.length > 0) continue;
      if (!best || p.result.popped > best.popped) best = { twist, popped: p.result.popped };
    }
    if (best) this.view.setShimmer(best.twist);
    else this.ui.toast('Nothing melts cleanly from this tilt. Spin the cube so another face is down.', 5000);
  }

  // ------------------------------------------------------------- frame

  /**
   * "Auto" graphics: watch real frame times and step down until the game holds its frame rate.
   * Steps: high -> low (no bloom or transmission) -> 1.5x resolution -> 1x resolution.
   */
  private autoTune(realMs: number): void {
    if (!this.autoQuality || this.save.settings.quality !== 'auto' || this.tune.step >= 3) return;
    if (realMs <= 0 || realMs > 1500) return; // resting at half rate, or a tab switch: not a slow frame
    if (this.tune.warmup > 0) {
      this.tune.warmup--;
      return;
    }
    this.tune.frames++;
    this.tune.total += realMs;
    // Judge over about a second and a half of frames (sooner on a very slow device).
    if (this.tune.frames < 90 && (this.tune.frames < 12 || this.tune.total < 1500)) return;
    const average = this.tune.total / this.tune.frames;
    this.tune.frames = 0;
    this.tune.total = 0;
    if (average <= 22) return; // holding roughly 45 fps or better: leave it alone
    this.tune.step++;
    this.tune.warmup = 10;
    if (this.tune.step === 1) this.view.setQuality('low');
    else this.view.setMaxPixelRatio(this.tune.step === 2 ? 1.5 : 1);
  }

  /** True when nothing is moving, so the loop may render at half rate to save battery. */
  get resting(): boolean {
    return !this.busy && !this.input.active && !this.view.animating && performance.now() - this.lastActivity > 3000;
  }

  frame(dtMs: number, realMs = dtMs): void {
    this.autoTune(realMs);
    const session = this.session;
    const idle = performance.now() - this.lastActivity;
    if (session && this.ui.inGame && !this.idleHintShown && !this.busy && !this.input.active && !session.shellCleared && idle > IDLE_HINT_MS) {
      this.showIdleHint(session);
    }
    this.view.render(dtMs);
  }

  // ------------------------------------------------- automation hooks

  /** Read-only state plus helpers for automated playtests (tools/e2e.cjs). */
  debug() {
    return {
      state: () => {
        const s = this.session;
        return {
          screen: this.ui.inGame ? 'game' : 'menu',
          mode: this.mode,
          board: s ? boardToString(s.board) : '',
          viewBoard: boardToString(this.view.readBoard()),
          blobs: s ? blobCount(s.board) : 0,
          twists: s?.twists ?? 0,
          shellTwists: s?.shellTwists ?? 0,
          timeline: s?.timelineLength ?? 0,
          shell: s?.shellIndex ?? 0,
          shells: s?.shellCount ?? 0,
          down: this.view.down,
          busy: this.busy || this.view.tweens.busy,
          cleared: s?.cleared ?? false,
          shellCleared: s?.shellCleared ?? false,
          dead: s?.dead ?? false,
          par: s?.stage.par ?? 0,
          solution: s?.shell.solution ?? [],
          backend: this.view.backend,
          shimmering: this.view.shimmerCount,
          feel: this.view.feelState(),
          art: this.view.artState(),
          audio: this.sfx.state,
          reduceMotion: this.view.reduceMotion,
          frameMs: this.frameMs,
          unlocked: this.save.unlocked,
          streak: this.save.streakOn(dailyKey(new Date())),
        };
      },
      blobs: () => this.view.blobState(),
      orient: (down: number) => this.view.orientDown(down, 200),
      /** What the rules say a move would do from the current board. */
      preview: (twist: number, down: number) => {
        const p = previewMove(this.session!.board, makeMove(twist, down));
        return {
          board: boardToString(p.board),
          popped: p.result.popped,
          steps: p.result.steps,
          stranded: p.stranded.length,
          clears: blobCount(p.board) === 0,
        };
      },
      legalTwists: () => (this.session ? legalTwists(this.session.board) : []),
      solve: () => (this.session ? this.solver.solve(this.session.board) : Promise.resolve(null)),
      blobScreen: (cell: number) => this.view.blobScreen(cell),
      pick: (x: number, y: number) => {
        const hit = this.view.pick(x, y);
        return hit ? { cell: hit.cell, axis: hit.axis, sign: hit.sign } : null;
      },
      /**
       * A real pointer gesture (start and end points in client pixels) that performs the given twist,
       * found by asking the same drag-resolution code the input uses. Null if no blob of the slice
       * is reachable from the current view.
       */
      gesture: (twist: number, lengthPx = 150) => {
        // Prefer a blob that actually travels; the slice's centre blob only spins in place.
        const perm = TWIST_PERM[twist];
        const cells = [...TWIST_CELLS[twist]].sort((a, b) => Number(perm[a] === a) - Number(perm[b] === b));
        for (const cell of cells) {
          const at = this.view.blobScreen(cell);
          if (!at) continue;
          const hit = this.view.pick(at.x, at.y);
          if (!hit || hit.cell !== cell) continue; // hidden behind another blob
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            const dx = Math.cos(a) * lengthPx;
            const dy = Math.sin(a) * lengthPx;
            const basis = this.view.resolveDrag(hit, dx, dy);
            if (!basis || basis.axis !== twistAxis(twist) || basis.layer !== twistLayer(twist)) continue;
            const angle = (dx * basis.dirX + dy * basis.dirY) / basis.pxPerRad;
            if (Math.sign(angle) !== twistDir(twist) || Math.abs(angle) < 0.9) continue;
            return { cell, travels: perm[cell] !== cell, x0: at.x, y0: at.y, x1: at.x + dx, y1: at.y + dy };
          }
        }
        return null;
      },
    };
  }
}
