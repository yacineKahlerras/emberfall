// The windmill's small details: the door with its lantern, shuttered lit windows, and flour sacks.
import { batch, hdrColor, stoneBatch } from '../../../core/batch';
import { rng } from '../../../core/math';
import { WOOD_DARK, STONE, localToWorld, sack } from '../props';
import type { MillFrame } from './windmill-frame';

export function buildMillDoor(mill: MillFrame) {
  const { rot, toWorld, baseRadius, towerBaseY } = mill;
  // door with an arched frame and a lantern
  const [doorX, doorZ] = toWorld(0, baseRadius - 0.08);
  batch.box(1.5, 2.3, 0.2, STONE, doorX, towerBaseY + 1.1, doorZ, rot);
  batch.box(1.1, 1.95, 0.24, 0x5c3a22, doorX, towerBaseY + 0.95, doorZ, rot);
  const [stepX, stepZ] = toWorld(0, baseRadius + 0.45);
  stoneBatch.box(1.8, 0.35, 0.9, STONE, stepX, towerBaseY - 0.17, stepZ, rot);
  const [lanternX, lanternZ] = toWorld(0.95, baseRadius + 0.12);
  batch.box(0.24, 0.32, 0.24, hdrColor(0xffc46b, 3), lanternX, towerBaseY + 2.1, lanternZ, rot, true);
}

export function buildMillWindows(mill: MillFrame) {
  const { x, z, rot, towerBaseY, radiusAt } = mill;
  // windows (lit) with shutters, up the tower on different sides
  const windowGlow = hdrColor(0xffb653, 2.2);
  for (const [angleOffset, height] of [
    [0.5, 3.0],
    [-2.1, 4.6],
    [2.6, 8.4],
    [0, 8.6],
  ]) {
    const radius = radiusAt(height) - 0.05;
    const windowYaw = rot + angleOffset;
    const windowX = x + Math.sin(windowYaw) * radius,
      windowZ = z + Math.cos(windowYaw) * radius;
    batch.box(0.75, 0.95, 0.12, WOOD_DARK, windowX, towerBaseY + height, windowZ, windowYaw);
    batch.box(0.55, 0.75, 0.14, windowGlow, windowX, towerBaseY + height, windowZ, windowYaw, true);
    const windowToWorld = localToWorld(windowX, windowZ, windowYaw);
    for (const side of [-1, 1]) {
      const [px, pz] = windowToWorld(side * 0.55, 0.06);
      batch.box(0.3, 0.85, 0.05, 0x3f6f5a, px, towerBaseY + height, pz, windowYaw + side * 0.35);
    }
  }
}

export function placeFlourSacks(mill: MillFrame) {
  const { toWorld, baseRadius } = mill;
  // sacks of flour by the door
  for (const side of [-1, 1]) {
    const [px, pz] = toWorld(side * 1.5, baseRadius + 0.6);
    sack(px, pz, rng() * 6, 1.1);
  }
}
