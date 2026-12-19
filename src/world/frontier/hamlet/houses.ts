// The six houses ringing the yard, doors facing in, with smoke rising from their chimneys.
import { range } from '../../../core/math';
import { addSmokeSource } from '../../../game/smoke';
import { house, smokeSpots } from '../../town';
import { HOUSES } from './layout';
import { at, yard } from './frame';

export function placeHouses() {
  const before = smokeSpots.length;
  const houses = HOUSES;
  for (const [deg, r, w, d, floors, sign] of houses) {
    const [x, z] = at(deg, r);
    house(x, z, yard(x, z) + range(-0.05, 0.05), w, d, floors, sign);
  }
  for (const s of smokeSpots.slice(before)) addSmokeSource(s, s.y < 6);
}
