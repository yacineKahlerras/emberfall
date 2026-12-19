// The archers' watch platforms on stilts, with a ladder, a railing and a hide roof.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { frontierSpots } from '../spots';
import {
  WOOD,
  WOOD_D,
  WOOD_L,
  LOGS,
  local,
  yawAlong,
  groundHeight,
  minY,
  vec3,
  cylinderBetween,
  propBox,
  yawQuaternion,
} from '../props';
import { pos, toFire, G, RP } from './camp-frame';

function watchPlatform(x: number, z: number, rot: number, H = 5) {
  const y = minY(x, z, 1.8);
  const top = y + H;
  const P = local(x, z, rot);
  const q = yawQuaternion(rot);
  const S = 1.35;
  for (const [lx, lz] of [
    [-S, -S],
    [S, -S],
    [-S, S],
    [S, S],
  ]) {
    const [px, pz] = P(lx, lz);
    batch.add(new THREE.CylinderGeometry(0.13, 0.16, H + 2.6, 6), pick(LOGS), {
      x: px,
      y: y - 0.3 + (H + 2.6) / 2,
      z: pz,
    });
    batch.cone(0.13, 0.35, 6, 0x8a6a48, px, y + H + 2.47, pz);
    propBox(px, y + H / 2, pz, 0.15, H / 2, 0.15, q);
  }
  // cross bracing under the floor
  for (const [ax, az, bx, bz] of [
    [-S, -S, S, -S],
    [-S, S, S, S],
    [-S, -S, -S, S],
    [S, -S, S, S],
  ]) {
    const [p0x, p0z] = P(ax, az),
      [p1x, p1z] = P(bx, bz);
    cylinderBetween(vec3(p0x, y + 0.6, p0z), vec3(p1x, y + H - 0.5, p1z), 0.06, WOOD_D, 4);
    cylinderBetween(vec3(p1x, y + 0.6, p1z), vec3(p0x, y + H - 0.5, p0z), 0.06, WOOD_D, 4);
    cylinderBetween(vec3(p0x, y + H - 0.25, p0z), vec3(p1x, y + H - 0.25, p1z), 0.08, WOOD_D, 5);
  }
  // plank floor
  for (let i = 0; i < 7; i++) {
    const [px, pz] = P(-1.45 + i * 0.483, 0);
    batch.box(0.47, 0.14, 3.2, i % 2 ? WOOD : 0x84603e, px, top - 0.07, pz, rot);
  }
  staticBox(x, top - 0.11, z, 1.6, 0.11, 1.6, q);
  // railing on three sides, a plank breastwork facing out (local -Z, toward the wall)
  for (const [ax, az, bx, bz, solid] of [
    [-S, -S, S, -S, true],
    [-S, -S, -S, S, false],
    [S, -S, S, S, false],
  ] as [number, number, number, number, boolean][]) {
    const [p0x, p0z] = P(ax, az),
      [p1x, p1z] = P(bx, bz);
    const mx = (p0x + p1x) / 2,
      mz = (p0z + p1z) / 2,
      r2 = yawAlong(p0x, p0z, p1x, p1z);
    if (solid) batch.box(2.8, 0.9, 0.1, 0x6e4a2e, mx, top + 0.45, mz, r2);
    else
      for (const hy of [0.5, 1.0])
        cylinderBetween(vec3(p0x, top + hy, p0z), vec3(p1x, top + hy, p1z), 0.045, WOOD_D, 4);
    propBox(mx, top + 0.55, mz, 1.4, 0.55, 0.08, r2);
  }
  // roof of hides
  batch.roof(3.5, 3.6, 1.0, 0x6a4a32, x, y + H + 2.2, z, rot);
  // ladder on the camp side (+Z)
  for (const s of [-0.32, 0.32]) {
    const [ax, az] = P(s, S + 1.25),
      [bx, bz] = P(s, S + 0.3);
    cylinderBetween(vec3(ax, groundHeight(ax, az), az), vec3(bx, top + 0.9, bz), 0.05, WOOD_L, 4);
  }
  for (let k = 1; k < 15; k++) {
    const t = k / 15;
    const [ax, az] = P(-0.32, S + 1.25 - t * 0.95),
      [bx, bz] = P(0.32, S + 1.25 - t * 0.95);
    const yy = groundHeight(ax, az) * (1 - t) + (top + 0.9) * t;
    cylinderBetween(vec3(ax, yy, az), vec3(bx, yy, bz), 0.03, WOOD_L, 4);
  }
  // a quiver rack and a lantern up top
  const [qx, qz] = P(1.0, -0.9);
  batch.cyl(0.12, 0.1, 0.55, 6, 0x6a3a22, qx, top + 0.28, qz);
  for (let i = 0; i < 4; i++)
    batch.box(0.02, 0.3, 0.02, 0xd8d0c0, qx + range(-0.05, 0.05), top + 0.65, qz + range(-0.05, 0.05));
  frontierSpots.banditPlatforms.push(new THREE.Vector3(x, top, z));
  reserve(x, z, 3);
}

/** Two platforms flanking the gate on the inside. */
export function placeWatchPlatforms() {
  for (const s of [-1, 1]) {
    const [px, pz] = pos(G + s * 0.62, RP - 4.5);
    watchPlatform(px, pz, toFire(px, pz));
  }
}
