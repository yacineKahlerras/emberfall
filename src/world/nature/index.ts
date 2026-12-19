/**
 * Wild nature: trees, rocks, undergrowth, mushrooms, fireflies and flowers, placed with the seeded rng,
 * plus the spot registry (reserve / isFree) every other builder uses to avoid overlaps.
 */
export { buildNature } from './build';
export { updateNature } from './mushrooms-and-fireflies';
export { reserve, isFree, canopySpots, treeSpots } from './spots';
export { focusView } from './materials';
