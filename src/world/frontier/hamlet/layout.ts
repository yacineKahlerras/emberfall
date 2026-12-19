// Millbrook layout tables: houses, paths, lamps, bales, barrels and villager spots.
// Yard positions are [angle in degrees (0 = east, 90 = south), distance from the yard centre].
import { YARD_X, YARD_Z } from './frame';

/** [angle, distance, width, depth, floors, has a shop sign] */
export const HOUSES: [number, number, number, number, 1 | 2, boolean][] = [
  [-45, 16, 6.0, 5.0, 2, true],
  [36, 16.5, 5.4, 4.8, 1, false],
  [72, 17.5, 6.6, 5.4, 2, false], // the big farmhouse
  [108, 16.5, 5.2, 4.6, 1, false],
  [141, 16.5, 5.8, 5.0, 2, true],
  [-140, 16, 5.6, 4.8, 1, false],
];

/** Flagstone paths from the roads into the yard: [from x, from z, to x, to z]. */
export const PATHS: [number, number, number, number][] = [
  [4, 166, YARD_X, YARD_Z],
  [-12, 192, YARD_X, YARD_Z],
  [24, 190, YARD_X, YARD_Z],
];

/** [angle, lit] */
export const LAMPS: [number, boolean][] = [
  [-112, false],
  [-78, true],
  [62, false],
  [176, true],
  [-8, false],
];

/** Loose hay bales: [angle, distance, yaw]. */
export const YARD_HAY_BALES: [number, number, number][] = [
  [-122, 12.2, 0.4],
  [-130, 12.6, 0.62],
];

/** Bales stacked against the big farmhouse, in its local frame: [x, z, layer]. */
export const STACKED_BALES = [
  [-0.66, 0, 0],
  [0.66, 0, 0],
  [0, 0, 1],
  [-0.66, 0.85, 0],
  [0.66, 0.85, 0],
];

/** Round bales by the fields, in world x/z. */
export const ROUND_BALES = [
  [-5, 213],
  [-7.5, 211],
  [-4, 216.5],
];

/** A barrel (and maybe a crate) beside a house: [angle, distance]. */
export const BARREL_SPOTS = [
  [-55, 13.8],
  [-30, 18.5],
  [126, 15.2],
  [-150, 12.3],
  [86, 14.0],
];

/** Where villagers wander in the yard: [angle, distance]. */
export const VILLAGER_SPOTS: [number, number][] = [
  [-40, 9],
  [-110, 8.5],
  [55, 8.5],
  [100, 9],
  [135, 9.5],
  [180, 7.2],
  [-5, 9],
  [-80, 9.5],
];
