// The archers' watch platforms on stilts, with a ladder, a railing and a hide roof.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { frontierSpots } from '../spots';
import {
  WOOD_COLOR,
  WOOD_DARK,
  WOOD_LIGHT,
  LOG_COLORS,
  localToWorld,
  yawAlong,
  groundHeight,
  lowestGroundUnder,
  vec3,
  cylinderBetween,
  propBox,
  yawQuaternion,
} from '../props';
import { campPoint, yawToFire, GATE_ANGLE, PALISADE_RADIUS } from './camp-frame';

function watchPlatform(x: number, z: number, rot: number, height = 5) {
  const y = lowestGroundUnder(x, z, 1.8);
  const top = y + height;
  const toWorld = localToWorld(x, z, rot);
  const rotation = yawQuaternion(rot);
  const halfSpan = 1.35;
  for (const [lx, lz] of [
    [-halfSpan, -halfSpan],
    [halfSpan, -halfSpan],
    [-halfSpan, halfSpan],
    [halfSpan, halfSpan],
  ]) {
    const [px, pz] = toWorld(lx, lz);
    batch.add(new THREE.CylinderGeometry(0.13, 0.16, height + 2.6, 6), pick(LOG_COLORS), {
      x: px,
      y: y - 0.3 + (height + 2.6) / 2,
      z: pz,
    });
    batch.cone(0.13, 0.35, 6, 0x8a6a48, px, y + height + 2.47, pz);
    propBox(px, y + height / 2, pz, 0.15, height / 2, 0.15, rotation);
  }
  // cross bracing under the floor
  for (const [ax, az, bx, bz] of [
    [-halfSpan, -halfSpan, halfSpan, -halfSpan],
    [-halfSpan, halfSpan, halfSpan, halfSpan],
    [-halfSpan, -halfSpan, -halfSpan, halfSpan],
    [halfSpan, -halfSpan, halfSpan, halfSpan],
  ]) {
    const [p0x, p0z] = toWorld(ax, az),
      [p1x, p1z] = toWorld(bx, bz);
    cylinderBetween(vec3(p0x, y + 0.6, p0z), vec3(p1x, y + height - 0.5, p1z), 0.06, WOOD_DARK, 4);
    cylinderBetween(vec3(p1x, y + 0.6, p1z), vec3(p0x, y + height - 0.5, p0z), 0.06, WOOD_DARK, 4);
    cylinderBetween(vec3(p0x, y + height - 0.25, p0z), vec3(p1x, y + height - 0.25, p1z), 0.08, WOOD_DARK, 5);
  }
  // plank floor
  for (let i = 0; i < 7; i++) {
    const [px, pz] = toWorld(-1.45 + i * 0.483, 0);
    batch.box(0.47, 0.14, 3.2, i % 2 ? WOOD_COLOR : 0x84603e, px, top - 0.07, pz, rot);
  }
  staticBox(x, top - 0.11, z, 1.6, 0.11, 1.6, rotation);
  // railing on three sides, a plank breastwork facing out (local -Z, toward the wall)
  for (const [ax, az, bx, bz, solid] of [
    [-halfSpan, -halfSpan, halfSpan, -halfSpan, true],
    [-halfSpan, -halfSpan, -halfSpan, halfSpan, false],
    [halfSpan, -halfSpan, halfSpan, halfSpan, false],
  ] as [number, number, number, number, boolean][]) {
    const [p0x, p0z] = toWorld(ax, az),
      [p1x, p1z] = toWorld(bx, bz);
    const midX = (p0x + p1x) / 2,
      midZ = (p0z + p1z) / 2,
      railYaw = yawAlong(p0x, p0z, p1x, p1z);
    if (solid) batch.box(2.8, 0.9, 0.1, 0x6e4a2e, midX, top + 0.45, midZ, railYaw);
    else
      for (const railHeight of [0.5, 1.0])
        cylinderBetween(vec3(p0x, top + railHeight, p0z), vec3(p1x, top + railHeight, p1z), 0.045, WOOD_DARK, 4);
    propBox(midX, top + 0.55, midZ, 1.4, 0.55, 0.08, railYaw);
  }
  // roof of hides
  batch.roof(3.5, 3.6, 1.0, 0x6a4a32, x, y + height + 2.2, z, rot);
  // ladder on the camp side (+Z)
  for (const railOffset of [-0.32, 0.32]) {
    const [ax, az] = toWorld(railOffset, halfSpan + 1.25),
      [bx, bz] = toWorld(railOffset, halfSpan + 0.3);
    cylinderBetween(vec3(ax, groundHeight(ax, az), az), vec3(bx, top + 0.9, bz), 0.05, WOOD_LIGHT, 4);
  }
  for (let rung = 1; rung < 15; rung++) {
    const rungFraction = rung / 15;
    const [ax, az] = toWorld(-0.32, halfSpan + 1.25 - rungFraction * 0.95),
      [bx, bz] = toWorld(0.32, halfSpan + 1.25 - rungFraction * 0.95);
    const rungY = groundHeight(ax, az) * (1 - rungFraction) + (top + 0.9) * rungFraction;
    cylinderBetween(vec3(ax, rungY, az), vec3(bx, rungY, bz), 0.03, WOOD_LIGHT, 4);
  }
  // a quiver rack and a lantern up top
  const [quiverX, quiverZ] = toWorld(1.0, -0.9);
  batch.cyl(0.12, 0.1, 0.55, 6, 0x6a3a22, quiverX, top + 0.28, quiverZ);
  for (let i = 0; i < 4; i++)
    batch.box(0.02, 0.3, 0.02, 0xd8d0c0, quiverX + range(-0.05, 0.05), top + 0.65, quiverZ + range(-0.05, 0.05));
  frontierSpots.banditPlatforms.push(new THREE.Vector3(x, top, z));
  reserve(x, z, 3);
}

/** Two platforms flanking the gate on the inside. */
export function placeWatchPlatforms() {
  for (const side of [-1, 1]) {
    const [px, pz] = campPoint(GATE_ANGLE + side * 0.62, PALISADE_RADIUS - 4.5);
    watchPlatform(px, pz, yawToFire(px, pz));
  }
}
