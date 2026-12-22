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
export type Upgrade = 'spring' | 'reach' | 'purse' | 'luck' | 'tools' | 'hide';
export interface UpgradeInfo { id: Upgrade; name: string; line: (n: number) => string; colour: string }
export const UPGRADES: readonly UpgradeInfo[] = [
  { id: 'spring', name: 'Strong Tail', line: (n) => `Leaps go ${n * 6}% higher`, colour: '#5ff0d0' },
  { id: 'reach', name: 'Wide Fins', line: (n) => `Pearls drift in from ${n * 15}% further`, colour: '#8fb4ff' },
  { id: 'purse', name: 'Deep Pockets', line: (n) => `Bring home ${n * 10}% more pearls`, colour: '#ffc93c' },
  { id: 'luck', name: 'Treasure Nose', line: (n) => `Barrels and chests hold ${n * 20}% more`, colour: '#ff9a5c' },
  { id: 'tools', name: 'Clever Paws', line: (n) => `Tools last ${n * 12}% longer`, colour: '#ff7ab8' },
  { id: 'hide', name: 'Thick Skin', line: (n) => `Safe for ${n * 10}% longer after a knock`, colour: '#c98bff' },
];
export const LEVEL_COST = [80, 200, 450, 900, 1800] as const;
export const MAX_LEVEL = LEVEL_COST.length;

// ---- friends: one swims beside you, and each changes how you play
export type Mate = 'turtle' | 'puffer' | 'seahorse' | 'octo' | 'raylet' | 'drake';
/** `cost` 0 means it is met on the Pearl Path instead of bought. */
export interface MateInfo { id: Mate; name: string; line: string; cost: number }
export const MATES: readonly MateInfo[] = [
  { id: 'turtle', name: 'Shelby', line: 'Takes one knock for you in every level', cost: 0 },
  { id: 'puffer', name: 'Pop', line: 'Now and then bursts a danger in your way', cost: 400 },
  { id: 'seahorse', name: 'Coral', line: 'Draws in pearls from far and wide', cost: 700 },
  { id: 'octo', name: 'Inky', line: 'Packs you a tool, and tools last longer', cost: 1100 },
  { id: 'raylet', name: 'Skye', line: 'Flutter twice in every leap', cost: 1600 },
  { id: 'drake', name: 'Little Serpent', line: 'Perfect dives smash what is close ahead', cost: 0 },
];

// ---- the Pearl Path: every pearl you ever collect counts, even after you spend it
export type Reward = { pearls: number } | { mate: Mate } | { skin: string } | { level: Upgrade } | { start: number } | { bag: true } | { slot: true };
export interface Step { at: number; name: string; line: string; give: Reward }
export const PATH: readonly Step[] = [
  { at: 80, name: 'Shelby the turtle', line: 'Your first friend', give: { mate: 'turtle' } },
  { at: 200, name: '150 pearls', line: 'A little something to spend', give: { pearls: 150 } },
  { at: 400, name: 'Wide Fins', line: 'A free level', give: { level: 'reach' } },
  { at: 650, name: 'Packed bag', line: 'Set out with a tool in hand', give: { bag: true } },
  { at: 1000, name: 'Sunset kin', line: 'Only found on the path', give: { skin: 'sunset' } },
  { at: 1500, name: 'Ember Ruins', line: 'Endless can start here', give: { start: 1 } },
  { at: 2100, name: 'Strong Tail', line: 'A free level', give: { level: 'spring' } },
  { at: 2900, name: 'Second pocket', line: 'Carry two tools at once', give: { slot: true } },
  { at: 3800, name: 'Glowdeep', line: 'Endless can start here', give: { start: 2 } },
  { at: 5000, name: 'Nebula kin', line: 'Only found on the path', give: { skin: 'nebula' } },
  { at: 6500, name: 'Frostbloom', line: 'Endless can start here', give: { start: 3 } },
  { at: 8500, name: '1,500 pearls', line: 'Spend them well', give: { pearls: 1500 } },
  { at: 11000, name: 'Little Serpent', line: 'It has heard of you', give: { mate: 'drake' } },
  { at: 15000, name: 'Leviathan kin', line: 'The last scale on the path', give: { skin: 'leviathan' } },
];

/** What a run is allowed to use. */
export interface Perks { levels: Partial<Record<Upgrade, number>>; mate: Mate | null; bag: boolean; slots: number }
export const NO_PERKS: Perks = { levels: {}, mate: null, bag: false, slots: 1 };
