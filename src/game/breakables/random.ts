// Random sources for breakables: a private seeded one for placement, and Math.random for the flying pieces.
import { mulberry32 } from '../../core/math';

export const placementRandom = mulberry32(90210); // build-time placement: never touches the world's shared seeded rng
/** Pieces, loot rolls and sounds: unseeded. */
export const effectRandom = Math.random;
export const randomBetween = (min: number, max: number) => min + effectRandom() * (max - min);
