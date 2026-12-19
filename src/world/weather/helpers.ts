// Small number helpers shared by the weather files.

/** A random number between min and max (Math.random, not the seeded world rng). */
export const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

/** Smoothstep from 0 to 1, clamped. */
export const easeInOut = (x: number) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};
