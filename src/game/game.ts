/** Game controller: wires the session (rules), the 3D view, input, HUD and hints together. */

import { type Level } from '../core/generator';
import { TWIST_CELLS, twistAxis, twistDir, twistLayer } from '../core/lattice';
import { type MovePreview, boardKey, boardToString, legalTwists, makeMove, moveDown, moveTwist, previewMove } from '../core/rules';
import { WORLD_NAMES } from './assets';
import { Haptics, Sfx } from './audio';
import { Hud, type HudHost } from './hud';
import { Input, type InputHost } from './input';
import { Session } from './session';
import { SolverClient } from './solverClient';
import { CubeView } from './view';

const IDLE_HINT_MS = 8000;

const TIPS: Record<number, string> = {
  0: 'Drag a blob to twist its slice. Three of a colour touching melt away.',
  1: 'Drag empty space to spin the cube. The lit plate marks DOWN: blobs fall that way after each twist.',
  2: 'Never leave 1 or 2 of a colour behind. Hold a twist to preview it: grey blobs would be stranded.',
};

export class Game implements InputHost, HudHost {
  private view: CubeView;
  private hud: Hud;
  private input: Input;
  private solver = new SolverClient();
  readonly sfx = new Sfx();
  readonly haptics = new Haptics();
  private warned = false;
  private levels: Level[];
  private levelIndex = 0;
  private session!: Session;
  private busy = false;
  private lastActivity = performance.now();
  private idleHintShown = false;
  private hintToken = 0;

  constructor(view: CubeView, levels: Level[]) {
    this.view = view;
    this.levels = levels;
    this.hud = new Hud(this);
    this.input = new Input(view, this);
    const fit = (): void => {
      const { top, bottom } = this.hud.insets();
      this.view.setInsets(top, bottom);
    };
    window.addEventListener('resize', fit);
    fit();
  }

  // ------------------------------------------------------------ levels

  loadLevel(index: number): void {
    this.levelIndex = ((index % this.levels.length) + this.levels.length) % this.levels.length;
    const level = this.levels[this.levelIndex];
    this.session = new Session(level);
    this.view.setWorld(WORLD_NAMES[Math.floor(this.levelIndex / 10) % WORLD_NAMES.length]);
    this.hud.setLevel(this.levelIndex + 1, this.levels.length, level.counts, level.par, level.parProven);
    this.hud.hideWin();
    this.syncView();
    const tip = TIPS[this.levelIndex];
    if (tip) this.hud.toast(tip, 7000);
    else this.hud.clearToast();
    try {
      localStorage.setItem('meltcube.greybox.level', String(this.levelIndex));
    } catch {
      // Storage can be unavailable (private mode); the game works without it.
    }
  }

  /** Rebuild the view from the session (level start, restart, rewind). Instant, so restart is immediate. */
  private syncView(): void {
    this.hintToken++;
    this.view.setBoard(this.session.board);
    this.view.setDeadColours(this.session.stranded);
    this.hud.setProgress(this.session.twists, this.session.timelineLength);
    this.hud.setDead(this.session.dead);
    this.hud.setPreview('');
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
    return !this.busy && !this.session.cleared;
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
    if (twist === null) {
      this.view.setGhost(null);
      this.hud.setPreview('');
      this.warned = false;
      return;
    }
    const p = this.session.preview(makeMove(twist, this.view.down));
    this.view.setGhost({
      popped: new Map(p.popped.map((x) => [x.origin, x.step])),
      stranded: new Set(p.stranded),
    });
    if (p.stranded.length > 0 && !this.warned) this.sfx.warn();
    this.warned = p.stranded.length > 0;
    if (p.stranded.length > 0) this.hud.setPreview('Would strand a colour', true);
    else if (p.result.popped === 0) this.hud.setPreview('Nothing melts');
    else if (p.result.steps > 1) this.hud.setPreview(`Melts ${p.result.popped}, chain x${p.result.steps}`);
    else this.hud.setPreview(`Melts ${p.result.popped}`);
  }

  onTwistCommit(twist: number): void {
    void this.commit(twist);
  }

  onTwistCancel(): void {
    this.busy = true;
    this.warned = false;
    this.view.setGhost(null);
    this.hud.setPreview('');
    this.sfx.cancel();
    void this.view.animateSlice(0, 160).then(() => {
      this.view.setSlice(null);
      this.busy = false;
    });
  }

