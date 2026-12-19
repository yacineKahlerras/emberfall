import {
  inCrypt,
  roadDistance,
  distanceToLake,
  distanceToCity,
  distanceToCastle,
  LAKE,
  MARSH,
  HAMLET,
  BANDITS,
  CITY,
  CASTLE,
  GRAVEYARD,
} from '../layout';
import { WATER_Y } from './shared';

/** What the ground is like underfoot: whether there is water to wade in, and how well it takes a print. */

/** Whether (x, z) lies in the lake or the fen, where the ground may be under water. */
export function isInWaterArea(x: number, z: number) {
  if (inCrypt(x, z)) return false;
  return distanceToLake(x, z) < LAKE.r + 3 || (x - MARSH.x) ** 2 + (z - MARSH.z) ** 2 < (MARSH.r * 1.2) ** 2;
}

/** How well the ground at (x, z) takes a print: 0 (grass, stone, water) .. 1 (fen mud). `groundY` = heightAt(x, z). */
export function printSoftness(x: number, z: number, groundY: number) {
  if (inCrypt(x, z)) return 0;
  if (groundY < WATER_Y + 0.03) return 0; // under water: ripples instead
  const isNear = (place: { x: number; z: number; r: number }, radiusScale: number) =>
    (x - place.x) ** 2 + (z - place.z) ** 2 < (place.r * radiusScale) ** 2;
  if (isNear(MARSH, 1.15) && !isNear(GRAVEYARD, 1) && groundY < WATER_Y + 0.9) return 1;
  if (distanceToLake(x, z) < LAKE.r + 2.5) return 0.85;
  if (groundY > 30) return 0.9; // snow on the high slopes
  if (distanceToCity(x, z) < CITY.r + 2 || distanceToCastle(x, z) < CASTLE.half + 2) return 0; // paved
  if (roadDistance(x, z) < 2.3) return 0.5;
  if (isNear(HAMLET, 0.7) || isNear(BANDITS, 0.75)) return 0.45;
  return 0;
}
