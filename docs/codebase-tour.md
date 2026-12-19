# Emberfall codebase tour

## The core idea

A browser game is a loop that runs about 60 times a second:

1. **Read input**: which keys are down, where the mouse moved.
2. **Update the world**: move the player, run the enemy AI, step the physics.
3. **Draw a picture** of the world.

Everything else hangs off that loop.

## The two libraries

- **three.js draws things.** You build a *scene* out of *meshes*. Each mesh is a shape (the *geometry*) plus a look (the *material*). You add lights and a camera, and three.js turns it into an image on a `<canvas>`.
- **Rapier handles physics.** It keeps an invisible version of the world made of simple shapes (boxes, cylinders, capsules), called *colliders*. It answers questions like "is the knight standing on the ground?" and "did he walk into a wall?".

The visible mesh and the invisible collider are separate things, and the code keeps them lined up.

## The structure

```
src/
  main.ts    ← start here: the list of build steps, then starts the loop
  app/       ← the per-frame loop (tick) and the debug hook
  core/      ← the engine: renderer, physics, input, audio, math
  world/     ← places: terrain, town, castle, forests, lake, weather
  actors/    ← things that move and think: player, enemies, NPCs, dog, horse
  game/      ← rules and UI: combat, quests, camera, HUD, saving, menus
```

## Reading order (about 1 hour)

