// Guards the save file: its storage key, its field names (old saves must keep loading), the round trip, and that
// an older save without the newer optional parts still loads with defaults.
import { beforeEach, describe, expect, it, vi } from 'vitest';

// save.ts reads the URL and localStorage when it loads, so give Node small stand-ins first
const storage = vi.hoisted(() => {
  const items = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
  Object.assign(globalThis, {
    location: { search: '?win=unit' },
    localStorage,
    addEventListener: () => {},
  });
  return items;
});

// Every neighbour of save.ts is swapped for a plain object or spy, so no three.js scene, audio or DOM is built.
const mocks = vi.hoisted(() => {
  const player = {
    alive: true,
    position: { x: 12.5, y: 3, z: -40.25 },
    yaw: 1.2,
    hp: 80,
    maxHp: 120,
    damageMult: 1.3,
    cooldownMultiplier: 0.9,
    swordName: 'Emberblade',
    armorTier: vi.fn(),
    upgradeSword: vi.fn(),
    teleport: vi.fn(),
    syncGear: vi.fn(),
  };
  return {
    game: {
      player,
      mode: 'play',
      enemies: [] as { isBoss: boolean; alive: boolean; kind: string; vanish: () => void }[],
    },
    progress: { level: 4, xp: 33, gold: 250, potions: 2, maxPotions: 4, onChange: vi.fn() },
    shrines: [
      { name: 'Town Shrine', found: true, pos: { x: 0, z: 0 } },
      { name: 'Lake Shrine', found: false, pos: { x: 90, z: 80 } },
    ],
    horseSave: vi.fn(() => ({ x: 5, z: 6, yaw: 0.5 })),
    horseLoad: vi.fn(),
    fishingSave: vi.fn(() => ({ caught: { perch: 2 }, catch: { count: 1, value: 9 }, best: { perch: 31 } })),
    fishingLoad: vi.fn(),
    atmosphereSave: vi.fn(() => 0.42),
    atmosphereLoad: vi.fn(),
    weatherSave: vi.fn(() => ({ s: 'rain', t: 12, d: 200, c: 0.8, r: 0.6, st: 0, w: 0.1, f: 0 })),
    weatherLoad: vi.fn(),
    fogSave: vi.fn(() => 'AAEC'),
    fogLoad: vi.fn(),
    purseSave: vi.fn(() => ({ x: 1, y: 2, z: 3, gold: 40 })),
    purseLoad: vi.fn(),
    restore: { sideQuests: vi.fn(), shards: vi.fn(), secrets: vi.fn() },
    ui: { showHonedTier: vi.fn(), swordName: vi.fn(), questFlash: vi.fn(), toast: vi.fn() },
  };
});

vi.mock('../../src/core/audio', () => ({ sfx: { chime: vi.fn() } }));
vi.mock('../../src/game/ui', () => ({ ui: mocks.ui }));
vi.mock('../../src/game/state', () => ({ game: mocks.game }));
vi.mock('../../src/game/progress', () => ({ progress: mocks.progress }));
// a plain quest log (the real one imports save.ts back, a cycle the mock loader can't wait on)
vi.mock('../../src/game/story', () => ({
  quest: { stage: 0, slimes: 0, skeletons: 0, warden: false, wolves: -1, shards: 0 },
  restoreSideQuests: mocks.restore.sideQuests,
}));
vi.mock('../../src/game/shards', () => ({ restoreShards: mocks.restore.shards }));
vi.mock('../../src/game/secrets', () => ({ restoreSecrets: mocks.restore.secrets }));
vi.mock('../../src/game/interact', () => ({ shrines: mocks.shrines }));
vi.mock('../../src/game/menus', async () => ({ bought: (await import('../../src/game/gearState')).bought }));
vi.mock('../../src/actors/horse', () => ({ horseSave: mocks.horseSave, horseLoad: mocks.horseLoad }));
vi.mock('../../src/game/fishing', () => ({ fishingSave: mocks.fishingSave, fishingLoad: mocks.fishingLoad }));
vi.mock('../../src/world/atmosphere', () => ({
  atmosphereSave: mocks.atmosphereSave,
  atmosphereLoad: mocks.atmosphereLoad,
}));
vi.mock('../../src/world/weather', () => ({ weatherSave: mocks.weatherSave, weatherLoad: mocks.weatherLoad }));
vi.mock('../../src/game/fog', () => ({ fogSave: mocks.fogSave, fogLoad: mocks.fogLoad }));
vi.mock('../../src/game/purse', () => ({ purseSave: mocks.purseSave, purseLoad: mocks.purseLoad }));

const { saveGame, loadGame, hasSave, clearSave } = await import('../../src/game/save');
const { quest } = await import('../../src/game/story');
const { bought } = await import('../../src/game/gearState');

const SAVE_KEY = 'emberfall-save-v1:unit';
const readSave = () => JSON.parse(storage.get(SAVE_KEY)!);

beforeEach(() => {
  storage.clear();
  vi.clearAllMocks();
  mocks.game.mode = 'play';
  mocks.game.player.alive = true;
});

