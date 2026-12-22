/** Powers offered three at a time at each Tide Gate. They stack for the rest of the run. */
export type Boon = 'moon' | 'shell' | 'gold' | 'song' | 'tide' | 'razor' | 'comet' | 'nerve';
export interface BoonInfo { id: Boon; name: string; line: string; colour: string; max: number }
export const BOONS: readonly BoonInfo[] = [
  { id: 'moon', name: 'Moon Pull', line: 'Pearls fly to you', colour: '#8fb4ff', max: 3 },
  { id: 'shell', name: 'Guardian Shell', line: 'Shrugs off one hit', colour: '#5ff0d0', max: 3 },
  { id: 'gold', name: 'Golden Tide', line: 'Pearls count for more', colour: '#ffc93c', max: 3 },
  { id: 'song', name: 'Kin Song', line: 'Rescues bring a friend', colour: '#ff7ab8', max: 2 },
  { id: 'tide', name: 'Long Tide', line: 'Tide Rush lasts longer', colour: '#ff8a3c', max: 3 },
  { id: 'razor', name: 'Razor Wake', line: 'Perfect dives smash the way ahead', colour: '#ff5a5a', max: 3 },
  { id: 'comet', name: 'Comet Leap', line: 'High leaps burn through anything', colour: '#c98bff', max: 3 },
  { id: 'nerve', name: 'Steel Nerve', line: 'Close calls pay triple', colour: '#c8f060', max: 2 },
];
export const boonInfo = (id: Boon): BoonInfo => BOONS.find((b) => b.id === id)!;
