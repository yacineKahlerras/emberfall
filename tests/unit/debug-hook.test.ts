// Guards the window.game debug hook's key names: test scripts and the e2e suite call them, so they must not drift.
import { describe, expect, it, vi } from 'vitest';

// Every module the hook reads from is replaced by an empty stand-in: only the hook's shape is under test here.
vi.mock('../../src/core/engine', () => ({
  camera: {},
  grade: {},
  bloom: {},
  scene: {},
  renderer: {},
  sun: {},
  composer: {},
}));
vi.mock('../../src/actors/dog', () => ({ dog: {} }));
vi.mock('../../src/actors/horse', () => ({ horseDebug: {} }));
vi.mock('../../src/actors/enemies', () => ({ spawnEnemy: vi.fn() }));
vi.mock('../../src/world/weather', () => ({ forceWeather: vi.fn(), weather: {} }));
vi.mock('../../src/world/atmosphere', () => ({ daylight: {}, setTimeOfDay: vi.fn(), GOLDEN_HOUR: 0.3 }));
vi.mock('../../src/world/reactive', () => ({ reactiveDebug: {} }));
vi.mock('../../src/game/secrets', () => ({ secrets: [] }));
vi.mock('../../src/game/shards', () => ({ shards: [] }));
vi.mock('../../src/game/breakables', () => ({ propsDebug: {} }));
vi.mock('../../src/game/state', () => ({ game: { mode: 'play' } }));
vi.mock('../../src/game/story', () => ({ quest: {} }));
vi.mock('../../src/game/camera', () => ({ snapCamera: vi.fn(), cameraState: {} }));
vi.mock('../../src/game/progress', () => ({ progress: {} }));
vi.mock('../../src/game/save', () => ({ saveGame: vi.fn() }));

describe('window.game debug hook', () => {
  it('exposes the same keys as before', async () => {
    vi.stubGlobal('window', {});
    const { installDebugHook } = await import('../../src/app/debug-hook');
    installDebugHook();
    const hook = (window as unknown as { game: Record<string, unknown> }).game;
    expect(Object.keys(hook)).toMatchInlineSnapshot(`
      [
        "view",
        "game",
        "quest",
        "cam",
        "engine",
        "dog",
        "horse",
        "props",
        "reactive",
        "day",
        "setTime",
        "golden",
        "secrets",
        "weather",
        "forceWeather",
        "progress",
        "save",
        "mode",
        "player",
        "shards",
        "enemies",
        "teleport",
        "setQuest",
        "spawn",
        "rand",
      ]
    `);
    vi.unstubAllGlobals();
  });
});