describe('save file', () => {
  it('uses the stable storage key, with the ?win= test slot appended', () => {
    saveGame(true);
    expect([...storage.keys()]).toEqual([SAVE_KEY]);
    expect(hasSave()).toBe(true);
    clearSave();
    expect(hasSave()).toBe(false);
  });

  it('keeps its field names stable (old saves and tools depend on them)', () => {
    saveGame(true);
    const data = readSave();
    expect(Object.keys(data).sort()).toMatchInlineSnapshot(`
      [
        "bosses",
        "bought",
        "fishing",
        "fog",
        "horse",
        "player",
        "progress",
        "purse",
        "quest",
        "shrines",
        "tod",
        "v",
        "wx",
      ]
    `);
    expect(data.v).toBe(1);
    expect(Object.keys(data.progress).sort()).toEqual(['gold', 'level', 'maxPotions', 'potions', 'xp']);
    expect(Object.keys(data.player).sort()).toEqual(['cdMult', 'damageMult', 'ember', 'maxHp', 'x', 'yaw', 'z']);
    expect(Object.keys(data.quest).sort()).toEqual(Object.keys(quest).sort());
    expect(Object.keys(data.bought).sort()).toEqual(['armor', 'charm', 'cloak', 'edge', 'pauldrons']);
    expect(data.shrines).toEqual(['Town Shrine']);
  });

  it('does not save on the start screen or when the knight is dead', () => {
    mocks.game.mode = 'start';
    saveGame(true);
    mocks.game.mode = 'play';
    mocks.game.player.alive = false;
    saveGame(true);
    expect(hasSave()).toBe(false);
  });

  it('round trip: what is saved is what is loaded', () => {
    quest.stage = 7;
    quest.slimes = 6;
    bought.armor = 2;
    saveGame(true);
    // scramble the live state, then load it back
    quest.stage = 0;
    bought.armor = 0;
    Object.assign(mocks.progress, { level: 1, xp: 0, gold: 0 });
    mocks.shrines[0].found = false;

    expect(loadGame()).toBe(true);
    expect(quest.stage).toBe(7);
    expect(quest.slimes).toBe(6);
    expect(bought.armor).toBe(2);
    expect(mocks.progress).toMatchObject({ level: 4, xp: 33, gold: 250, potions: 2, maxPotions: 4 });
    expect(mocks.game.player.teleport).toHaveBeenCalledWith(12.5, -40.25, 1.2);
    expect(mocks.game.player.armorTier).toHaveBeenCalledWith(2);
    expect(mocks.game.player.upgradeSword).toHaveBeenCalled();
    expect(mocks.game.player.hp).toBe(120);
    expect(mocks.shrines[0].found).toBe(true);
    expect(mocks.horseLoad).toHaveBeenCalledWith({ x: 5, z: 6, yaw: 0.5 });
    expect(mocks.fishingLoad).toHaveBeenCalledWith(mocks.fishingSave.mock.results[0].value);
    expect(mocks.atmosphereLoad).toHaveBeenCalledWith(0.42);
    expect(mocks.weatherLoad).toHaveBeenCalledWith(mocks.weatherSave.mock.results[0].value);
    expect(mocks.fogLoad.mock.calls[0][0]).toBe('AAEC');
    expect(mocks.purseLoad).toHaveBeenCalledWith({ x: 1, y: 2, z: 3, gold: 40 });
  });

  it('an older save without the optional parts still loads, keeping defaults', () => {
    const questDefaults = { ...quest, stage: 3 };
    storage.set(
      SAVE_KEY,
      JSON.stringify({
        v: 1,
        progress: { level: 2, xp: 10, gold: 5, potions: 3, maxPotions: 3 },
        player: { maxHp: 100, damageMult: 1, cdMult: 1, ember: false, x: 1, z: 2, yaw: 0 },
        quest: { stage: 3 }, // from before most quest fields existed
        bought: { edge: 1 },
        shrines: ['Town Shrine'],
        bosses: [],
      }),
    );
    expect(loadGame()).toBe(true);
    expect(quest).toEqual(questDefaults);
    expect(bought.edge).toBe(1);
    expect(mocks.game.player.upgradeSword).not.toHaveBeenCalled();
    expect(mocks.horseLoad).not.toHaveBeenCalled();
    expect(mocks.fishingLoad).toHaveBeenCalledWith(undefined);
    expect(mocks.purseLoad).toHaveBeenCalledWith(undefined);
    // no fog in the save: reveal around found shrines and where the knight stands
    expect(mocks.fogLoad).toHaveBeenCalledWith(undefined, [
      { x: 0, z: 0 },
      { x: 1, z: 2 },
    ]);
  });

  it('refuses a missing, corrupt or future-version save', () => {
    expect(loadGame()).toBe(false);
    storage.set(SAVE_KEY, '{not json');
    expect(loadGame()).toBe(false);
    storage.set(SAVE_KEY, JSON.stringify({ v: 2 }));
    expect(loadGame()).toBe(false);
  });
});
