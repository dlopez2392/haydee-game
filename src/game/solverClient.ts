import { type Stage, type StageConfig, generateStage } from '../core/generator';
import { type Board } from '../core/rules';
import { solve } from '../core/solver';
import { DEVICE_GENERATION } from './solver.worker';

interface Reply {
  id: number;
  moves?: number[] | null;
  stage?: Stage;
  error?: string;
}

/**
 * Talks to the solver worker: hints (solve) and on-device stage generation.
 * Falls back to running inline if workers are unavailable.
 */
export class SolverClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private waiting = new Map<number, { resolve: (reply: Reply) => void; inline: () => Reply }>();

  constructor() {
    try {
      this.worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<Reply>) => {
        this.waiting.get(e.data.id)?.resolve(e.data);
        this.waiting.delete(e.data.id);
      };
      this.worker.onerror = () => {
        // The worker failed to start or crashed: finish pending work inline and stop using it.
        this.worker = null;
        for (const [id, job] of this.waiting) job.resolve({ ...job.inline(), id });
        this.waiting.clear();
      };
    } catch {
      this.worker = null;
    }
  }

  private ask(message: object, inline: () => Reply): Promise<Reply> {
    if (!this.worker) return Promise.resolve(inline());
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.waiting.set(id, { resolve, inline });
      this.worker!.postMessage({ id, ...message });
    });
  }

  async solve(board: Board): Promise<number[] | null> {
    const cells = Array.from(board);
    const reply = await this.ask({ kind: 'solve', board: cells }, () => ({
      id: 0,
      moves: solve(Uint8Array.from(cells), { beam: 150 }).moves,
    }));
    return reply.moves ?? null;
  }

  async generate(seed: number, config: StageConfig): Promise<Stage> {
    const reply = await this.ask({ kind: 'generate', seed, config }, () => ({
      id: 0,
      stage: generateStage(seed, config, DEVICE_GENERATION),
    }));
    if (!reply.stage) throw new Error(reply.error ?? 'stage generation failed');
    return reply.stage;
  }
}