1. [src/core/engine/](../src/core/engine/index.ts): creates the three.js renderer, scene, camera and sun. Open `index.ts` (the front door) and [renderer.ts](../src/core/engine/renderer.ts); skip the rest.
2. [src/core/physics.ts](../src/core/physics.ts): creates the Rapier world with gravity (line 7). `staticBox` and `staticCylinder` add invisible walls.
3. [src/main.ts](../src/main.ts) is now a short table of contents (about 100 lines):
   - **It builds the world once:** `buildTerrain()`, `buildTown()`, then `populateWorld()` ([game/populate/](../src/game/populate/index.ts)) places enemies, chests and shrines.
   - **The loop lives in [src/app/loop.ts](../src/app/loop.ts).** `tick()` at [loop.ts:59](../src/app/loop.ts#L59) updates the player and every enemy, then draws the frame at [loop.ts:83](../src/app/loop.ts#L83).
4. [src/actors/player/player.ts:265](../src/actors/player/player.ts#L265): `update(dt)` is one frame of the knight's life. It reads input, moves, attacks and takes damage.

`dt` ("delta time") is the number of seconds since the last frame, about 0.016. Movement is multiplied by `dt` so the game runs at the same speed on fast and slow computers.

## Three examples

**1. The fountain: a picture plus a wall.**
`buildTown()` builds the fountain's meshes so you can see it. Then [town/fountain.ts:18](../src/world/town/fountain.ts#L18) adds an invisible cylinder so you can't walk through it:

```ts
staticCylinder(cx, 2.9, cz, 2.4, 3.3); // x, y, z, half-height, radius
```

**2. A barrel you can smash.**
`spawnBreakable(x, z, 'barrel')` in [combat.ts:162](../src/game/combat.ts#L162) does three things:

- builds a barrel mesh
- adds a collider
- registers it as hittable

When your sword hits it, it's swapped for flying pieces (`fx.debris`), plus a sound and maybe some loot.

**3. One enemy, one frame.**
Each enemy's `update(dt)` ([enemies/enemy.ts:187](../src/actors/enemies/enemy.ts#L187), which calls [enemies/ai/update.ts](../src/actors/enemies/ai/update.ts)) is a *state machine*. Its state is one of `idle`, `chase`, `windup`, `strike`, `recover`, `hurt` and so on. Each frame it asks "what state am I in, what do I do now, and should I switch?". For example:

- If you're close, it switches from `chase` to `windup`.
- After the windup it switches to `strike`, and that's when it can hit you.

This is the most common pattern in game AI.

## Things that surprise newcomers

- **There are no image or 3D-model files at all.** Every tree, house and character is made from code by combining simple shapes. Even the music and sound effects are generated in code (`core/audio*.ts`).
- **Building is slow, so the code merges meshes.** Drawing 10,000 separate trees would be slow, so `batch.ts` and `merge.ts` combine many meshes into one draw call. That's why the world gets "built" during the loading screen.
- **The debug console.** Open the game, press F12, and type `game.teleport(0, -100)` or `game.setTime(20)`. The debug hook at the bottom of `main.ts` lists all the commands.

## Notes and feedback (to revisit)

- **File structure is bloated.** Many files are 800–1,700 lines (9 files over 800). The largest are `enemies.ts` (1,662), `humanoid.ts` (1,219), `horse.ts` (1,211), `crypt.ts` (1,135), `landmarks.ts` (1,082) and `player.ts` (1,003). That isn't human-readable. Big files should be split into smaller, focused components that different people can understand and change on their own. For example, `enemies.ts` could be split into stats, attacks, AI states and visuals. *This is about structure, not code quality. Not acted on yet; may revise once I understand the codebase better.*

- **Cap the frame rate at 30 FPS for performance.**
  *Comment:* 30 FPS feels sluggish in an action game. Input lag doubles and the 0.25 s parry window becomes only about 7 frames. The real issue is that the game currently runs at the monitor's refresh rate (144 FPS on a 144 Hz screen), wasting GPU. **Suggested:** cap at 60 by default, and offer 30 as an optional "battery saver" setting.

- **Only build and render the area the player can see.**
  *Comment:* Rendering is already handled: three.js skips anything outside the camera's view, and `core/cull.ts` hides far objects. Building is the real problem: all 5–7 s of loading goes into building the whole map up front. **Suggested:** build the area around the player first and the rest in the background (*streaming*). That could cut loading to about 2–3 s, the biggest speed win available. It's a big change, because far enemies, colliders and quests would be created later.

- **Render far-away objects in low quality (LOD, level of detail).**
  *Comment:* The right idea, and three.js has `THREE.LOD` built in. But the game is already low-poly (a house is a few hundred triangles) and similar objects are already merged together, so triangles aren't the bottleneck. Shadows, post-processing and draw calls cost more. Distant forests would benefit most: replace far trees with flat pictures (*impostors*) or simpler shapes. **Suggested:** profile first, then apply LOD where the numbers show it matters.

- **Optimize for slower PCs.**
  *Context:* the download is small (2.2 MB compressed, 5.9 MB uncompressed). Slow PCs struggle with **CPU** (the 5–7 s world build at startup) and **GPU** (drawing every frame). The game already has High/Medium/Low presets (pause menu: render scale, shadows, grass, bloom, sun rays) and a first-launch probe that picks one.
  *Ideas, by impact:*
  1. **A "Very Low" preset** (easy, big win): 50% render scale, smaller or blob shadows, no post-processing, less grass, hide distant things sooner.
  2. **Cap the frame rate** (easy): 60 by default, 30 as an option.
  3. **Dynamic resolution** (medium): drop the render resolution when frames get slow, raise it again when calm.
  4. **Stream the world** (hard, biggest loading win): build the area near the player first, the rest in the background.
  5. **Simpler distant forests** (medium): flat-picture impostors or simpler shapes for far trees.
  6. **Measure first:** profile on a slow machine (or with DevTools CPU throttling), then fix the biggest cost first.
  *Suggested order:* 6 → 1 → 2 → 3, with 4 and 5 later.

- **Detect a slow device automatically and choose the preset (especially to speed up loading).**
  *Three signals:*
  1. **Device hints before loading** (instant, a guess): CPU cores (`navigator.hardwareConcurrency`), RAM (`navigator.deviceMemory`, Chrome only), the GPU name via WebGL ("Intel UHD 620" means weak, "RTX 3060" means strong), and mobile or not. The open-source **detect-gpu** library maps the GPU name to a 0–3 tier from real benchmarks.
  2. **Load timing** (free): the loading screen already records each build stage's time (`window.__bootTimings`). If the build runs far slower than ~5–7 s, the CPU is slow, so choose Low before the first frame.
  3. **Frame timing while playing** (most accurate): the existing first-launch probe. It only runs after loading, so it can't speed up loading.
  *Suggested design:* guess from the hints before loading (weak devices build a lighter world) → lower the guess if the build is slow → confirm with real frame times and keep tuning with dynamic resolution → save the result in `localStorage` for the next visit.
  *Caveat:* the hints aren't perfect. Some browsers hide the GPU name, and laptops on battery run slower. Real frame timing should have the final say.

- **Naming: a name must say what it is and what it's for.** (In progress.)
  camelCase for variables and functions, PascalCase for classes and types, UPPER_SNAKE for constants, `is/has/can` for
  booleans, verbs for functions (`spawnEnemy`). Cryptic names get renamed: `k` → `chargeProgress`, `st` →
  `timeInState`, `M` → `horseMaterials`. Allowed exceptions: `x, y, z`, `i, j`, `dt`. Renames are done with the
  TypeScript compiler (`ts-morph`), not find-and-replace.

- **Formatting.** (Done.) Prettier is installed in the project (`.prettierrc.json`, 120 columns). Your VS Code extension
  picks up the same config automatically.
  `npm run format` reformats everything, `npm run format:check` reports unformatted files, and `npm run typecheck` runs
  the type check.

- **Restructure.** (Done.) Big files are now folders with an `index.ts` front door (102 files became 896; files over
  300 lines went from 57 to 14, mostly data tables). Cryptic names were renamed (`vel` → `velocity`, `cam` →
  `cameraState`, pose channels like `sx` → `rightShoulderX`). Links in this tour point at the new locations. See the
  top of CHANGELOG.md for the full summary and the small bugs noticed along the way.

## First exercise

In `main.ts`, find the barrels near the town (`spawnBreakable(CITY.x + x, ...)`) and add one more. Run `npm run dev`, walk to it and smash it. Small edits like that are the fastest way to learn.
