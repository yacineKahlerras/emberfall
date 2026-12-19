// Dressing around the yard: lamps, benches, carts, hay bales, barrels, crates and woodpiles.
import { rng } from '../../../core/math';
import { reserve } from '../../nature';
import { lampPost } from '../../structures';
import { bench } from '../../town';
import { groundHeight, local, hayBale, roundBale, cart, barrel, crate, woodpile } from '../props';
import { LAMPS, YARD_HAY_BALES, STACKED_BALES, ROUND_BALES, BARREL_SPOTS } from './layout';
import { at, yard } from './frame';

export function placeLamps() {
  for (const [deg, lit] of LAMPS) {
    const [lx, lz] = at(deg, 13.2);
    lampPost(lx, lz, lit);
    reserve(lx, lz, 0.6);
  }
}

export function placeBenches() {
  for (const deg of [110, -20]) {
    const [bx, bz] = at(deg, 8.4);
    bench(bx, bz, yard(bx, bz) + Math.PI);
    reserve(bx, bz, 1.2);
  }
}

export function placeCarts() {
  let [kx, kz] = at(-25, 12.8);
  cart(kx, kz, yard(kx, kz) + 1.7, 'produce');
  reserve(kx, kz, 2.5);
  [kx, kz] = at(140, 11.2);
  cart(kx, kz, yard(kx, kz) - 1.9, 'hay');
  reserve(kx, kz, 2.5);
}

export function placeHayBales() {
  for (const [deg, r, rot] of YARD_HAY_BALES) {
    const [hx, hz] = at(deg, r);
    hayBale(hx, hz, rot);
    reserve(hx, hz, 0.9);
  }
  // stacked bales against the big farmhouse's side, round bales by the fields
  {
    const [hx, hz] = at(55, 21.5);
    const ry = yard(hx, hz) + Math.PI / 2;
    const P = local(hx, hz, ry);
    for (const [lx, lz, l] of STACKED_BALES) {
      const [bx, bz] = P(lx, lz);
      hayBale(bx, bz, ry, groundHeight(bx, bz) - 0.03 + l * 0.76, l === 0);
    }
    reserve(hx, hz, 2);
  }
  for (const [bx, bz] of ROUND_BALES) {
    roundBale(bx, bz, rng() * 3);
    reserve(bx, bz, 1);
  }
}

export function placeBarrelsAndWoodpiles() {
  // barrels, crates, woodpiles beside houses
  for (const [deg, r] of BARREL_SPOTS) {
    const [bx, bz] = at(deg, r);
    barrel(bx, bz);
    const [b2x, b2z] = at(deg + 2.6, r + 0.4);
    if (rng() < 0.7) crate(b2x, b2z, rng() * 3, 0.7);
    reserve(bx, bz, 1);
  }
  for (const deg of [-57, 18, 124]) {
    const [wpx, wpz] = at(deg, 19.8);
    woodpile(wpx, wpz, yard(wpx, wpz) + Math.PI / 2, 5);
    reserve(wpx, wpz, 1.2);
  }
}
