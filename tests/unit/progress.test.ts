// Guards character progression: the XP curve, levelling up (health per level, the level cap), gold and the flask.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMY_STATS } from '../../src/actors/enemies/stats';

// Levelling up plays effects (light pillar, particles, sounds); those are stubbed so only the numbers are tested.
const player = vi.hoisted(() => ({ maxHp: 100, hp: 40, position: { clone: () => fakeVector() } }));
function fakeVector(): object {
  const vector = { y: 0, setY: () => vector, add: () => vector, clone: () => vector };
  return vector;
}
vi.mock('../../src/core/audio', () => ({ sfx: { levelUp: vi.fn() } }));
vi.mock('../../src/game/state', () => ({ game: { player } }));
vi.mock('../../src/game/fx', () => ({
  damageNumber: vi.fn(),
  feel: { slowmo: vi.fn() },
  flashLight: vi.fn(),
  fx: { burst: vi.fn() },
  shockwave: vi.fn(),
}));
vi.mock('../../src/game/levelfx', () => ({ pillarOfLight: vi.fn() }));
vi.mock('../../src/game/ui', () => ({ ui: { levelUp: vi.fn() } }));

const {
  progress,
  xpForNextLevel,
  gainXp,
  levelDamageMultiplier,
  MAX_LEVEL,
  HP_PER_LEVEL,
  addGold,
  spendGold,
  addPotion,
  usePotion,
  ENEMY_REWARDS,
} = await import('../../src/game/progress');

beforeEach(() => {
  Object.assign(progress, { level: 1, xp: 0, gold: 0, potions: 3, maxPotions: 3 });
  Object.assign(player, { maxHp: 100, hp: 40 });
});

describe('progress', () => {
  it('XP needed per level follows the same curve', () => {
    expect(Array.from({ length: MAX_LEVEL - 1 }, (_, i) => xpForNextLevel(i + 1))).toMatchInlineSnapshot(`
      [
        50,
        141,
        260,
        400,
        559,
        735,
        926,
        1131,
        1350,
        1581,
        1824,
        2078,
        2344,
        2619,
      ]
    `);
  });

  it('levelling up carries extra XP over, adds health and heals', () => {
    gainXp(xpForNextLevel(1) + 5);
    expect(progress.level).toBe(2);
    expect(progress.xp).toBe(5);
    expect(player.maxHp).toBe(100 + HP_PER_LEVEL);
    expect(player.hp).toBe(player.maxHp);
    expect(levelDamageMultiplier()).toBeCloseTo(1.05, 12);
  });

  it('a big XP gain can level several times and stops at the cap', () => {
    gainXp(1e9);
    expect(progress.level).toBe(MAX_LEVEL);
    expect(progress.xp).toBe(0);
    expect(player.maxHp).toBe(100 + HP_PER_LEVEL * (MAX_LEVEL - 1));
    gainXp(500);
    expect(progress.level).toBe(MAX_LEVEL);
    expect(progress.xp).toBe(0);
  });

  it('gold cannot be overspent', () => {
    addGold(30);
    expect(spendGold(50)).toBe(false);
    expect(progress.gold).toBe(30);
    expect(spendGold(30)).toBe(true);
    expect(progress.gold).toBe(0);
  });

  it('the flask holds at most maxPotions charges', () => {
    expect(addPotion(5)).toBe(0);
    for (let i = 0; i < 3; i++) expect(usePotion()).toBe(true);
    expect(usePotion()).toBe(false);
    expect(addPotion(5)).toBe(3);
  });

  it('every enemy kind has a reward', () => {
    expect(Object.keys(ENEMY_REWARDS).sort()).toEqual(Object.keys(ENEMY_STATS).sort());
  });
});
