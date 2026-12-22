/** Everything pearls are for between runs: tools, upgrades, friends and the Pearl Path. No graphics, no storage. */

// ---- tools: found on the way, used with a tap
export type Tool = 'dash' | 'magnet' | 'storm' | 'bubble';
export interface ToolInfo { id: Tool; name: string; line: string; colour: string; secs: number }
export const TOOLS: readonly ToolInfo[] = [
  { id: 'dash', name: 'Jet Burst', line: 'Blast through everything', colour: '#ff8a3c', secs: 2.4 },
  { id: 'magnet', name: 'Pearl Magnet', line: 'Every pearl flies to you', colour: '#ff5a7a', secs: 7 },
  { id: 'storm', name: 'Thunderclap', line: 'Turns dangers into pearls', colour: '#ffd23f', secs: 0 },
  { id: 'bubble', name: 'Bubble Shield', line: 'Bounces off one hit', colour: '#34e8d8', secs: 9 },
];
export const toolInfo = (id: Tool): ToolInfo => TOOLS.find((t) => t.id === id)!;

// ---- upgrades: five levels each, kept for good
export type Upgrade = 'spring' | 'reach' | 'purse' | 'luck' | 'tools' | 'tide';
export interface UpgradeInfo { id: Upgrade; name: string; line: (n: number) => string; colour: string }
export const UPGRADES: readonly UpgradeInfo[] = [
  { id: 'spring', name: 'Strong Tail', line: (n) => `Leaps go ${n * 6}% higher`, colour: '#5ff0d0' },
  { id: 'reach', name: 'Wide Fins', line: (n) => `Pearls drift in from ${n * 15}% further`, colour: '#8fb4ff' },
  { id: 'purse', name: 'Deep Pockets', line: (n) => `Bring home ${n * 10}% more pearls`, colour: '#ffc93c' },
  { id: 'luck', name: 'Treasure Nose', line: (n) => `Barrels and chests hold ${n * 20}% more`, colour: '#ff9a5c' },
  { id: 'tools', name: 'Clever Paws', line: (n) => `Tools last ${n * 12}% longer`, colour: '#ff7ab8' },
  { id: 'tide', name: 'Long Tide', line: (n) => `Tide Rush lasts ${n * 7}% longer`, colour: '#c98bff' },
];
export const LEVEL_COST = [100, 250, 600, 1400, 3000] as const;
export const MAX_LEVEL = LEVEL_COST.length;

// ---- friends: one swims beside you, and each changes how you play
export type Mate = 'turtle' | 'puffer' | 'seahorse' | 'octo' | 'raylet' | 'drake';
/** `cost` 0 means it is met on the Pearl Path instead of bought. */
export interface MateInfo { id: Mate; name: string; line: string; cost: number }
export const MATES: readonly MateInfo[] = [
  { id: 'turtle', name: 'Shelby', line: 'Takes one hit for you in every world', cost: 0 },
  { id: 'puffer', name: 'Pop', line: 'Bursts a danger in your way every 9 seconds', cost: 700 },
  { id: 'seahorse', name: 'Coral', line: 'Draws in pearls from far and wide', cost: 1300 },
  { id: 'octo', name: 'Inky', line: 'Packs you a tool, and tools last longer', cost: 2200 },
  { id: 'raylet', name: 'Skye', line: 'Flutter twice in every leap', cost: 3600 },
  { id: 'drake', name: 'Little Serpent', line: 'Tide Rush fills a third faster', cost: 0 },
];

// ---- the Pearl Path: every pearl you ever collect counts, even after you spend it
export type Reward = { pearls: number } | { mate: Mate } | { skin: string } | { level: Upgrade } | { start: number } | { bag: true } | { slot: true };
export interface Step { at: number; name: string; line: string; give: Reward }
export const PATH: readonly Step[] = [
  { at: 100, name: 'Shelby the turtle', line: 'Your first friend', give: { mate: 'turtle' } },
  { at: 300, name: '150 pearls', line: 'A little something to spend', give: { pearls: 150 } },
  { at: 600, name: 'Wide Fins', line: 'A free level', give: { level: 'reach' } },
  { at: 1000, name: 'Packed bag', line: 'Start every run with a tool', give: { bag: true } },
  { at: 1600, name: 'Sunset kin', line: 'Only found on the path', give: { skin: 'sunset' } },
  { at: 2500, name: 'Ember Ruins', line: 'Start a run from here', give: { start: 1 } },
  { at: 3500, name: 'Strong Tail', line: 'A free level', give: { level: 'spring' } },
  { at: 5000, name: 'Second pocket', line: 'Carry two tools at once', give: { slot: true } },
  { at: 7000, name: 'Glowdeep', line: 'Start a run from here', give: { start: 2 } },
  { at: 9000, name: 'Nebula kin', line: 'Only found on the path', give: { skin: 'nebula' } },
  { at: 12000, name: 'Frostbloom', line: 'Start a run from here', give: { start: 3 } },
  { at: 16000, name: '3,000 pearls', line: 'Spend them well', give: { pearls: 3000 } },
  { at: 22000, name: 'Little Serpent', line: 'It has heard of you', give: { mate: 'drake' } },
  { at: 30000, name: 'Leviathan kin', line: 'The last scale on the path', give: { skin: 'leviathan' } },
];

/** What a run is allowed to use. */
export interface Perks { levels: Partial<Record<Upgrade, number>>; mate: Mate | null; bag: boolean; slots: number }
export const NO_PERKS: Perks = { levels: {}, mate: null, bag: false, slots: 1 };
