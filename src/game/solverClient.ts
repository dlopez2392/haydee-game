import { type Board } from '../core/rules';
import { solve } from '../core/solver';

/** Asks the solver worker for a solution; falls back to solving inline if workers are unavailable. */
export class SolverClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private waiting = new Map<number, (moves: number[] | null) => void>();

  constructor() {
    try {
      this.worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: number; moves: number[] | null }>) => {
        this.waiting.get(e.data.id)?.(e.data.moves);
        this.waiting.delete(e.data.id);
      };
      this.worker.onerror = () => {
        // Resolve everything inline from now on.
        this.worker = null;
        for (const [, resolve] of this.waiting) resolve(null);
        this.waiting.clear();
      };
    } catch {
      this.worker = null;
    }
  }

  solve(board: Board): Promise<number[] | null> {
    if (!this.worker) return Promise.resolve(solve(board, { beam: 150 }).moves);
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.worker!.postMessage({ id, board: Array.from(board) });
    });
  }
}
