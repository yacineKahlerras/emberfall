// The prisoner's cage: a barred wooden box on a floor of hay.
import { batch } from '../../../core/batch';
import { pick } from '../../../core/math';
import { reserve } from '../../nature';
import { frontierSpots } from '../spots';
import {
  WOOD_DARK,
  LOG_COLORS,
  HAY_COLOR,
  localToWorld,
  lowestGroundUnder,
  vec3,
  cylinderBetween,
  propBox,
} from '../props';
import { campPoint, yawToFire, GATE_ANGLE } from './camp-frame';

function cage(x: number, z: number, rot: number) {
  const y = lowestGroundUnder(x, z, 1.4);
  const toWorld = localToWorld(x, z, rot);
  const width = 2.4,
    height = 2.3,
    floorHeight = 0.3;
  batch.box(width + 0.2, floorHeight, width + 0.2, 0x5e4130, x, y + floorHeight / 2, z, rot);
  batch.box(width - 0.2, 0.06, width - 0.2, HAY_COLOR, x, y + floorHeight + 0.02, z, rot);
  for (const [lx, lz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const [px, pz] = toWorld((lx * width) / 2, (lz * width) / 2);
    batch.box(0.16, height + 0.1, 0.16, WOOD_DARK, px, y + floorHeight + height / 2, pz, rot);
  }
  // bars on each side, lashed top and bottom
  for (let side = 0; side < 4; side++) {
    const sideYaw = rot + (side * Math.PI) / 2;
    const sideToWorld = localToWorld(x, z, sideYaw);
    for (let i = 1; i < 8; i++) {
      const [px, pz] = sideToWorld(-width / 2 + (i * width) / 8, width / 2);
      batch.cyl(0.045, 0.05, height, 5, pick(LOG_COLORS), px, y + floorHeight + height / 2, pz);
    }
    for (const barY of [0.15, height - 0.1]) {
      const [sideMidX, sideMidZ] = sideToWorld(0, width / 2);
      batch.box(width, 0.1, 0.1, WOOD_DARK, sideMidX, y + floorHeight + barY, sideMidZ, sideYaw);
    }
    const [sideMidX, sideMidZ] = sideToWorld(0, width / 2);
    propBox(sideMidX, y + floorHeight + height / 2, sideMidZ, width / 2, height / 2 + floorHeight / 2, 0.08, sideYaw);
  }
  for (let i = 0; i < 6; i++) {
    const [ax, az] = toWorld(-width / 2, -width / 2 + (i + 0.5) * (width / 6)),
      [bx, bz] = toWorld(width / 2, -width / 2 + (i + 0.5) * (width / 6));
    cylinderBetween(
      vec3(ax, y + floorHeight + height + 0.05, az),
      vec3(bx, y + floorHeight + height + 0.05, bz),
      0.05,
      WOOD_DARK,
      4,
    );
  }
  // padlock on the door side, a bucket inside, chain
  const [lockX, lockZ] = toWorld(0.4, width / 2 + 0.08);
  batch.box(0.14, 0.18, 0.08, 0x6a6a70, lockX, y + floorHeight + 1.1, lockZ, rot);
  const [bucketX, bucketZ] = toWorld(0.7, -0.6);
  batch.cyl(0.18, 0.14, 0.3, 8, 0x6e4a2e, bucketX, y + floorHeight + 0.15, bucketZ);
  frontierSpots.prisoner.set(x, y + floorHeight, z);
  reserve(x, z, 2.2);
}

export function placeCage() {
  const [cx, cz] = campPoint(GATE_ANGLE - 2.55, 15);
  cage(cx, cz, yawToFire(cx, cz));
}
