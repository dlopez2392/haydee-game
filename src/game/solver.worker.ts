/// <reference lib="webworker" />
/** Runs the solver off the main thread for the hint button. */
import { solve } from '../core/solver';

self.onmessage = (e: MessageEvent<{ id: number; board: number[] }>) => {
  const { id, board } = e.data;
  const result = solve(Uint8Array.from(board), { beam: 150 });
  (self as unknown as Worker).postMessage({ id, moves: result.moves });
};
