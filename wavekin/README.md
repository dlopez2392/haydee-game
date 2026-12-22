# Wavekin

A one-thumb 3D ocean game for phones. You are a small sea dragon, a *kin*.

- **Swipe up** to jump, from anywhere in the water. The deeper you are, the higher you go. Swipe up again in the air to flutter.
- **Drag down** to dive. **Slide** to steer. The kin moves as your thumb moves, wherever your thumb rests.
- **Tap** to use the tool you are carrying. With empty fins, a tap in the air rolls.
- Drag down just as you land for a **perfect dive**: extra speed, and chained dives pay more and bank your tricks.

## The Voyage

Twenty levels in five chapters. Each takes under a minute and a quarter, **has an end**, and is a place of its own: a kelp cathedral, a ship graveyard in fog, a thunderstorm, drowned halls, an erupting volcano, a crystal cave, a blizzard.

- **Three hearts.** A hit costs one. Hearts are rare and nothing else saves you.
- **A goal.** Reach the light, bring babies home, fly through hoops, take sparks from a giant, or stay ahead of what is hunting you.
- **Three stars** in every level, placed where it takes nerve to fetch them. Stars open the later chapters.
- **Surge**: near misses, perfect dives, hoops and tricks fill it, up to three. A tap in the water spends one and smashes whatever is ahead. Some stars are set in crystal that only a surge will break.
- **Slipstreams**: ribbons of fast water. Stay inside to go faster and fill your surge; a perfect ride gives a burst of pearls. Leaving one costs nothing.
- **Landmarks to swim through**: a leviathan's skull and ribs, a galleon's hold, a colossus standing astride the way, an arch of drowned roots, a fleet of masts.
- **Forks**: a ridge splits the way in most levels. One side is calm; the other is dangerous and holds more.
- **A finale** in every level, marked on the bar: rogue waves, falling columns, lava falls, grinding gates.
- **After three losses** on a level it offers a shell that takes the first hit.
- **One new danger at a time**, introduced on the level's card: nets, swinging anchors, lightning, sharks, stone ceilings, falling fire, electric arcs, tentacles, closing jaws.
- **Two giants and three hunts**: the Great Serpent, the Kraken, and three levels in which something follows you.

Losing costs nothing but the attempt. A level can be picked up from where it ended once, for pearls.

## Endless

Opens after the first four levels. Here there are no hearts: rescued babies are both your multiplier and your lives. Halfway through each world a **Tide Gate** offers one of three powers. The **Daily Tide** gives everyone the same course, without upgrades.

## Things to work for

Pearls buy six upgrades and befriend companions. Every pearl ever collected also counts towards the Pearl Path of fourteen rewards. There are goals and eleven kin to wear. There are no ads and no purchases.

## Run it

```sh
npm install
npm run dev           # then open the printed address; add --host to reach it from a phone on the same network
npm run build         # dist/: installable, works offline over https
npm run build:share   # dist-share/: for hosts that serve only plain pages
npm test              # rules, course fairness, saves
npm run voyage        # how often a novice, a casual and an expert bot finish each level
npm run bots          # the same three bots in Endless
node tools/e2e.cjs http://localhost:5173   # real touches on an emulated phone (needs Playwright)
```

Keyboard: up to jump or flutter, space or down to dive, left and right to steer, Shift or X to use a tool, Esc to pause.

## How it is built

| Part | Where |
| --- | --- |
| Swimming, course, scoring: no graphics, fully seeded | `src/core` |
| Renderer: refraction, screen-space reflection, caustics, god rays, shadows, bloom | `src/render` |
| Synthesised adaptive music and effects | `src/audio.ts` |
| 81 models, generated in Blender | `blender/kit.py`, `things.py`, `perils.py`, `grand.py` and `land.py` write `public/assets/kit.json`, packed by `blender/squeeze.py` |
| Ten surface materials (wood, metal, scales, ice and more), sculpted in code | `tools/materials.py` writes `public/assets/surface.webp` |
| Menu pictures, photographed with the game's own shaders | `blender/kit.py -- pictures`, then `tools/studio.cjs` writes `src/icons` |
| The twenty levels, and the builder that lays them out | `src/core/levels.ts`, `src/core/stage.ts` |
| Tunnels, nets, lightning, weather, the finish | `src/render/voyage.ts` |
| The bends in the sea, and slipstreams | `src/render/path.ts`, `src/render/stream.ts` |
| Rogue waves, lava falls, the surge | `src/render/grand.ts`, `blender/grand.py` |
| Pictures on the map, taken in the game | `node tools/postcards.cjs <address> src/levels` |
| Tools, upgrades, companions, the Pearl Path | `src/core/meta.ts` |
| Volumetric cloud skies, ray-marched ahead of time | `tools/skies.cpp` |
| Photon-traced caustics and water normals | `tools/textures.py` |

**Fairness.** An invisible swimmer obeying the player's own physics lays the pearls and rings along its path, and hazards are only placed where that path stays clear. Every line of pearls is therefore a line you can actually swim.

**Graphics settings.** *Auto* begins on High and steps down when real frames run slow. It lowers resolution first, then effects.

**Debugging.** `?debug` exposes `window.wk`. `?seed=7&at=1260&play&bot&quality=low` starts an Endless course at a given distance with a bot playing. `?level=16&play` starts a level.

## What has not been verified

Development happened on a machine with no graphics card. Frame rate on real phones, the sound mix by ear, and Safari on a real iPhone still need a person with a device. Bots confirm that every level can be finished; they cannot say whether it is fun.
