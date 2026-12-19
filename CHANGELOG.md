# Emberfall changelog

## Guardrails for agents (December 2026)

The owner's rules now live in the repo and are enforced by tools, not memory.

- `CLAUDE.md` holds the rules every Claude Code session and agent loads: layers, naming, size, when to merge duplicates,
  behaviour safety, verification, git. Machine-specific hygiene lives in the gitignored `CLAUDE.local.md`.
- Hooks (`.claude/settings.json`): Prettier after every edit; the fast checks run when an agent says it is done and send
  it back if they fail; blocked commands: deleting a worktree recursively, installing packages inside a worktree,
  commits with AI attribution, force-pushing `main`. A git `commit-msg` hook (`.githooks/`) also rejects AI attribution.
- Saved agents (`.claude/agents/`): `code-reviewer`, `qa-tester`, `refactor-worker`; skill `land-agent-branch`.
- Rule: every correction from the owner becomes a check whose message says how to fix the root cause.

## Slimmer code (December 2026)

About 1,100 fewer lines, with the game unchanged (scene fingerprints, sound hashes and play-tests before and after).

- Deleted the old car prototype (`car.html`, `src/car`, 678 lines).
- Merged real duplicates only: geometry helpers (`colorize`, `shadeByHeight`, `localToWorld`, `addPart`), shared
  materials, `closest`, `easeInOut`, `placeBodyAt`, sound loops and voices, `replayAnimation`, the gear glint.
- Removed per-frame waste: HUD, compass and quest line write to the page only when something changed; particles upload
  only their live part to the GPU; critters cache ground height; scratch objects replace per-frame allocations.
- Removed unused code: 16 dead functions, 22 write-only fields, unused parameters and exports. Unconnected features
  the owner may want (`setShrineHandler`, `addSurface`, key-rebind and device-change listeners) were kept and tagged.

## One check command (December 2026)

`npm run check` now enforces the CLAUDE.md rules by machine, locally and in CI (`.github/workflows/check.yml`). It runs, in order and stopping at the first failure: format, types, lint and layers, unused code, duplicates, unit tests, build. Every failure ends with an instruction saying how to fix it.

- **Lint (oxlint).** typescript-eslint does not support TypeScript 7, so the linter is oxlint, plus two house rules in `scripts/lint-rules/`: the naming conventions (camelCase, PascalCase, UPPER_SNAKE) and "a lint-disable comment needs a reason". It also bans `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error` without a reason, and explicit `any`. Files over 300 lines and functions over 80 lines warn.
- **Ratchets.** Old problems are listed in baselines that may only shrink: 1,576 names shorter than 3 letters, 1 code file over 500 lines and 9 functions over 150 lines (`scripts/lint-baseline.json`), 241 layer violations and 469 import-cycle edges (`.dependency-cruiser-known-violations.json`), and 30 copy-paste clones (`.jscpd-baseline.json`). Anything new fails.
- **Layers and cycles (dependency-cruiser).** `core/` imports nothing above it, `world/` and `actors/` import only `core/`, `game/` does not import `app/`, nothing imports `main.ts`, and no new import cycles.
- **Unused code (knip)** and **duplicates (jscpd)** run on every check. The unconnected features kept on purpose carry a `@public` tag.

## Tests (December 2026)

A small test suite that catches the regressions refactors can cause.

- **Unit tests (Vitest, `npm test`).** 90 tests in `tests/unit/`, under a second. They pin the world seed's random
  sequence and noise samples, the math helpers, every attack and fidget keyframe (real pose channel names, finite
  values), the swim keys and the photo-mode victory pose, the save file's key and field names (and that older saves
  still load), the `window.game` keys, the XP curve and flask rules, the enemy stat table and the map fog's save string.
- **End-to-end tests (Playwright, `npm run test:e2e`).** 6 tests in `e2e/`, about 1.5 to 2 minutes in a headless, muted
  Chrome: boot without console errors, the debug hook, killing a slime, save and reload, a scene fingerprint, and
  riding, swimming and the map.
