// Guards the seeded random sequence that places every tree, rock and enemy: a change here moves the whole world.
import { describe, expect, it } from 'vitest';
import { mulberry32, rng } from '../../src/core/math';

describe('seeded rng', () => {
  it('the world seed (1337) gives the same first values every load', () => {
    const values = Array.from({ length: 12 }, () => rng());
    expect(values).toMatchSnapshot();
  });

  it('mulberry32 is deterministic and stays in 0..1', () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const value = first();
      expect(value).toBe(second());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('different seeds give different sequences', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});
