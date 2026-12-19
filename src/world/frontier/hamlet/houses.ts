// The six houses ringing the yard, doors facing in, with smoke rising from their chimneys.
import { range } from '../../../core/math';
import { addSmokeSource } from '../../../game/smoke';
import { buildHouse, smokeSpots } from '../../town';
import { HOUSES } from './layout';
import { yardPoint, yawToYard } from './frame';

export function placeHouses() {
  const smokeCountBefore = smokeSpots.length;
  const houses = HOUSES;
  for (const [deg, distance, width, depth, floors, sign] of houses) {
    const [x, z] = yardPoint(deg, distance);
    buildHouse(x, z, yawToYard(x, z) + range(-0.05, 0.05), width, depth, floors, sign);
  }
  for (const smokeSpot of smokeSpots.slice(smokeCountBefore)) addSmokeSource(smokeSpot, smokeSpot.y < 6);
}
