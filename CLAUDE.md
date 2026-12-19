# Emberfall

A browser RPG: a knight with a sword in a low-poly valley. three.js draws, Rapier does physics, strict TypeScript, built
with Vite. The owner is new to three.js, Rapier and browser games, so code must read well for a newcomer. The quality bar
is polished, Zelda: Breath of the Wild style low-poly, and a world that feels alive. Never "amateurish" or "robot-like".

Deeper docs: `docs/codebase-tour.md` (reading order, how a frame works), `README.md` (features, controls, debug hook),
`CHANGELOG.md` (what changed and why). Notes the owner gives "for later" go into `docs/codebase-tour.md`, not into code.

## Layers

```
core/    engine, physics, input, audio, math        (imports nothing above it)
world/   places: terrain, town, forests, weather    (imports core)
actors/  things that move: player, enemies, horse   (imports core)
game/    rules and UI: combat, quests, HUD, save    (imports core, world, actors)
app/     the per-frame loop and the debug hook      (imports anything below)
main.ts  a short list of boot steps
```

- Lower layers never import higher ones. `world/` and `actors/` don't reach into each other's internals. No new
  import cycles. When splitting a file, put shared types and constants in their own file to avoid cycles.
- A big feature is a folder with an `index.ts` front door that exports its public names (example: `src/actors/enemies/`).
  Delete the old `x.ts` once `x/index.ts` exists.
- Data apart from logic: tables of numbers (stats, poses, palettes, dialog) get their own files.
- Things that change together live together. Each new file starts with a 1-3 line comment saying what it is for.

## Size

- One file, one job: you can describe it in one sentence without "and".
- Files under ~300 lines (over ~500 is a warning; pure data tables may be longer).
- Functions under ~80 lines (over ~150 is a warning). Split a giant function into named steps called in the same order.

## Naming

- A name says what it is and what it's for: `playerStats`, `cameraOrbitAngle`, `attackWindupTime`.
- No cryptic abbreviations (`c`, `st`, `wdt`, `k`, `PAL`). Allowed short names: `x y z i j dt a b _`.
- camelCase variables and functions, PascalCase classes and types, UPPER_SNAKE true constants.
- Booleans read as questions (`isRiding`, `hasKey`). Functions start with a verb (`buildHouse`, `spawnEnemy`).
- Rename with the TypeScript compiler (`ts-morph` is installed), not text replace.

## Repetition and unused code

Merge copies only when all of these hold:

1. Same reason to change: a bug fix in one would be needed in the others.
2. Same details: random source (seeded `rng()` vs `Math.random()`), defaults, caching, sign conventions, call order,
   allocation. If one differs, keep them apart or make it an explicit parameter.
3. Three or more copies, or two large and clearly identical ones.
4. The shared version is simpler than the copies. If it needs a mode flag, it's two functions.
5. Shared helpers go in the lowest common layer.

Repeated data (poses, palettes, dialog) is fine. No abstractions "just in case".

Delete dead code (uncalled functions, write-only fields, no-op lines, unused packages). But an unused export may be an
unconnected feature (example: a handler nobody registers): report it, don't delete it. Avoid per-frame waste: unchanged
DOM writes, updating hidden things, per-frame allocations, recomputing constants.

## Behaviour safety

Refactors must not change what the game does, looks like or sounds like.

- Never change the order of seeded random calls (`rng()` in `core/math.ts`): it moves trees and enemies.
- Keep `window.game` debug-hook keys (`src/app/debug-hook.ts`) and save-file keys (`src/game/save.ts`) stable, so old
  saves load and test scripts keep working.
- Keep the loading screen's `bootStep(...)` labels in `main.ts` in the same order.
- Don't fix bugs you notice during a refactor. List them in your report.
- Prove it: a scene fingerprint (mesh types, vertex counts, positions) before and after, screenshots, a play-test.

## Verify before every commit

1. Prettier formats edited files automatically (a hook). `npm run format` formats everything.
2. The full check: `npm run check` (format, types, lint and layers, unused code, duplicates, tests, build; CI runs it too).
   Each failure says how to fix it. Baselines (`scripts/lint-baseline.json`, `.dependency-cruiser-known-violations.json`,
   `.jscpd-baseline.json`) hold old problems and may only shrink: fix new ones, never add them.
3. Visual changes: take screenshots and look at them before reporting. Gameplay changes: play-test in the browser with
   the `window.game` debug hook (see README). No new console errors.
4. Unit tests: `npx vitest run` (part of `npm test`). New pure logic gets a unit test in `tests/unit/`.
5. Before landing gameplay or refactor work: `npm run test:e2e` (about 2 minutes, real browser; not part of `check`).

## Git

- Never any AI attribution: no `Co-Authored-By: Claude`, no "Generated with Claude Code", in commits or PRs. The repo is
  public. Hooks block it (`.claude/settings.json`, `.githooks/commit-msg`); after cloning run
  `git config core.hooksPath .githooks`.
- Plain commit messages that say what changed and why. One family of changes per commit.
- Run `npx vite build` (not just tsc) before each push. Never force-push `main`.
- Keep `CHANGELOG.md` updated for every finished batch.
- No emojis in the README or docs.

## Guardrails grow from mistakes

- When the owner corrects an agent, turn the correction into a check (a lint rule, test, script or hook) whose error
  message says how to fix the root cause. Add prose to this file only when no tool can catch it.
- Never silence a check: no `@ts-ignore`, no disable comments without a reason, no `any`, no comments that explain
  away a hack. Fix the cause.
- A hook runs the fast checks when an agent says it's done and sends it back if they fail.

## Working with agents

- At most 5 parallel agents, split by file ownership so they don't collide. Then an independent review
  (`code-reviewer` agent) and a play-test (`qa-tester` agent).
- Each agent uses its own browser context (`?win=NAME` gives it its own save slot) and closes it when done.
- Land finished agent branches with the `land-agent-branch` skill. Machine-specific hygiene is in `CLAUDE.local.md`.

## Reporting to the owner

Short, plain English. A summary, not a book. When asked for a plan, state the judgment rules briefly, then act. When the
owner says "just do it", finish the whole job without stopping for check-ins. Never send the owner's email or personal
details to outside services.
