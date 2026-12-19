// The prevailing breeze and its gusts: capes, plumes and tails lean in it.
/** A gentle prevailing breeze (world XZ direction) with slow gusts: capes, plumes and tails lean in it. */
export const wind = { x: 0.8, z: 0.6, strength: 1 };
export function windGust(t: number) {
  return (
    wind.strength *
    (0.45 + 0.35 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1.7) + 0.2 * Math.sin(t * 1.9 + Math.sin(t * 0.7) * 2))
  );
}
