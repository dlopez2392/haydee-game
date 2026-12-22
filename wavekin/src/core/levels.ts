import type { Kind } from './course';

/** What a level asks for before it will let you through. */
export type Goal = { kind: 'reach' | 'escape' } | { kind: 'rescue' | 'hoops' | 'orbs'; need: number; of: number };
export interface Danger { name: string; line: string }
export interface Level {
  id: number; name: string; line: string;
  /** Which place it is set in; see render/biomes.ts. */
  look: string;
  goal: Goal;
  /** Metres a second. */
  pace: number;
  /** What happens, in order. The words are explained in stage.ts. */
  plan: string;
  /** Dangers scattered beside the line: how many per beat, how close they may stand (0 roomy, 1 tight), and which. */
  heat: number; tight: number; mix: Kind[];
  /** Something swims after you, this much faster than you cruise. */
  chase?: number;
  /** Gusts push you this many metres aside. */
  wind?: number;
  /** How hard the way winds (1 is a good bend), and how soon one bend follows another. */
  bends?: number; quick?: number;
  /** Height of the waves; 1 is normal. */
  swell?: number;
  boss?: 'serpent' | 'kraken';
  /** What is new here, introduced before the level starts. */
  fresh?: Danger;
  /** The last act: its name, and what to do about it. */
  end: Danger;
  tune: number;
}
export interface Chapter { name: string; line: string; stars: number }

/** Each chapter opens once enough stars have been found. */
export const CHAPTERS: readonly Chapter[] = [
  { name: 'Coral Lagoon', line: 'Where every kin is born', stars: 0 },
  { name: 'Wreckers’ Coast', line: 'Ships came here once. None left', stars: 4 },
  { name: 'Ember Ruins', line: 'A drowned city under a burning mountain', stars: 9 },
  { name: 'Glowdeep', line: 'The night sea lights itself', stars: 15 },
  { name: 'Frostbloom', line: 'The end of the world, and what lives there', stars: 22 },
];
export const PER_CHAPTER = 4;

