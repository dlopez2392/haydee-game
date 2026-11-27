/**
 * One play-through of a stage: one or more shells played back to back.
 * Holds the board history of the current shell (for rewind), banks finished shells, and
 * computes stars. No rendering.
 */

import { type Level, type Stage } from '../core/generator';
import { starsFor } from '../core/journey';
import {
  type Board,
  type MovePreview,
  boardFromString,
  isCleared,
  previewMove,
  strandedColours,
} from '../core/rules';

export class Session {
  readonly stage: Stage;
  private shellAt = 0;
  /** history[i] = board after i twists in the current shell. */
  private history: Board[] = [];
  /** moves[i] = the move that produced history[i + 1]; chains[i] = its cascade depth. */
  private moves: number[] = [];
  private chains: number[] = [];
  private cursor = 0;
  /** Twists and cascade depths of the shells already cleared. */
  private bankedTwists = 0;
  private bankedChains: number[] = [];
  /** How many times the player stepped back in time (reported with a Daily Cube result). */
  rewinds = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    this.startShell(0);
  }

  private startShell(index: number): void {
    this.shellAt = index;
    this.history = [boardFromString(this.stage.shells[index].board)];
    this.moves = [];
    this.chains = [];
    this.cursor = 0;
  }

  get shellIndex(): number {
    return this.shellAt;
  }

  get shellCount(): number {
    return this.stage.shells.length;
  }

  get shell(): Level {
    return this.stage.shells[this.shellAt];
  }

  get board(): Board {
    return this.history[this.cursor];
  }

  /** Twists used so far across all shells (rewinding gives them back). */
  get twists(): number {
    return this.bankedTwists + this.cursor;
  }

  /** Twists made in the current shell: the position on its timeline. */
  get shellTwists(): number {
    return this.cursor;
  }

  /** Length of the current shell's timeline, including any future a rewind has not overwritten. */
  get timelineLength(): number {
    return this.history.length;
  }

  /** The current shell is empty of blobs. */
  get shellCleared(): boolean {
    return isCleared(this.board);
  }

  /** Every shell is cleared: the Core cracks. */
  get cleared(): boolean {
    return this.shellCleared && this.shellAt === this.stage.shells.length - 1;
  }

  /** Colours stranded with 1-2 blobs: the shell cannot be finished from here. */
  get stranded(): number[] {
    return strandedColours(this.board);
  }

  get dead(): boolean {
    return this.stranded.length > 0;
  }

  preview(move: number): MovePreview {
    return previewMove(this.board, move);
  }

  /** Commit a move. Any rewound future is discarded. */
  commit(move: number): MovePreview {
    const p = previewMove(this.board, move);
    this.history.length = this.cursor + 1;
    this.moves.length = this.cursor;
    this.chains.length = this.cursor;
    this.history.push(p.board);
    this.moves.push(move);
    this.chains.push(p.result.steps);
    this.cursor++;
    return p;
  }

  /** Scrub to any point on the current shell's timeline. */
  jump(index: number): void {
    const target = Math.max(0, Math.min(this.history.length - 1, Math.round(index)));
    if (target < this.cursor) this.rewinds++;
    this.cursor = target;
  }

  /** Bank the cleared shell and start the next one. Returns false if this was the last. */
  advanceShell(): boolean {
    if (!this.shellCleared || this.shellAt >= this.stage.shells.length - 1) return false;
    this.bankedTwists += this.cursor;
    this.bankedChains.push(...this.chains.slice(0, this.cursor));
    this.startShell(this.shellAt + 1);
    return true;
  }

  /** Cascade depth of every twist on the path actually taken (0 = nothing melted). */
  chainLog(): number[] {
    return [...this.bankedChains, ...this.chains.slice(0, this.cursor)];
  }

  /**
   * If every twist in this shell so far followed its stored solution, the next stored move;
   * otherwise null (the hint system then asks the solver).
   */
  nextOnParLine(): number | null {
    const solution = this.shell.solution;
    if (this.cursor >= solution.length) return null;
    for (let i = 0; i < this.cursor; i++) if (this.moves[i] !== solution[i]) return null;
    return solution[this.cursor];
  }

  stars(): number {
    return starsFor(this.twists, this.stage.par, this.stage.shells.length);
  }
}
