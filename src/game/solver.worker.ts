/// <reference lib="webworker" />
/** Runs the solver and the stage generator off the main thread. */
import { type StageConfig, generateStage } from '../core/generator';
import { solve } from '../core/solver';

export type WorkerRequest =
  | { id: number; kind: 'solve'; board: number[] }
  | { id: number; kind: 'generate'; seed: number; config: StageConfig };

/**
 * Search effort for stages generated on the device. These are fixed so that every device
 * computes the same par for the same seed (the Daily Cube must be identical for everyone).
 */
export const DEVICE_GENERATION = { beams: [50, 200], proveUpTo: 3 };

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const request = e.data;
  const post = (payload: object): void => (self as unknown as Worker).postMessage({ id: request.id, ...payload });
  try {
    if (request.kind === 'solve') {
      post({ moves: solve(Uint8Array.from(request.board), { beam: 150 }).moves });
    } else {
      post({ stage: generateStage(request.seed, request.config, DEVICE_GENERATION) });
    }
  } catch (err) {
    post({ error: String(err) });
  }
};
