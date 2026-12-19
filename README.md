<div align="center">

# Emberfall

**A small sword-and-sunset adventure that runs in your browser.**

A third-person, low-poly action RPG built with **three.js** and **Rapier** physics. The world, the music and the sound effects are generated in code. There are no model files, no textures and no audio files.

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-r187-000000?logo=threedotjs&logoColor=white)
![Rapier](https://img.shields.io/badge/physics-Rapier-e8743b)
![Vite](https://img.shields.io/badge/build-Vite-646cff?logo=vite&logoColor=white)
![Assets](https://img.shields.io/badge/asset%20files-0-brightgreen)

<img src="docs/screenshots/hero-battle.jpg" alt="Over the knight's shoulder mid-swing at the gate of Ravenhold Keep, as skeleton soldiers close in and the Stone Warden golem charges with glowing eyes" width="100%">

</div>

---

## Play it in under a minute

You only need **[Node.js](https://nodejs.org) 20.19+** (22 LTS recommended) and Git.

```bash
git clone https://github.com/yacineKahlerras/emberfall.git
cd emberfall
npm install
npm run dev
```

Open **http://localhost:5173**, click **Begin**, and click the game once to capture the mouse.

> A gamepad also works. Plug in an Xbox or PlayStation controller and press any button.

To build a static version you can host anywhere (GitHub Pages, Netlify, itch.io):

```bash
npm run build     # type-checks, then bundles into dist/
npm run preview   # serves dist/ locally to try the production build
```

---

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/lake-valley.jpg" alt="Mirrormere lake with the town, windmills and Ravenhold Keep behind it"><br><sub><b>The valley.</b> Mirrormere lake, the town, the windmills and Ravenhold Keep.</sub></td>
    <td><img src="docs/screenshots/hero-valley.jpg" alt="The town of Emberfall at golden hour, with smoking chimneys, the fountain plaza and the keep beyond"><br><sub><b>Emberfall.</b> The town at golden hour, with the keep and the mountains beyond.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/town-night.jpg" alt="Emberfall at night with lit windows and lanterns"><br><sub><b>Night falls.</b> Windows glow, villagers head home, and the watchman starts his rounds.</sub></td>
    <td><img src="docs/screenshots/combat.jpg" alt="Fighting three skeletons in a pumpkin patch"><br><sub><b>Combat.</b> A 6-hit combo, a parry window, a dodge roll, lock-on and hit-stop.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/fog-dawn.jpg" alt="Dawn mist pooling over the lake"><br><sub><b>Fog mornings.</b> Mist settles in the valleys and over the lake, then burns off.</sub></td>
    <td><img src="docs/screenshots/storm.jpg" alt="A thunderstorm with a lightning bolt over the lake"><br><sub><b>Storms.</b> Forked lightning, with thunder delayed by distance.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/rainbow.jpg" alt="A double rainbow over the valley after rain"><br><sub><b>After the rain.</b> A double rainbow opposite a low sun.</sub></td>
    <td><img src="docs/screenshots/bandit-camp-night.jpg" alt="Bandits asleep around a campfire at night"><br><sub><b>Sleeping camps.</b> Sneak in at night for a 2.5× sneak attack.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/swimming.jpg" alt="The knight swimming across the lake with ripples"><br><sub><b>Swimming.</b> Breaststroke, ripples and a wake, with the sword slung on the back.</sub></td>
    <td><img src="docs/screenshots/horse.jpg" alt="Bramble the horse, saddled, by the lake"><br><sub><b>Bramble.</b> Your horse: whistle for him, ride, gallop and fight from the saddle.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/graveyard.jpg" alt="The Hollow Rest graveyard with headstones and a mausoleum"><br><sub><b>Hollow Rest.</b> A haunted graveyard above a barrow dungeon.</sub></td>
    <td><img src="docs/screenshots/emberheart.jpg" alt="A huge dead tree with a glowing ember in its hollow at night"><br><sub><b>Landmarks.</b> The Emberheart, visible from across the valley.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/rest.jpg" alt="The knight resting by a campfire with a menu to choose the time"><br><sub><b>Rest by the fire.</b> Choose a time of day and the sky moves forward to it.</sub></td>
    <td><img src="docs/screenshots/photo-mode.jpg" alt="A photo-mode shot of the knight raising his sword in the plaza"><br><sub><b>Photo mode.</b> Free camera, filters, poses and PNG export.</sub></td>
  </tr>
</table>

---

## Features

### A world that feels alive
- **Day and night.** A full day takes about 22 minutes, with golden hour, a red sunset, blue hour and a moonlit night (stars, fireflies, glowing windows).
- **Weather.** Clear, cloudy, rain, storm, windy and fog mornings change gradually. Rainbows can follow the rain, and the ground dries slowly afterwards.
- **Shared wind.** One wind field with travelling gusts moves the grass, flowers, trees, capes, the horse's mane and the drifting leaves.
- **Region mood.** Each region sets its own light, fog and colour grade: a warm town, cool pine forests, a cold grey-green fen.
- **Wildlife and people.**
  - Songbirds scatter as you pass, fish leap from the lake, and crows burst off the gravestones.
  - Villagers chat, sit on benches, go home at dusk and gather at the tavern at night.

### Combat that feels good
- **Moves.** A 6-hit combo, a charged whirlwind, three abilities (Ember Bolt, Leap Slam, Flame Nova), a shield, a dodge roll and lock-on.
- **Parry and riposte.** Gold glints mean the attack can be parried and red means it can't. Your first hit after a parry deals 2.6× damage.
- **Hit feel.** Hit-stop, screen kick, directional flinches, elite-kill slow motion, and enemies that dissolve into embers.
- **Bosses.** Six of them, each with an intro, phases and its own music layer.

### Exploration
- **Places to explore.**
  - Six regions, a crypt dungeon and five large landmarks you can see from 150 m.
  - Small roadside scenes along the way: a broken cart, a knight's grave, a picnic with a view.
- **Movement.** Swimming, vaulting onto ledges, a horse to ride, and fast travel between shrines.
- **Things to find.** 12 Ember Shards, 30 hidden Emberlings, chests, herbs, fishing (7 species, including a legendary pike) and a bounty board.
- **Things that react to you.**
  - Crates, barrels and pots break into pieces.
  - Grass falls to your sword and grows back.
  - Boots and hooves leave footprints, and wading leaves ripples.

### Progression you can see
- **Sword.** Each of the four forged tiers changes the blade, the guard and the gems.
- **Armour.** Three tiers, plus Ember-forged Pauldrons and the Warden's Cloak, all shown on the knight.
- **Milestones.**
  - The cape grows longer as you level up, and a circlet appears at level 15.
  - The shield gains gems and gold as you restore the Ember Shards.

### Generated sound and music
- **Region themes.** Nine of them, written phrase by phrase with silences between (in the style of *Breath of the Wild*), crossfading as you travel.
- **Music that follows the action.** Combat and boss layers, and short cues for discovering places, levelling up, finishing quests, opening chests and resting.
- **Footsteps and voices.** Footsteps change with the surface (grass, stone, wood, mud, water), each NPC has their own voice, and sound is positioned in 3D.
- **Reverb.** Wet in the crypt, dry indoors.

### Options for everyone
- **Gamepad.** Full support, with rumble and the correct button glyphs.
- **Keyboard.** Every key can be rebound.
- **Comfort.** Hold or toggle sprint and block, field of view, screen-shake and flash sliders, and a colour-blind-friendly palette for attack warnings.
- **Quality.** High, Medium and Low presets, picked automatically the first time you play.

---

## Controls

| Action | Keyboard & mouse | Gamepad |
|---|---|---|
| Move / look | `WASD` / mouse | Left / right stick |
| Attack · charge whirlwind | Left click · hold | X · hold |
| Shield · parry | Right click · tap | LB |
| Dodge roll | `Q` / `Ctrl` | B |
| Jump | `Space` | A |
| Sprint | `Shift` | L3 |
| Lock on | Middle click / `T` | RB |
| Abilities | `1` `2` `3` | RT · LT · D-pad ↑ |
| Drink a potion | `4` / `H` | D-pad ↓ |
| Talk · interact · ride | `E` | Y |
| Whistle for your horse | `G` | D-pad ← |
| World map · journal | `M` · `Esc` | View · Start |
| Photo mode | `P` | from the pause menu |

---

## How it's built

All of the game is TypeScript: about **35,000 lines across 100 files**. Nothing is loaded from disk.

| Layer | Technology |
|---|---|
| Rendering | [three.js](https://threejs.org) r187: custom shaders for grass, water, sky and fog; bloom, sun shafts and colour grading in post-processing |
| Physics | [Rapier](https://rapier.rs) (WASM): character controllers, ray casts and static colliders |
| Audio | WebAudio API: sounds synthesized offline into buffers, plus a step sequencer for the music |
| Tooling | [Vite](https://vite.dev) and TypeScript in strict mode |

```mermaid
flowchart LR
    subgraph Core["core/: engine services"]
        E[engine.ts<br/>renderer · sky · post FX]
        P[physics.ts<br/>Rapier world]
        I[input.ts<br/>keys · pad · bindings]
        A[audio.ts<br/>sfx · music · ambience]
    end
    subgraph World["world/: the valley"]
        T[terrain · grass · water]
        N[nature · landmarks]
        AT[atmosphere · weather · wind]
    end
    subgraph Actors["actors/: things that move"]
        PL[player]
        EN[enemies]
        NP[npcs · horse · dog · critters]
    end
    subgraph Game["game/: rules and UI"]
        ST[story · quests]
        CB[combat · fx]
        UI[ui · hud · menus]
        SV[save]
    end
    M((main.ts<br/>frame loop)) --> Core & World & Actors & Game
    Actors --> P
    AT --> E
    CB --> Actors
    ST --> UI
```

### One frame

```mermaid
sequenceDiagram
    participant L as main.ts loop
    participant G as Gameplay
    participant Ph as Rapier
    participant W as World
    participant R as Renderer
    L->>G: player, enemies, NPCs, projectiles (dt, with hit-stop and slow-mo)
    L->>Ph: world.step()
    L->>W: atmosphere → region mood → weather; wind, grass, water
    L->>G: camera, HUD, music intensity, 3D listener
    L->>R: composer.render() (bloom · sun shafts · grade)
```

### Project layout

```
src/
├── main.ts            # boot, frame loop, debug hooks
├── core/              # engine, physics, input, gamepad, audio engine, perf
├── world/             # terrain, grass, water, nature, town, landmarks,
│   ├── crypt/         #   the barrow dungeon
│   ├── fen/           #   Gloamfen marsh and Hollow Rest graveyard
│   └── frontier/      #   bandit camps, ruins, wayside camps
├── actors/            # player, humanoid rig, enemies, NPCs, horse, dog, critters
└── game/              # combat, story, quests, UI, menus, save, fishing, rest, photo mode
```

### A few techniques worth stealing
- **Procedural everything.** Low-poly meshes are built from primitives and merged with a batcher. Materials get detail from vertex colours and small shader patches (`onBeforeCompile`), so no textures are needed.
- **Merged character meshes.** The rigid parts of each character become one skinned mesh that uses its existing joints as bones. A shared vertex-driven material lets dozens of characters draw in a few calls each.
- **Grass that moves the player's way.** 80k instanced blades are split into culled tiles that follow the player. One shader handles wind, parting around actors, and the patches you've cut.
- **Lighting rebuilt every frame.** Time of day, then region mood, then weather are blended and written to the scene once per frame, without allocations.
- **Generative music.** Themes are built from short phrases on modal scales, with silences in between. Combat drums and a boss layer fade in by threat level and resolve with a cadence.
- **A frame loop that survives errors.** One bad frame is logged and the next one carries on, so a single error never freezes the game.

---

## Debugging and hacking

Open the browser console while the game is running. A `game` object is exposed for playtesting:

```js
game.teleport(92, 80)            // jump anywhere (the lake)
game.setTime(0.93)               // 0..1 time of day (0.93 = night)
game.forceWeather('storm')       // 'clear' | 'rain' | 'storm' | 'windy' | 'fog' | 'rainbow' | null
game.spawn('skeleton', 0, 70)    // spawn an enemy
game.enemies()                   // list enemies and their states
```

Add `?win=anyname` to the URL to get a separate save slot, which is useful for testing without touching your real save.

---

## Testing

```bash
npm test             # unit tests (Vitest): seeded rng, math, poses, save file, debug hook, progression; about 1 s
npm run test:e2e     # end-to-end smoke tests (Playwright): boot, combat, save and reload, scene fingerprint,
                     # horse, swimming and the map; about 2 minutes in a headless, muted Chrome
```

- Unit tests live in `tests/unit/` and cover pure logic only (no WebGL, no physics).
- End-to-end tests live in `e2e/`. They build the game, serve it on port 5186 and drive it through the `window.game`
  debug hook. They use the Chrome already installed on your machine (no browser download) and never grab the mouse.
- The scene fingerprint (`e2e/scene-fingerprint.json`) records what the world is made of after boot. If you changed
  the world on purpose, refresh it with `UPDATE_FINGERPRINT=1 npx playwright test fingerprint`.

---

## Roadmap

The polish backlog and known issues are tracked in **[CHANGELOG.md](CHANGELOG.md)**.

---

<div align="center">
<sub>Built with three.js, Rapier and a lot of sunsets. Feedback is welcome: open an issue.</sub>
</div>