- **Found, not fixed:**
  - The README's lake teleport `game.teleport(92, 80)` does not put the knight in swimming water; the lake's centre is `LAKE` (92, 45) in `world/layout.ts`.
  - Enemy health goes below 0 on the killing blow (it isn't clamped), which shows in `game.enemies()`.

## Code restructure (December 2026)

This pass makes the codebase easier for a newcomer to read and change. The game plays, looks and sounds the same. Each part was checked against the code before the change: world fingerprints, the order of seeded random calls, sound graphs, body and gear geometry hashes, side-by-side screenshots and scripted play-tests.

- **Small files with one job.** 102 files became 896. Files over 300 lines went from 57 to 14, and most of those 14 are data tables, such as the 1,042-line `actors/humanoid/swings.ts` of attack poses. Every big feature is now a folder with an `index.ts` front door that exports the same names as the old file, so imports didn't change. Examples: `actors/enemies/`, `core/audio/`, `world/crypt/`, `game/story/`.
- **`main.ts` is a table of contents.** It went from 677 to 108 lines and just lists the boot steps. The per-frame loop is in `src/app/`, and placing enemies, chests and shrines is in `src/game/populate/`.
- **Descriptive names.** Cryptic names were renamed with the TypeScript language service, so every reference moved with them. Examples:
  - `vel` → `velocity`, `cam` → `cameraState`, `hdr` → `hdrColor`, `distCity` → `distanceToCity`
  - pose channels: `sx`/`el`/`lel` → `rightShoulderX`/`rightElbow`/`leftElbow`
  - flags: `ride.on` → `isRiding`

  Save-file keys and the `window.game` debug hook are unchanged, so old saves still load.

- **Long functions are named steps.** Updates of 200–400 lines, such as the enemy AI, player update, horse animation and story update, now call short named functions in the original order.
- **Prettier.** Formatting uses Prettier with 120-character lines. `npm run format` formats the code, `npm run format:check` checks it, and `npm run typecheck` runs the type check.
- **Size.** The total grew from 53.6k to 67.6k lines. The growth comes from file headers, imports, longer names, and Prettier wrapping long data rows.
- **Found, not fixed (to look at later):**
  - Reeling with F doesn't turn the reel crank.
  - Praying at a shrine notifies nothing, because its handler is never connected.
  - Elites removed by a failed trial may count as "slain" for the bounty.
  - Hoofbeats compute a loudness value they never use.

## Polish pass (December 2026)

The goal was a living, Zelda-like world: small details players notice, not just more content. Work was guided by a 20-point quality rubric and a backlog of 65 items drawn from research into BotW/TotK, Ghost of Tsushima, Hollow Knight and game-feel talks.

### World and atmosphere

- **Day and night.** A full day takes about 22 minutes, with golden hour, a red sunset, blue hour and a moonlit night with stars. The moon casts shadows. Windows and lamps glow brighter at night, and fireflies come out over the woods, lake and fen. The time of day is saved.
- **Region mood.** Hollow Rest and Gloamfen have cold grey-green fog. The western pines are cooler, and the keep is slightly darker.
- **Horizon.** Two layers of distant mountain ranges with snowy peaks: the Pale Spire and Whitecrown.
- **Living world.**
  - Grass, flowers and trees sway in a shared wind with travelling gusts, and grass parts around you.
  - Cloud shadows drift over the land, and leaves, pollen and seeds blow about.
  - Dragonflies, songbirds that scatter as you pass, and fish that leap in the lake.
- **Lake.** It has a sandy beach and a shallow, wadeable edge all the way round. The surface has shore foam, sun glints and rain rings.
- **Rain.** It takes its colour from the time of day instead of a flat grey. Dusk is a deep blue twilight rather than black.
- **Weather with moods.** Clear, cloudy, rain, storm, clearing and windy spells change gently over 30–90 s, and the weather is saved.
  - Some dawns bring mist pooling in the valleys, over the lake and in the fen.
  - Windy days bend the grass and fling leaves and petals.
  - Storms bring forked lightning.
  - A double rainbow can follow the rain.
- **Rest by the fire.** At four safe campfires the knight sits down, lays his sword in the grass and rests until morning, noon, evening or night while the sky runs forward. He wakes healed, with the flask refilled and the game saved.
- **Landmarks you can see from 150 m.** Each one has a reward.
  - The Emberheart, a giant dead tree with a living ember.
  - Kingsfall, a giant's sword over an old battlefield.
  - The Broken Aqueduct: climb the fallen span to reach it.
  - Sellsword's Tower.
  - The Lone Oak, with a picnic.
- **Roadside scenes.** A broken cart, a collapsed camp, a candlelit shrine, a half-sawn fallen tree, a scarecrow plot and a knight's grave.
- **Hollow Rest graveyard.**
  - Upright, varied headstones with lichen, plus tombs.
  - Candles that glow at night and wilted bouquets.
  - Fallen fence panels and gnarled trees.
  - Crows that burst away as you approach.

### A world that reacts to you

- **Breakable props.** About 78 crates, barrels and clay pots break into tumbling pieces and sometimes drop coins, healing or potions.
- **Grass.** Your sword mows it, it grows back, and a coin or orb sometimes pops out.
- **Water.** Wading leaves splashes, rings and a bow wave.
- **Footprints.** Boots and hooves leave prints in mud, sand, snow and on roads.
- **Swimming.** Deep water is now a surface swim (breaststroke, with your sword slung on your back). Bramble refuses deep water, and enemies won't follow you in.
- **Ledge vaulting.** Running or jumping into a 0.5–1.7 m ledge (a crate, rock or low wall) vaults you up onto it.

### People

- **Villagers keep time.**
  - At dusk they walk home with lanterns.
  - In the evening some drink at the Ember & Anvil and others warm their hands at the plaza brazier.
  - At night Watchman Aldric walks the streets calling "All's well!".
  - Quest givers and merchants are always where you expect them.
- **Bandit camps live.**
  - Before they see you, bandits sit by the fire, sharpen blades, pace in pairs and chat in speech bubbles.
  - At night most of them sleep. Noise wakes them, and your first hit on a sleeper is a 2.5× **sneak attack**.
- **Animation.**
  - Running has lean, skids and a landing crouch.
  - The knight turns his head, fidgets when idle, limps at low health and flinches in the direction he's hit. His cape and plume swing on springs.
  - Villagers chat, sit, wave and move their lips. The dog and Bramble have their own behaviours.
- **Bramble the horse.** He now has a coat with markings, a wind-blown mane and tail, and full tack.

### Combat feel

- **Parry warnings.** Gold glints mean an attack can be parried; red means it can't. Danger zones sweep across the ground before area attacks.
- **Riposte.** Your first hit on a parried enemy does 2.6× damage.
- **Hits.** Enemies recoil, and dying foes topple and dissolve into embers. Elite kills play in slow motion.
- **Loot.** Dropped loot bounces and pulls toward you, and the gold counter rolls up.
- **Alerts.** Enemies show alert and search markers, and bosses can't be hit during their roar intro.

### Progression you can see

- **Sword.** Four forged tiers from the whetstone: longer blades, swept guards, gems, and an ember edge.
- **Armour.** Each tier adds real pieces. Two new shop items:
  - Ember-forged Pauldrons: you take 10% less damage.
  - Warden's Cloak: health comes back faster out of combat.
- **Milestones.**
  - The cape grows longer at levels 5 and 10, and a circlet appears at 15.
  - The shield gains gems and gold as you restore Ember Shards.
  - Emberling lanterns hang from your belt.
- **Gear moment.** New gear arrives with a glint sweep and a short message.
- **Emberlings.** 30 hidden ember spirits under mossy stones and cairns, with milestone rewards.
- **Chests and dialogue.** Chests rattle, pop open and send up a column of light. Dialogue pauses naturally at punctuation.

### Music and sound

- **Music.** Nine region themes, built from phrases with quiet gaps in between (BotW-style). Combat and boss layers resolve into a victory phrase.
- **Short musical cues** for discoveries, level-ups, quests, chests, deaths, secrets and shrines.
- **Footsteps and voices.** Footsteps change with the ground. Each character has their own voice in dialogue, and sounds are positioned in 3D.
- **Ambience and reverb.** Layered ambience for each region. Reverb is wetter in the crypt and drier indoors.
- **Sound effects.** Crates and barrels splinter, pots shatter, grass rustles when cut, wading splashes, doors creak, and abilities chime when they're ready.

### Interface

- **Map and HUD.**
  - A parchment world map with fog of war, zoom and pan, with landmarks marked.
  - The HUD fades out while you explore calmly.
  - Prompts float over what you're looking at, with an icon for each action, and abilities show cooldown countdowns.
- **Screen text.** Banners, callouts, prompts and messages each have their own place on screen, so they never pile up.
- **Compass.** The quest and your accepted hunt contract are always pinned, and labels move aside instead of overlapping.
- **Journal** in the pause menu.
- **Talk/interact.** E picks what you're facing, and quest characters win over passers-by.

### Controls and options

- **Gamepad.**
  - Analog movement and a right-stick camera.
  - Click the right stick to re-centre the camera; flick it to switch lock-on target.
  - The d-pad works in every menu, and prompts show the pad buttons.
  - Rumble on hits, parries, boss roars, a full charge and hard landings.
- **Remappable keys** in the pause menu, saved between sessions.
- **Comfort settings.** Field of view, screen shake and flash strength, master and music volume, and the HUD-fade toggle.
- **Photo mode** (pause menu, or P).
  - A free orbit/fly camera with zoom, tilt and depth of field.
  - Six filters, a vignette and a time-of-day slider.
  - Poses (ready, wave, sit, victory) and an option to hide the knight.
  - Saves a clean PNG with a shutter flash.
- **Accessibility.**
  - Hold or toggle for sprint and block.
  - Optional camera auto-centre.
  - Larger speech bubbles.
  - A blue/orange parry-warning palette with shape cues, for colour-blind players.
- **Quality presets.** High, Medium and Low, plus a grass-density setting. A preset is auto-picked on first run.

### Performance

- **Triangles** are down 35–80% at every spot measured. Draw calls are down 74% in the crypt, which no longer draws the world above.
- **What changed.** Grass is drawn in tiles that are skipped when off screen. Distant flowers use simpler versions. Tiny props no longer cast shadows. Shaders are prepared during the title screen.

### More sound

- **Movement.** Swim strokes, a plunge splash and ledge grabs.
- **Creatures.** Crows that caw and burst up from their perches, and a whinny when Bramble refuses deep water.
- **Campfires and rest.** Campfires crackle as you approach, and waking from a rest plays a lullaby.
- **Weather.** Thunder is synced to each lightning strike by distance, and the wind rises on windy days and in storms.

### Loading screen

- **No more frozen "Loading…".** A themed loading screen appears instantly: a dusk sky over dark hills, rising embers, and a slowly turning rune circle around the ember-sword.
- **Real progress.** The bar counts the real bytes of the game files as they arrive ("2.2 / 5.6 MB"). The build records each file's true size, because GitHub Pages compresses files and the browser can't tell how big they really are. The game then starts from the browser cache, so nothing downloads twice.
- **You can watch the world being built.** After the download, the bar steps through named stages: _Raising Emberfall_, _Planting the forests_, _Rousing the dead_ and so on. Each stage's share of the bar comes from measured timings.
- **The bar never stalls.** Building the world blocks the browser for seconds at a time, so the bar, embers and rune circle use compositor-only animations that keep moving anyway. The longest pause is now under 0.3 s, down from 3 s stuck at 98%.
- **No hitch on the first frame.** Every shader is compiled behind the loading screen, so the first frame is smooth.
- **Tips and lore** rotate under the bar.
- **Errors are shown.** If something fails, the screen says so and offers a Reload button instead of spinning forever.

### Fixes from a full QA playthrough

- **Game no longer freezes on an error.** One bad frame used to stop the game for good.
- **No invulnerable stalling.** The fight now holds still while you talk or read; before, you couldn't be hurt mid-conversation but enemies kept acting.
- **Compass direction.** It was mirrored east/west; that's fixed.
- **Victory screen.** It now sits above the HUD, and you can't be hit behind it.
- **Camera.** It no longer clips into the fountain during the first conversation.
- **Continue.** The zone banner now matches where you load in.
- **Smaller fixes.**
  - Distances are correct inside the crypt.
  - Your dropped purse is saved.
  - Villager names no longer repeat.
  - The shop's key hint is correct.

### Known issues and next steps

These are from the second QA playthrough; the full report is in the session scratchpad (qa2-report.md).

- **Resting at Brann's camp:** Brann blocks the camera shot, a second sword appears while sitting down, and the camera faces the knight across the fire on waking.
- **Rebound keys:** the footer, dialog, shop and rest hints still show the default keys.
- **The dog** follows you along the lake bed under water.
- **Bramble** only refuses deep water once he's neck-deep.
- **Swimming:** the "Fish" prompt shows while swimming, and hits shove a swimmer 10–25 m.
- **Crypt:** leaving can drop you into a fight that's already going, and loading a save inside shows no zone banner.
- **Names and dialogue:** two characters are named Aldric, and Farmer Bram's line about the sun is out of date.
- **Console:** 114 "already non-indexed" geometry warnings appear on load. They're harmless.
- **Frame rate** needs measuring on a free GPU. Test windows ran slowly because several agents shared one graphics card. A rendering performance pass is in progress.
- **Walking inside the Stone Warden.** QA once got the player very close to its centre. It wasn't reproduced.