  private async commit(twist: number): Promise<void> {
    this.busy = true;
    this.hintToken++;
    this.warned = false;
    this.view.setGhost(null);
    this.hud.setPreview('');
    const down = this.view.down;
    // If there is no drag in progress (bot or hint-driven), start the slice from rest.
    if (this.view.sliceAngle === 0) {
      this.view.setSlice({ axis: twistAxis(twist), layer: twistLayer(twist), angle: 0 });
    }
    await this.view.animateSlice((twistDir(twist) * Math.PI) / 2, 190, true);
    const result: MovePreview = this.session.commit(makeMove(twist, down));
    this.view.commitTwist(twist);
    this.sfx.snap();
    this.haptics.snap();
    this.hud.setProgress(this.session.twists, this.session.timelineLength);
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
          this.hud.showCascade(step);
        },
      },
      this.session.cleared,
    );
    if (boardKey(this.view.readBoard()) !== boardKey(this.session.board)) {
      console.error('view and rules disagree after a move; resyncing');
      this.view.setBoard(this.session.board);
    }
    this.view.setDeadColours(this.session.stranded);
    this.hud.setDead(this.session.dead);
    if (this.session.cleared) {
      this.sfx.win(this.session.stars());
      this.haptics.win();
      await this.view.celebrate();
      this.hud.showWin(
        this.session.stars(),
        this.session.twists,
        this.session.level.par,
        this.levelIndex === this.levels.length - 1,
      );
    } else if (this.session.dead) {
      this.sfx.dead();
      this.haptics.dead();
      this.hud.toast('A colour is stranded with too few blobs to melt. Rewind.', 4500);
    }
    this.busy = false;
    this.touch();
  }

  // --------------------------------------------------------- HUD host

  onScrub(index: number): void {
    if (this.busy) return;
    this.sfx.unlock();
    if (index !== this.session.twists) this.sfx.rewind();
    this.session.jump(index);
    this.hud.hideWin();
    this.syncView();
  }

  onUndo(): void {
    this.onScrub(this.session.twists - 1);
  }

  onRestart(): void {
    if (this.busy) return;
    this.sfx.unlock();
    this.sfx.ui();
    // A fresh session rather than a jump to 0, so the timeline is cleared too.
    this.restartLevel();
  }

  private restartLevel(): void {
    const level = this.levels[this.levelIndex];
    this.session = new Session(level);
    this.hud.hideWin();
    this.syncView();
  }

  onLevel(delta: number): void {
    if (this.busy) return;
    this.sfx.unlock();
    this.sfx.ui();
    this.loadLevel(this.levelIndex + delta);
  }

  onNext(): void {
    this.onLevel(1);
  }

  onHint(): void {
    void this.showSolverHint();
  }

  // ------------------------------------------------------------ hints

  /** Hint ladder, rung 2: show the solver's next move. */
  private async showSolverHint(): Promise<void> {
    if (this.busy || this.session.cleared) return;
    this.sfx.unlock();
    this.touch();
    if (this.session.dead) {
      this.hud.toast('No way through from here: a colour is stranded. Rewind.', 4000);
      return;
    }
    const token = ++this.hintToken;
    let move = this.session.nextOnParLine();
    if (move === null) {
      const moves = await this.solver.solve(this.session.board);
      if (token !== this.hintToken) return; // the board changed while the solver ran
      move = moves && moves.length > 0 ? moves[0] : null;
    }
    if (move === null) {
      this.hud.toast('The solver cannot find a way through from here. Rewind.', 4000);
      this.hud.setDead(true);
      return;
    }
    this.busy = true;
    await this.view.orientDown(moveDown(move));
    this.busy = false;
    if (token !== this.hintToken) return;
    this.view.setWiggle(moveTwist(move));
    this.sfx.hint();
    this.hud.toast('Twist the rocking slice the way it leans.', 5000);
    this.touch();
  }

  /** Hint ladder, rung 1: after a pause, shimmer a slice that would fuse something. */
  private showIdleHint(): void {
    this.idleHintShown = true;
    if (this.session.dead) return; // the rewind control is already pulsing
    const board = this.session.board;
    let best: { twist: number; popped: number } | null = null;
    for (const twist of legalTwists(board)) {
      const p = previewMove(board, makeMove(twist, this.view.down));
      if (p.result.popped === 0 || p.stranded.length > 0) continue;
      if (!best || p.result.popped > best.popped) best = { twist, popped: p.result.popped };
    }
    if (best) this.view.setShimmer(best.twist);
    else this.hud.toast('Nothing melts cleanly from this tilt. Spin the cube so another face is down.', 5000);
  }

  // ------------------------------------------------------------- frame

  /** Smoothed real frame time in milliseconds. */
  frameMs = 16;

  frame(dtMs: number): void {
    const idle = performance.now() - this.lastActivity;
    if (!this.idleHintShown && !this.busy && !this.input.active && !this.session.cleared && idle > IDLE_HINT_MS) {
      this.showIdleHint();
    }
    this.view.render(dtMs);
  }

  // ------------------------------------------------- automation hooks

  /** Read-only state plus helpers for automated playtests (tools/e2e.mjs). */
  debug() {
    return {
      state: () => ({
        level: this.levelIndex,
        board: boardToString(this.session.board),
        viewBoard: boardToString(this.view.readBoard()),
        twists: this.session.twists,
        timeline: this.session.timelineLength,
        down: this.view.down,
        busy: this.busy || this.view.tweens.busy,
        cleared: this.session.cleared,
        dead: this.session.dead,
        par: this.session.level.par,
        solution: this.session.level.solution,
        backend: this.view.backend,
        shimmering: this.view.shimmerCount,
        feel: this.view.feelState(),
        art: this.view.artState(),
        frameMs: this.frameMs,
        audio: this.sfx.state,
        reduceMotion: this.view.reduceMotion,
      }),
      orient: (down: number) => this.view.orientDown(down, 200),
      /** What the rules say a move would do from the current board. */
      preview: (twist: number, down: number) => {
        const p = previewMove(this.session.board, makeMove(twist, down));
        return { board: boardToString(p.board), popped: p.result.popped, steps: p.result.steps, stranded: p.stranded.length };
      },
      legalTwists: () => legalTwists(this.session.board),
      solve: () => this.solver.solve(this.session.board),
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
        for (const cell of TWIST_CELLS[twist]) {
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
            return { cell, x0: at.x, y0: at.y, x1: at.x + dx, y1: at.y + dy };
          }
        }
        return null;
      },
    };
  }
}
