/** One play-through of a level: board history, rewind, stars. No rendering. */

import { type Level } from '../core/generator';
import {
  type Board,
  type MovePreview,
  boardFromString,
  isCleared,
  previewMove,
  strandedColours,
} from '../core/rules';

export class Session {
  readonly level: Level;
  /** history[i] = board after i twists. */
  private history: Board[];
  /** moves[i] = the move that produced history[i + 1]. */
  private moves: number[] = [];
  private cursor = 0;

  constructor(level: Level) {
    this.level = level;
    this.history = [boardFromString(level.board)];
  }

  get board(): Board {
    return this.history[this.cursor];
  }

  /** Twists used so far (rewinding gives them back). */
  get twists(): number {
    return this.cursor;
  }

  /** Length of the timeline, including any future that a rewind has not yet overwritten. */
  get timelineLength(): number {
    return this.history.length;
  }

  get cleared(): boolean {
    return isCleared(this.board);
  }

  /** Colours stranded with 1-2 blobs: the level cannot be finished from here. */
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
    this.history.push(p.board);
    this.moves.push(move);
    this.cursor++;
    return p;
  }

  /** Scrub to any point on the timeline. */
  jump(index: number): void {
    this.cursor = Math.max(0, Math.min(this.history.length - 1, Math.round(index)));
  }

  /**
   * If every twist so far followed the stored solution, the next stored move; otherwise null
   * (the hint system then asks the solver).
   */
  nextOnParLine(): number | null {
    const solution = this.level.solution;
    if (this.cursor >= solution.length) return null;
    for (let i = 0; i < this.cursor; i++) if (this.moves[i] !== solution[i]) return null;
    return solution[this.cursor];
  }

  /** 3 stars at or under par, 2 within two twists of par, otherwise 1. */
  stars(): number {
    if (this.twists <= this.level.par) return 3;
    if (this.twists <= this.level.par + 2) return 2;
    return 1;
  }
}
