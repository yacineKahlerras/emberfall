/**
 * Built structures: flickering flames and torches, street furniture (lamps, stalls), Captain Brann's camp,
 * and Castle Ravenhold with its waving flags.
 */
export { addFlame as flame, updateFlames, fireSpots } from './flames';
export { buildLampPost as lampPost, buildStall as stall } from './city-props';
export { buildCamp } from './camp';
export { buildCastle, castleTorchSpots } from './castle';
