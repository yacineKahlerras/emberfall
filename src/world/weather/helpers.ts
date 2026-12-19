// Small number helpers shared by the weather files.

/** A random number between min and max (Math.random, not the seeded world rng). */
export const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);
