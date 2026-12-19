// Dressing around the yard: lamps, benches, carts, hay bales, barrels, crates and woodpiles.
import { rng, localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { buildLampPost } from '../../structures';
import { buildBench } from '../../town';
import { groundHeight, hayBale, roundBale, cart, barrel, crate, woodpile } from '../props';
import { LAMPS, YARD_HAY_BALES, STACKED_BALES, ROUND_BALES, BARREL_SPOTS } from './layout';
import { yardPoint, yawToYard } from './frame';

export function placeLamps() {
  for (const [deg, lit] of LAMPS) {
    const [lampX, lampZ] = yardPoint(deg, 13.2);
    buildLampPost(lampX, lampZ, lit);
    reserve(lampX, lampZ, 0.6);
  }
}

export function placeBenches() {
  for (const deg of [110, -20]) {
    const [benchX, benchZ] = yardPoint(deg, 8.4);
    buildBench(benchX, benchZ, yawToYard(benchX, benchZ) + Math.PI);
    reserve(benchX, benchZ, 1.2);
  }
}

export function placeCarts() {
  let [cartX, cartZ] = yardPoint(-25, 12.8);
  cart(cartX, cartZ, yawToYard(cartX, cartZ) + 1.7, 'produce');
  reserve(cartX, cartZ, 2.5);
  [cartX, cartZ] = yardPoint(140, 11.2);
  cart(cartX, cartZ, yawToYard(cartX, cartZ) - 1.9, 'hay');
  reserve(cartX, cartZ, 2.5);
}

export function placeHayBales() {
  for (const [deg, distance, rot] of YARD_HAY_BALES) {
    const [stackX, stackZ] = yardPoint(deg, distance);
    hayBale(stackX, stackZ, rot);
    reserve(stackX, stackZ, 0.9);
  }
  // stacked bales against the big farmhouse's side, round bales by the fields
  {
    const [stackX, stackZ] = yardPoint(55, 21.5);
    const stackYaw = yawToYard(stackX, stackZ) + Math.PI / 2;
    const toWorld = localToWorld(stackX, stackZ, stackYaw);
    for (const [lx, lz, layer] of STACKED_BALES) {
      const [baleX, baleZ] = toWorld(lx, lz);
      hayBale(baleX, baleZ, stackYaw, groundHeight(baleX, baleZ) - 0.03 + layer * 0.76, layer === 0);
    }
    reserve(stackX, stackZ, 2);
  }
  for (const [baleX, baleZ] of ROUND_BALES) {
    roundBale(baleX, baleZ, rng() * 3);
    reserve(baleX, baleZ, 1);
  }
}

export function placeBarrelsAndWoodpiles() {
  // barrels, crates, woodpiles beside houses
  for (const [deg, distance] of BARREL_SPOTS) {
    const [barrelX, barrelZ] = yardPoint(deg, distance);
    barrel(barrelX, barrelZ);
    const [crateX, crateZ] = yardPoint(deg + 2.6, distance + 0.4);
    if (rng() < 0.7) crate(crateX, crateZ, rng() * 3, 0.7);
    reserve(barrelX, barrelZ, 1);
  }
  for (const deg of [-57, 18, 124]) {
    const [woodpileX, woodpileZ] = yardPoint(deg, 19.8);
    woodpile(woodpileX, woodpileZ, yawToYard(woodpileX, woodpileZ) + Math.PI / 2, 5);
    reserve(woodpileX, woodpileZ, 1.2);
  }
}
