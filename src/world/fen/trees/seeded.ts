/** A tree shape's own seeded random stream, so each shape is the same on every load. */

import { mulberry32 } from '../../../core/math';

export interface SeededRandom {
  /** Next number in [0, 1). */
  next: () => number;
  /** Next number in [min, max). */
  range: (min: number, max: number) => number;
}

export function seededRandom(seed: number): SeededRandom {
  const next = mulberry32(seed);
  return { next, range: (min: number, max: number) => min + next() * (max - min) };
}
