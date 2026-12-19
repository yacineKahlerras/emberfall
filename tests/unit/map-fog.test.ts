// Guards the world map's fog of war: its compact save string round-trips, and old saves without it reveal around
// the fallback points.
import { describe, expect, it } from 'vitest';
import { fogLoad, fogSave, isRevealed, updateFog } from '../../src/game/fog';

describe('map fog of war', () => {
  it('a fresh map reveals nothing and saves as an all-zero bitset', () => {
    fogLoad(undefined, []);
    expect(isRevealed(0, 0)).toBe(false);
    expect(
      atob(fogSave())
        .split('')
        .every((char) => char === '\0'),
    ).toBe(true);
  });

  it('walking reveals around the player, and the save string restores it exactly', () => {
    fogLoad(undefined, []);
    updateFog(1, 100, -50);
    expect(isRevealed(100, -50)).toBe(true);
    expect(isRevealed(-200, 200)).toBe(false);
    const saved = fogSave();
    fogLoad(undefined, []);
    expect(isRevealed(100, -50)).toBe(false);
    fogLoad(saved);
    expect(isRevealed(100, -50)).toBe(true);
    expect(fogSave()).toBe(saved);
  });

  it('an old save without fog reveals around the fallback points', () => {
    fogLoad(undefined, [{ x: -150, z: 120 }]);
    expect(isRevealed(-150, 120)).toBe(true);
    expect(isRevealed(150, -120)).toBe(false);
  });

  it('a corrupt string starts fresh instead of throwing', () => {
    expect(() => fogLoad('***not base64***')).not.toThrow();
    expect(isRevealed(0, 0)).toBe(false);
  });
});
