// Redcap Hollow layout tables: where the tents, weapon racks, supply piles and standing bandits go.
// Positions are [angle offset from the gate, distance from the campfire].
import { PALISADE_RADIUS } from './camp-frame';

export const TENT_CANVAS_COLORS = [0x8a3a2e, 0x7a5a3e, 0x9a8466, 0x6e3a2a, 0x8c6a4a];

/** Tents around the fire: [angle offset, distance, length, width, height]. */
export const TENTS: [number, number, number, number, number][] = [
  [1.25, 13, 3.4, 2.8, 2.1],
  [1.9, 13.5, 3.0, 2.6, 1.9],
  [-1.25, 13, 3.6, 3.0, 2.2],
  [-1.9, 13.5, 3.0, 2.6, 1.9],
  [2.55, 12.5, 3.2, 2.7, 2.0],
];

export const WEAPON_RACK_SPOTS: [number, number][] = [
  [1.58, PALISADE_RADIUS - 2.4],
  [Math.PI - 0.55, 12.2],
];

export const SUPPLY_SPOTS: [number, number][] = [
  [0.95, PALISADE_RADIUS - 3],
  [-0.95, PALISADE_RADIUS - 3],
  [-1.58, PALISADE_RADIUS - 2.4],
  [Math.PI + 0.62, PALISADE_RADIUS - 3.4],
];

export const STAND_SPOTS: [number, number][] = [
  [0.6, 5.2],
  [2.2, 5.6],
  [-1.5, 5.6],
  [0.32, PALISADE_RADIUS - 6],
  [-0.32, PALISADE_RADIUS - 6],
  [-2.25, 10.5],
  [2.55, 17],
  [1.58, 9.2],
];
