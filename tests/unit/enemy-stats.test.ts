// Guards the enemy stat table: sane, finite numbers for every kind, and bosses that are named and never flinch.
import { describe, expect, it } from 'vitest';
import { ENEMY_STATS } from '../../src/actors/enemies/stats';

describe('ENEMY_STATS', () => {
  for (const [kind, stats] of Object.entries(ENEMY_STATS)) {
    it(`${kind} has sane numbers`, () => {
      for (const [field, value] of Object.entries(stats)) {
        if (typeof value === 'number') expect(Number.isFinite(value), field).toBe(true);
      }
      expect(stats.hp).toBeGreaterThan(0);
      expect(stats.speed).toBeGreaterThan(0);
      expect(stats.radius).toBeGreaterThan(0);
      expect(stats.height).toBeGreaterThan(0);
      expect(stats.leashRange).toBeGreaterThanOrEqual(stats.aggroRange);
      expect(stats.poise).toBeGreaterThanOrEqual(0);
      expect(stats.poise).toBeLessThanOrEqual(1);
      if (stats.preferredDistance) expect(stats.preferredDistance[0]).toBeLessThan(stats.preferredDistance[1]);
      if (stats.boss) {
        expect(stats.boss[0].length).toBeGreaterThan(0);
        expect(stats.poise).toBe(1);
      }
    });
  }

  it('health of every kind stays the same (balance changes should be deliberate)', () => {
    expect(Object.fromEntries(Object.entries(ENEMY_STATS).map(([kind, stats]) => [kind, stats.hp]))).toMatchSnapshot();
  });
});
