# MELTCUBE

A mobile-first, browser-playable 3D puzzle. You hold a cube of glossy blobs, spin it freely,
twist its slices like a Rubik's Cube, and melt it away to crack the glowing Core inside.
The puzzle is solved by subtraction, not arrangement.

![Key art](art/keyart.png)

## Play

```bash
npm install
npm run dev
```

Open the printed URL. The dev server also listens on your local network, so a phone on the
same Wi-Fi can open the "Network" URL.

```bash
npm run build      # type-check and build to dist/
npm run preview    # serve the production build (with offline support)
```

### Controls

| Action | How |
|---|---|
| Twist a slice (a move) | Drag any blob. Release past a third of a turn, or flick, to commit. |
| Orbit (free) | Drag the empty space around the cube. |
| Preview | Hold a twist: blobs that would melt glow, blobs that would be stranded turn grey. |
| Rewind | The Undo button or the timeline slider. Unlimited. |
| Hint | Wait 8 seconds for a slice to shimmer, or press Hint for the solver's next twist. |

## Rules

- **Board.** A 3x3x3 lattice. The centre is the Core; the other 26 slots hold blobs. Every blob
  is on the surface, so there is no hidden state.
- **Down.** Whichever lattice face is nearest the bottom of the screen is "down", marked by the
  lit plate. Orbiting changes it and costs nothing.
- **Resolve.** After each twist, loop until stable: blobs fall along "down" into empty slots
  (the Core blocks them), then every face-connected group of three or more of one colour melts.
  Each extra loop is a cascade step.
- **Gravity is sampled at the twist.** Orbiting changes which face is down, but nothing falls
  until the next twist resolves. A twist that moves nothing still applies the current gravity.
- **Win.** No blobs remain. Stars compare your twists with par: three at or under par, two
  within two twists per shell, otherwise one.
- **No fail state.** A colour left with one or two blobs can never melt, so the shell is dead:
  the rewind control pulses and you step back. The preview warns before you commit.
- **Shells.** Some levels, and every Daily Cube, have two or three cubes in a row. Clearing one
  makes the Core shed a layer and the next cube forms. Rewind works within the current shell.
- **Stones.** Grey stones fall and block like blobs but never melt. They crumble when the
  colours are gone.

## Modes

- **Journey.** 80 built-in levels in eight chapters, with a new wrinkle every ten: first melts,
  triplets, double shell, stones, fours, triple shell, purists, six colours. Levels beyond 80 are
  generated on the device from the same definitions.
- **Daily Cube.** Seeded by the UTC date, so it is identical for everyone. Finishing it gives a
  spoiler-free result string to share and extends a daily streak.

Progress, streaks and settings are saved in the browser's local storage on the device.
There are no ads, timers, purchases or accounts.

## Design findings from bot playtests

`npm run bots` generates random boards and plays them with three bots. The findings shaped the
game:

1. **Colour count alone is the wrong difficulty dial.** What matters is blobs per colour. A
   colour with 3 to 5 blobs must be gathered and melted whole; a colour with 6 or more can be
   taken in pieces. Evenly split five- and six-colour cubes are therefore the hardest content
   and sit at the end of the Journey.
2. **A full four-colour cube solves in 2 or 3 twists** (proven minimal by exhaustive search).
   Single cubes are short, so longer levels are built from shells, not from bigger boards.
3. **Naive play dead-ends about 90% of the time, yet one habit prevents it:** never take a melt
   that leaves one or two of a colour. A bot with only that habit clears every profile. The
   preview therefore shows stranded blobs before you commit.

## Project layout

```
src/core/      Pure, deterministic rules. No Three.js. Fully unit-tested.
  lattice.ts     indexing, slice permutations, gravity columns, adjacency, 48 symmetries
  rules.ts       twist, settle, fuse, resolve with an event trace; previews; dead states
  solver.ts      beam search (par, hints) and exact breadth-first search (proofs)
  generator.ts   generate-and-test levels and multi-shell stages; par from the solver
  journey.ts     chapters, the Daily Cube seed, stars, the share string
  bot.ts         greedy, careful and casual bot players
  rng.ts         seeded RNG
src/game/      The Three.js game.
  view.ts        scene, picking, animation and feel, materials, post-processing
  input.ts       one-thumb pointer input: orbit or twist
  game.ts        controller: modes, moves, hints, saves
  session.ts     one play-through: shells, timeline, stars
  ui.ts          home, level select, settings, HUD, win panel
  audio.ts       WebAudio synth and haptics
  assets.ts      loads the Blender-built models and worlds
  save.ts        local storage
  stages.ts      built-in pack or on-device generation (in a worker)
src/levels/    journey.json, the built-in pack (generated; do not edit by hand)
blender/       The art pipeline: Python scripts for headless Blender
public/        Built art (models, worlds, icons), manifest, service worker
art/           Icon, key art and the turntable clip
tools/         Level generation, bot report, colour-vision check, end-to-end playtest
tests/         Unit tests for src/core
```

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the rules, solver, generator, journey and bots |
| `npm run bots` | Bot playtest report: solvability, par, cascade depth, dead-end rates, level length |
| `npm run gen:levels` | Regenerate `src/levels/journey.json` (deterministic) |
| `npx tsx tools/cvd.ts` | Colour-vision check of the palette |
| `npm run e2e` | Plays the game in a headless phone-sized browser with real pointer drags |

