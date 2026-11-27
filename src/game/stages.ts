/** Where stages come from: the built-in journey pack, or generated on the device and cached. */

import { type Stage } from '../core/generator';
import { dailyStage, journeyStage } from '../core/journey';
import pack from '../levels/journey.json';
import { type Save } from './save';
import { type SolverClient } from './solverClient';

const PACK = pack as Stage[];

/** Journey levels with a prebuilt stage (par proven or solver-best at build time). */
export const PACK_SIZE = PACK.length;

export class Stages {
  constructor(
    private solver: SolverClient,
    private save: Save,
  ) {}

  /** True if the stage is available without generating (so no loading state is needed). */
  journeyReady(level: number): boolean {
    return level <= PACK.length || this.save.cached<Stage>(`journey.${level}`) !== null;
  }

  /** The stage for a 1-based journey level. Beyond the pack it is generated once, then cached. */
  async journey(level: number): Promise<Stage> {
    if (level <= PACK.length) return PACK[level - 1];
    const name = `journey.${level}`;
    const cached = this.save.cached<Stage>(name);
    if (cached) return cached;
    const { seed, config } = journeyStage(level);
    const stage = await this.solver.generate(seed, config);
    this.save.cache(name, stage);
    return stage;
  }

  /** The Daily Cube for a UTC date key. Generated on the device: identical for everyone. */
  async daily(key: string): Promise<Stage> {
    const name = `daily.${key}`;
    const cached = this.save.cached<Stage>(name);
    if (cached) return cached;
    const { seed, config } = dailyStage(key);
    const stage = await this.solver.generate(seed, config);
    this.save.cache(name, stage);
    return stage;
  }
}