type Draft = Omit<Level, 'id'>;
const L: Draft[] = [
  // ---- Coral Lagoon: the moves
  { name: 'First Light', line: 'Swim out past the reef', look: 'lagoon', goal: { kind: 'reach' }, pace: 20, heat: 0.15, tight: -0.1, mix: ['pillar', 'mine'], bends: 0.7, quick: 0.8, tune: 0, fresh: { name: 'Surge', line: 'Close calls and perfect dives fill it. Tap to smash through' },
    plan: 'rest hop:4 stream hop:5 bar *low hop:6 slalom bones:7 *high fork hop:5 *wide jet slalom finale whale hop:6 whale slalom whale',
    end: { name: 'The morning leap', line: 'When they jump, jump with them' } },
  { name: 'Lost and Found', line: 'The storm scattered them', look: 'gold', goal: { kind: 'rescue', need: 3, of: 6 }, pace: 21, heat: 0.35, tight: 0.05, mix: ['jelly', 'pillar', 'jelly'], bends: 0.9, quick: 1.1, tune: 0, fresh: { name: 'Jellies', line: 'They drift up and down. Watch before you go' },
    plan: 'rest drift hop:5 *wide stream drift gift *geode drift jet bar hop:6 roots:4 fork drift wall *high drift finale swarm:4 whirl swarm:5 hop:6 swarm:4',
    end: { name: 'The great bloom', line: 'Slow down with your eyes, not your thumb' } },
  { name: 'Kelp Cathedral', line: 'Stay under. The way is marked', look: 'kelp', goal: { kind: 'hoops', need: 5, of: 13 }, pace: 21.5, heat: 0.25, tight: 0, mix: ['pillar', 'pillar', 'mine'], bends: 1.2, quick: 1.2, tune: 1, fresh: { name: 'Urchin wheels', line: 'Go through the middle' },
    plan: 'dip weave spin roots:5 *low dip spin chest fork stream wall spin *geode dip roots:4 spin wall finale spin spin weave *spin spin spin',
    end: { name: 'The wheel road', line: 'Straight through the hubs' } },
  { name: 'Something Big', line: 'Do not look back', look: 'dusk', goal: { kind: 'escape' }, pace: 24, heat: 0.4, tight: 0.15, mix: ['pillar', 'mine'], chase: 1.7, bends: 1.1, quick: 1, tune: 1, fresh: { name: 'It is faster than you', line: 'Hoops and fast water keep you ahead' },
    plan: 'rest whirl hop:5 slalom *wide whirl wall bones:9 bar gift *low jet whirl fork whirl *high wall whirl hop:6 finale whirl wall slalom whirl bar whirl wall wall whirl',
    end: { name: 'It can taste you', line: 'Do not touch a thing' } },
  // ---- Wreckers' Coast: things that swing, snare and strike
  { name: 'The Breakers', line: 'Mind the anchors', look: 'fog', goal: { kind: 'reach' }, pace: 23, heat: 0.4, tight: 0.25, mix: ['mine', 'pillar', 'swing'], bends: 0.8, quick: 0.9, tune: 1, fresh: { name: 'Swinging anchors', line: 'Pass on the side it has just left' },
    plan: 'rest swing hop:5 swing *low bar stream chest fork fleet:6 *wide wall swing slalom jet *high swing bar finale surf swing surf swing surf hop:7',
    end: { name: 'The three sisters', line: 'Great waves. Dive deep, right under them' } },
  { name: 'Ghost Nets', line: 'Find the holes, free the trapped', look: 'wreck', goal: { kind: 'rescue', need: 4, of: 8 }, pace: 23.5, heat: 0.1, tight: 0, mix: ['mine', 'jelly'], bends: 0.8, quick: 1.2, tune: 1, fresh: { name: 'Ghost nets', line: 'Through the hole, or right over the top' },
    plan: 'rest net net hop:6 net *low stream net gift *fork net galleon:7 bar net swing *high net jet finale net net swing net net swing net',
    end: { name: 'The last trawler', line: 'Every net it ever lost' } },
  { name: 'Thunderhead', line: 'Lightning cannot reach the deep', look: 'storm', goal: { kind: 'reach' }, pace: 25, heat: 0.2, tight: 0.3, mix: ['mine', 'bolt', 'pillar'], swell: 2.3, bends: 1, quick: 0.8, tune: 2, fresh: { name: 'Lightning', line: 'Where the water glows, dive' },
    plan: 'rest bolt hop:6 bolt *low swing stream bolt chest fork galleon:8 *wide wall bolt jet swing *high bolt rest wall finale surf bolt bolt surf bolt surf bolt',
    end: { name: 'The eye of it', line: 'Fire above, and walls of water' } },
  { name: 'The Great Serpent', line: 'Take the sparks from its coils', look: 'storm', goal: { kind: 'orbs', need: 8, of: 15 }, pace: 25, heat: 0.5, tight: 0.35, mix: ['mine', 'bolt'], swell: 1.6, boss: 'serpent', bends: 0.5, quick: 0.7, tune: 2, fresh: { name: 'The Great Serpent', line: 'Fly down the inside of its coils and take what glows' },
    plan: 'rest stream bolt coil *wide rest net coil *geode bolt fork jet *high finale coil rest',
    end: { name: 'Its last turn', line: 'The tightest coil of all' } },
  // ---- Ember Ruins: stone, fire and tight places
  { name: 'Street of Columns', line: 'The old road still stands', look: 'ember', goal: { kind: 'hoops', need: 7, of: 15 }, pace: 26, heat: 0.3, tight: 0.2, mix: ['pillar', 'pillar', 'bar'], bends: 0.5, quick: 0.7, tune: 1, fresh: { name: 'Falling columns', line: 'Go under, or round the broken end' },
    plan: 'slalom wall hop:6 topple *wide wall bar colossus chest *fork wall jet topple slalom *high topple stream wall finale cascade hop:7 wall cascade',
    end: { name: 'It all comes down', line: 'Stay low. Keep moving' } },
  { name: 'The Sunken Halls', line: 'No sky down here', look: 'halls', goal: { kind: 'reach' }, pace: 24, heat: 0, tight: 0.1, mix: ['fang', 'mine'], bends: 1.4, quick: 1.5, tune: 1, fresh: { name: 'No way up', line: 'There is rock above you. Steer by depth' },
    plan: 'rest in fang tunnel press *low fang spin stream tunnel fang *wide press fang spin *geode press fang stream finale press press fang press press out',
    end: { name: 'The grinding gates', line: 'Slip through while they gape' } },
  { name: 'Mount Cinder', line: 'They are hiding from the fire', look: 'ash', goal: { kind: 'rescue', need: 4, of: 8 }, pace: 26, heat: 0.15, tight: 0.25, mix: ['rock', 'pillar'], bends: 1, quick: 1, tune: 1, fresh: { name: 'Falling fire', line: 'A ring on the water shows where it will land' },
    plan: 'rest rock geyser rock *low pour rock gift fork geyser *high bar colossus rock stream *wide rock pour jet rock wall finale pour rock pour rock pour geyser',
    end: { name: 'The mountain pours', line: 'It cannot burn the deep' } },
  { name: 'Outrun the Mountain', line: 'It has woken up', look: 'erupt', goal: { kind: 'escape' }, pace: 28, heat: 0.5, tight: 0.4, mix: ['rock', 'pillar', 'mine'], chase: 1.8, bends: 1.4, quick: 1.1, tune: 1, fresh: { name: 'The fire tide', line: 'Never let it touch you' },
    plan: 'whirl rock whirl wall *wide whirl geyser *high fork whirl rock colossus pour rock *low whirl topple jet geyser finale rock whirl cascade whirl pour whirl rock whirl',
    end: { name: 'The road is falling', line: 'Do not look back' } },
  // ---- Glowdeep: the dark, and what shines in it
  { name: 'Moonbells', line: 'Never touch the water', look: 'glow', goal: { kind: 'hoops', need: 6, of: 14 }, pace: 26, heat: 0.5, tight: 0.4, mix: ['jelly', 'jelly', 'pillar'], bends: 0.9, quick: 0.8, tune: 2,
    plan: 'rest bell drift *high stream chest fork bell roots:5 *wide manta *geode jet bell finale swarm:4 whale bell swarm:4 whale',
    end: { name: 'The moon whales', line: 'They come up when the bells ring' } },
  { name: 'Crystal Hollow', line: 'The walls are awake', look: 'hollow', goal: { kind: 'rescue', need: 4, of: 8 }, pace: 25, heat: 0.1, tight: 0.25, mix: ['fang', 'jelly'], bends: 1.5, quick: 1.7, tune: 2, fresh: { name: 'Live current', line: 'It climbs and falls. Go over or under' },
    plan: 'rest in tunnel arc fang stream *low arc tunnel fang arc *wide spin arc press fang *geode stream arc spin finale arc press arc fang arc press arc out',
    end: { name: 'The beating heart', line: 'It opens. It closes. Go' } },
  { name: 'Lights Out', line: 'You are not alone', look: 'abyss', goal: { kind: 'reach' }, pace: 27, heat: 0.3, tight: 0.42, mix: ['mine', 'shark'], bends: 1.2, quick: 1.3, tune: 2, fresh: { name: 'Hunters', line: 'Red eyes mean one is coming. Step aside' },
    plan: 'dip shark weave shark *low arc bones:10 fork shark gift spin shark *wide stream shark weave *spin jet arc finale pack weave pack spin pack',
    end: { name: 'They hunt together', line: 'Surge into one, and it will think again' } },
  { name: 'The Kraken', line: 'Take its light and give it back', look: 'glow', goal: { kind: 'orbs', need: 9, of: 22 }, pace: 27, heat: 0, tight: 0.25, mix: ['mine', 'arm'], swell: 1.5, boss: 'kraken', bends: 0.5, quick: 0.7, tune: 2, fresh: { name: 'The Kraken', line: 'Every three sparks strike it once. Three strikes will do' },
    plan: 'rest arm stream arm shot arm *low galleon:6 shot arm *wide jet shot arm gift fork arm shot *high arm finale arm shot arm surf arm shot hop:7 arm shot',
    end: { name: 'It is losing', line: 'Smash an arm and its light is yours' } },
  // ---- Frostbloom: everything at once
  { name: 'Breaking Ice', line: 'Up through it, and down again', look: 'breaking', goal: { kind: 'hoops', need: 6, of: 17 }, pace: 27, heat: 0.2, tight: 0.3, mix: ['pillar', 'mine', 'swing'], bends: 1.1, quick: 1.1, tune: 3,
    plan: 'plate slalom plate topple *high stream wall fork chest spin *geode galleon:6 plate topple jet *low plate wall finale cascade chest topple plate cascade',
    end: { name: 'The shelf breaks', line: 'Under, over, but not into' } },
  { name: 'The Blue Cave', line: 'It creaks when you breathe', look: 'icecave', goal: { kind: 'rescue', need: 4, of: 9 }, pace: 25.5, heat: 0, tight: 0.15, mix: ['fang', 'rock'], bends: 1.6, quick: 1.6, tune: 3, fresh: { name: 'Falling ice', line: 'What hangs may not hang for long' },
    plan: 'rest in fang rock stream *low spin rock press tunnel chest *wide fang arc tunnel rock spin *geode press stream finale chest rock press fang rock press out',
    end: { name: 'It is all coming down', line: 'Out. Now' } },
  { name: 'White Wind', line: 'Lean into it', look: 'white', goal: { kind: 'reach' }, pace: 29, heat: 0.6, tight: 0.5, mix: ['pillar', 'swing', 'mine'], wind: 2.6, swell: 1.7, bends: 1.3, quick: 0.9, tune: 3, fresh: { name: 'The gale', line: 'Gusts shove you aside. Steer against them' },
    plan: 'rest swing wall jet net *low swing bones:8 gift fork net *wide stream hop:7 wall swing *high net wall swing finale surf swing net surf wall swing surf hop:7',
    end: { name: 'The white wall', line: 'You cannot go over it' } },
  { name: 'Leviathan', line: 'It was here before the ice', look: 'aurora', goal: { kind: 'escape' }, pace: 30, heat: 0.5, tight: 0.35, mix: ['pillar', 'shark', 'swing'], chase: 2.3, swell: 1.3, bends: 1.5, quick: 1.1, tune: 3, fresh: { name: 'Leviathan', line: 'Everything you have learned. All of it' },
    plan: 'whirl shark whirl wall *wide whirl plate bones:12 shark *fork whirl jet net *high arc stream finale surf whirl cascade whirl pack surf wall whirl hop:7',
    end: { name: 'Swim', line: 'Everything you have left' } },
];
export const LEVELS: readonly Level[] = L.map((l, i) => ({ id: i, ...l }));
export const chapterOf = (id: number): number => Math.floor(id / PER_CHAPTER);
/** One line that says what to do. */
export function goalText(l: Level): string {
  const g = l.goal;
  switch (g.kind) {
    case 'reach': return 'Reach the light';
    case 'escape': return 'Do not get caught';
    case 'rescue': return `Rescue ${g.need} babies`;
    case 'hoops': return `Thread ${g.need} hoops`;
    case 'orbs': return `Take ${g.need} sparks`;
  }
}
