/** Pictures of the game's own models, taken with its own shaders (node tools/studio.cjs). */
import type { Mate, Tool, Upgrade } from './core/meta';

const all = import.meta.glob<string>('./icons/*.webp', { eager: true, import: 'default' });
const at = (n: string): string => all[`./icons/${n}.webp`] ?? '';
export const PICTURE: Record<Mate | Tool | Upgrade, string> = {
  drake: at('drake'), octo: at('octo'), puffer: at('puffer'), raylet: at('raylet'), seahorse: at('seahorse'), turtle: at('turtle'),
  bubble: at('tbubble'), dash: at('tdash'), magnet: at('tmagnet'), storm: at('tstorm'),
  spring: at('tail'), reach: at('fins'), purse: at('purse'), luck: at('chest'), tools: at('tmagnet'), hide: at('tide'),
};
export const THING = { medal: at('medal'), flag: at('flag'), pearls: at('pearls'), calendar: at('calendar') };
const shots = import.meta.glob<string>('./levels/*.webp', { eager: true, import: 'default' });
/** A photograph of each level (node tools/postcards.cjs). */
export const levelPicture = (id: number): string => shots[`./levels/${String(id + 1).padStart(2, '0')}.webp`] ?? '';
export const skinPicture = (id: string): string => at(`k-${id}`);
