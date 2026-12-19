// The big tower windmill on the rise north-west of the yard: assembles its tower, cap, details and sails.
import { reserve } from '../../nature';
import { yawToward, local, minY } from '../props';
import { at, cx, cz } from './frame';
import type { MillFrame } from './windmill-frame';
import { buildMillTower, buildMillGallery, buildMillCap } from './windmill-tower';
import { buildMillDoor, buildMillWindows, placeFlourSacks } from './windmill-details';
import { buildMillSails } from './windmill-sails';

/** A big tower windmill: stone plinth, whitewashed octagonal tower, gallery, thatch-red cap, lattice sails. */
function bigWindmill(x: number, z: number, rot: number) {
  const y0 = minY(x, z, 4) - 0.15;
  const P = local(x, z, rot);
  const PLASTER = 0xece2cc,
    ROOF = 0x8f3c2a;
  const H = 10.5,
    rB = 3.45,
    rT = 2.5,
    base = y0 + 1.35;
  const rAt = (h: number) => rB + (rT - rB) * (h / H);
  const top = base + H;
  const mill: MillFrame = { x, z, rot, y0, P, PLASTER, ROOF, H, rB, rT, base, rAt, top };
  buildMillTower(mill);
  buildMillGallery(mill);
  buildMillCap(mill);
  buildMillDoor(mill);
  buildMillWindows(mill);
  placeFlourSacks(mill);
  buildMillSails(mill);
  reserve(x, z, 6.5);
}

export function placeWindmill() {
  const [mwx, mwz] = at(-150, 29);
  bigWindmill(mwx, mwz, yawToward(mwx, mwz, cx - 2, cz - 14));
}
