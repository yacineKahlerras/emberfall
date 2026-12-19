// The big tower windmill on the rise north-west of the yard: assembles its tower, cap, details and sails.
import { localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { yawToward, lowestGroundUnder } from '../props';
import { yardPoint, YARD_X, YARD_Z } from './frame';
import type { MillFrame } from './windmill-frame';
import { buildMillTower, buildMillGallery, buildMillCap } from './windmill-tower';
import { buildMillDoor, buildMillWindows, placeFlourSacks } from './windmill-details';
import { buildMillSails } from './windmill-sails';

/** A big tower windmill: stone plinth, whitewashed octagonal tower, gallery, thatch-red cap, lattice sails. */
function bigWindmill(x: number, z: number, rot: number) {
  const plinthY = lowestGroundUnder(x, z, 4) - 0.15;
  const toWorld = localToWorld(x, z, rot);
  const PLASTER = 0xece2cc,
    ROOF = 0x8f3c2a;
  const towerHeight = 10.5,
    baseRadius = 3.45,
    topRadius = 2.5,
    towerBaseY = plinthY + 1.35;
  const radiusAt = (heightUpTower: number) => baseRadius + (topRadius - baseRadius) * (heightUpTower / towerHeight);
  const towerTopY = towerBaseY + towerHeight;
  const mill: MillFrame = {
    x,
    z,
    rot,
    plinthY,
    toWorld,
    PLASTER,
    ROOF,
    towerHeight,
    baseRadius,
    topRadius,
    towerBaseY,
    radiusAt,
    towerTopY,
  };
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
  const [millX, millZ] = yardPoint(-150, 29);
  bigWindmill(millX, millZ, yawToward(millX, millZ, YARD_X - 2, YARD_Z - 14));
}