`npm run e2e` needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).

URL switches for testing: `?level=12` starts a Journey level, `?daily=2026-11-27` a Daily Cube,
`?quality=low` or `high` fixes the graphics level, `?renderer=webgl` forces the WebGL 2 backend,
`?reduce-motion=1` turns off shake and flashes, `?unlock=1` unlocks every level.

## Art pipeline

Blender is the art pipeline only; nothing runs in Blender at play time. Every asset is built by
a script, headless, so the art is reproducible from this repository. The scripts target
**Blender 5.2 LTS**.

```bash
bash blender/build_all.sh
```

| Script | Output |
|---|---|
| `blender/blobs.py` | `public/assets/blobs.glb`: six blob silhouettes with faces, plus the stone. Ambient occlusion is baked into vertex colours. |
| `blender/core.py` | `public/assets/core.glb`: the Core crystal and its pre-fractured shards |
| `blender/worlds.py` | `public/assets/worlds/*.jpg` and `*.hdr`: four Cycles panoramas |
| `blender/promo.py` | `art/icon-1024.png`, `art/keyart.png`, `art/turntable.mp4`, and the PWA icons |

The four worlds are staircases over a mirror sea, a melting checkerboard desert under two moons,
an upside-down cloud ocean, and monolithic arches in violet fog. Each is rendered once as an
equirectangular panorama and shipped as a JPEG skybox plus a small HDR lighting probe. Backdrops
stay dark and desaturated so the blobs own the bright, saturated band.

### Colour and accessibility

Each colour has its own silhouette and face (Kit, Drip, Block, Star, Ghost, Gourd), so colour is
never the only cue. `tools/cvd.ts` simulates protanopia, deuteranopia and tritanopia and reports
the CIEDE2000 difference between every pair. The originally specified acid lime and sun yellow
were nearly identical for red-green colour-blind players (difference 2.2), so the hues were
retuned; the closest pair under any simulated condition is now 10.5. That is better but still
below a comfortable 15, which is why the shapes matter.

A reduce-motion setting (and the system preference) disables screen shake, flashes, camera punch
and slow motion.

## Rendering and performance

- The renderer is Three.js `WebGPURenderer`, which falls back to WebGL 2 when WebGPU is missing.
- Graphics quality "Auto" starts high (bloom, vignette, light transmission through the blobs)
  and steps down if frames run slow. "Low" turns bloom and transmission off.
- Worlds are lazy-loaded: the first screen fetches the code, the models and one world.
- Sound is synthesized with WebAudio, so there are no audio files.

- Some static hosts only serve common web file types. `npm run build:wrapped` makes a build
  that reads the models and lighting probes from base64-wrapped JSON files instead
  (`<name>.glb.json`, `<name>.hdr.json`, each `{ "base64": "..." }`).

## Verification status

What has been checked, and how:

| Area | Status |
|---|---|
| Rules, solver, generator, journey, bots | 56 unit tests (`npm test`) |
| Every built-in level is solvable | Each stage ships with the solver's solution; par is proven minimal where the search is feasible. Pars marked `*` in the HUD are the solver's best, not proven. |
| Input, preview, rewind, hints, shells, stones, Daily Cube, saves, menus | 159 end-to-end checks with real pointer drags in a headless phone-sized browser (`npm run e2e`) |
| First download | 2.0 MB uncompressed for the first screen: code 0.99 MB, models 0.25 MB, one world 0.84 MB. Other worlds load on demand. |
| Restart | Immediate; the cube re-forms in under half a second |
| Art | Every asset rebuilt from the scripts in `blender/` with Blender 5.2.5 LTS |

What has **not** been verified:

- **Frame rate on a real phone.** Development ran in a container without a GPU, so every
  screenshot and test used a software renderer. There, one frame costs about 630 ms at high
  quality, 310 ms at low, and 120 ms at low with 1x resolution; those ratios show what each
  quality step saves, but say nothing about absolute speed on a phone GPU. "Auto" quality
  measures real frame times on the device and steps down by itself.
- **The WebGPU backend.** Only the WebGL 2 fallback ran in the test browser. Compare the two on
  a device with `?renderer=webgl`. Note that the materials and post-processing use Three.js
  node materials, so switching to the classic `WebGLRenderer` would mean rewriting those.
- **Sound and haptics by ear and hand.** The audio graph runs without errors and unlocks on the
  first touch; nobody has listened to it yet. Vibration is not available in iOS Safari.
- **Human difficulty.** Level length and difficulty come from bot models, not from players.
