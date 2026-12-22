# Wavekin

A one-thumb 3D ocean game for phones. You are a small sea dragon, a *kin*.

- **Swipe up** to jump, from anywhere in the water. The deeper you are, the higher you go. Swipe up again in the air to flutter.
- **Drag down** to dive. **Slide** to steer. The kin moves as your thumb moves, wherever your thumb rests.
- **Tap** to use the tool you are carrying. With empty fins, a tap in the air rolls.
- Drag down just as you land for a **perfect dive**: extra speed, and chained dives pay more and bank your tricks.

Rescued babies follow you. Your **pod is both your score multiplier and your lives**: a hit scatters half of it, and a hit with nobody left ends the run. Rings, close calls and perfect dives fill **Tide Rush**, a few seconds of golden invincibility in which you smash through everything.

**Tide Gates.** Halfway through every world, time thickens and three curtains of light rise ahead. Steer into one to take its power. There are eight, they stack, and no two runs build the same kin.

**Things to find.** Floating gifts hold one of four tools (Jet Burst, Pearl Magnet, Thunderclap, Bubble Shield). Barrels burst, sunken chests open, and a passing manta gives you a ride.

**Things to work for.** Pearls buy six upgrades of five levels each and befriend companions, each with a power of its own. Every pearl you ever collect also counts towards the Pearl Path, fourteen rewards that include free levels, later worlds to start from, two companions and three kin that are found nowhere else. The Daily Tide is swum without any of it, so that it stays fair.

**Each world has its own toy.** Whirl currents to ride in Coral Lagoon, geysers that hurl you into the clouds in Ember Ruins, giant lilies to bounce on in Glowdeep, ice to burst up through in Frostbloom. Later worlds mix them.

**The Great Serpent** coils around you at the end of every second world. Gather four of its five stars as you leap through its loops and it joins you.

After Frostbloom the worlds come round again, faster. Between runs there are goals, eleven kin to wear, and a Daily Tide in which everyone gets the same course. There are no ads and no purchases.

## Run it

```sh
npm install
npm run dev           # then open the printed address; add --host to reach it from a phone on the same network
npm run build         # dist/: installable, works offline over https
npm run build:share   # dist-share/: for hosts that serve only plain pages
npm test              # rules, course fairness, saves
npm run bots          # playtest report from three skill levels of bot
node tools/e2e.cjs http://localhost:5173   # real touches on an emulated phone (needs Playwright)
```

Keyboard: up to jump or flutter, space or down to dive, left and right to steer, Shift or X to use a tool, Esc to pause.

## How it is built

| Part | Where |
| --- | --- |
| Swimming, course, scoring: no graphics, fully seeded | `src/core` |
| Renderer: refraction, screen-space reflection, caustics, god rays, shadows, bloom | `src/render` |
| Synthesised adaptive music and effects | `src/audio.ts` |
| 53 models, generated in Blender | `blender/kit.py` and `blender/things.py` write `public/assets/kit.json`, packed by `blender/squeeze.py` |
| Ten surface materials (wood, metal, scales, ice and more), sculpted in code | `tools/materials.py` writes `public/assets/surface.webp` |
| Menu pictures, photographed with the game's own shaders | `blender/kit.py -- pictures`, then `tools/studio.cjs` writes `src/icons` |
| Tools, upgrades, companions, the Pearl Path | `src/core/meta.ts` |
| Volumetric cloud skies, ray-marched ahead of time | `tools/skies.cpp` |
| Photon-traced caustics and water normals | `tools/textures.py` |

**Fairness.** An invisible swimmer obeying the player's own physics lays the pearls and rings along its path, and hazards are only placed where that path stays clear. Every line of pearls is therefore a line you can actually swim.

**Graphics settings.** *Auto* begins on High and steps down when real frames run slow. It lowers resolution first, then effects.

**Debugging.** `?debug` exposes `window.wk`. `?seed=7&at=1260&play&bot&quality=low` starts a given course at a given distance with a bot playing.

## What has not been verified

Development happened on a machine with no graphics card. Frame rate on real phones, the sound mix by ear, and Safari on a real iPhone still need a person with a device.
