/** Bot players used to measure level quality. */

import { DOWNS } from './lattice';
import { type Rng } from './rng';
import { type Board, applyMove, isCleared, isDead, legalTwists, makeMove } from './rules';

export interface PlayResult {
  outcome: 'cleared' | 'dead' | 'stalled';
  twists: number;
  /** Cascade depth of every twist that fused something. */
  cascades: number[];
}

export type BotPolicy =
  /** Always take the biggest immediate pop (ties: deeper cascade, then random). */
  | 'greedy'
  /** Greedy, but never take a pop that strands a colour (a player who has learned to count). */
  | 'careful'
  /** Take any fusing twist at random (a player who pops the first thing they see). */
  | 'casual';

/**
 * Simulated play. With no acceptable fusing twist available the bot fiddles with a random twist,
 * like a player would. Stops on a clear, on a dead state (a colour stranded with 1-2 blobs),
 * or after maxTwists.
 */
export function botPlay(start: Board, rng: Rng, policy: BotPolicy, maxTwists = 60): PlayResult {
  let board = start;
  const cascades: number[] = [];
  for (let twists = 0; twists < maxTwists; twists++) {
    if (isCleared(board)) return { outcome: 'cleared', twists, cascades };
    if (isDead(board)) return { outcome: 'dead', twists, cascades };
    const twistsHere = legalTwists(board);
    let options: { board: Board; popped: number; steps: number }[] = [];
    for (const twist of twistsHere) {
      for (let down = 0; down < DOWNS; down++) {
        const { board: next, result } = applyMove(board, makeMove(twist, down));
        if (result.popped === 0) continue;
        if (policy === 'careful' && isDead(next)) continue;
        const option = { board: next, popped: result.popped, steps: result.steps };
        if (policy === 'casual') {
          options.push(option);
          continue;
        }
        const top = options[0];
        if (!top || option.popped > top.popped || (option.popped === top.popped && option.steps > top.steps)) {
          options = [option];
        } else if (option.popped === top.popped && option.steps === top.steps) {
          options.push(option);
        }
      }
    }
    if (options.length > 0) {
      const choice = rng.pick(options);
      cascades.push(choice.steps);
      board = choice.board;
      continue;
    }
    // Nothing acceptable fuses: fiddle with a twist that pops nothing, if one exists.
    const quiet: Board[] = [];
    const forced: { board: Board; steps: number }[] = [];
    for (const twist of twistsHere) {
      for (let down = 0; down < DOWNS; down++) {
        const { board: next, result } = applyMove(board, makeMove(twist, down));
        if (result.popped === 0) quiet.push(next);
        else forced.push({ board: next, steps: result.steps });
      }
    }
    if (quiet.length > 0) {
      board = rng.pick(quiet);
    } else {
      const choice = rng.pick(forced);
      cascades.push(choice.steps);
      board = choice.board;
    }
  }
  if (isCleared(board)) return { outcome: 'cleared', twists: maxTwists, cascades };
  return { outcome: isDead(board) ? 'dead' : 'stalled', twists: maxTwists, cascades };
}

export const greedyPlay = (start: Board, rng: Rng, maxTwists = 60): PlayResult =>
  botPlay(start, rng, 'greedy', maxTwists);

/**
 * Of all the distinct fusing twists available on a board, the fraction that immediately strand
 * a colour. Measures how many of the tempting moves are traps.
 */
export function trapRate(board: Board): { fusing: number; traps: number } {
  let fusing = 0;
  let traps = 0;
  for (const twist of legalTwists(board)) {
    for (let down = 0; down < DOWNS; down++) {
      const { board: next, result } = applyMove(board, makeMove(twist, down));
      if (result.popped === 0) continue;
      fusing++;
      if (isDead(next)) traps++;
    }
  }
  return { fusing, traps };
}

/** Cascade depth of each fusing move in a solution. */
export function solutionCascades(start: Board, solution: number[]): number[] {
  const out: number[] = [];
  let board = start;
  for (const move of solution) {
    const { board: next, result } = applyMove(board, move);
    if (result.steps > 0) out.push(result.steps);
    board = next;
  }
  return out;
}
