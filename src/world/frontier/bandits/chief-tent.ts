// The chief's round pavilion at the back of the camp: red panels, a conical roof, torches, a throne and the loot chest.
import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { batch, hdrColor } from '../../../core/batch';
import { reserve } from '../../nature';
import { addFlame } from '../../structures';
import { frontierSpots } from '../spots';
import {
  WOOD_COLOR,
  WOOD_DARK,
  IRON_COLOR,
  groundHeight,
  lowestGroundUnder,
  vec3,
  cylinderBetween,
  propBox,
  banner,
} from '../props';
import { skull } from './skull';
import { skullPole } from './skull-pole';
import { campPoint, yawToFire, GATE_ANGLE } from './camp-frame';

function chiefTent(x: number, z: number, rot: number) {
  const y = lowestGroundUnder(x, z, 3.5) - 0.05;
  const toWorld = localToWorld(x, z, rot);
  const radius = 3.4,
    wallHeight = 2.3;
  const RED = 0x7e2a22,
    RED_DARK = 0x5e1e18,
    TRIM = 0xb8904a;
  // wall panels around a circle, open at the front
  const panelCount = 18;
  for (let i = 0; i < panelCount; i++) {
    const angle = ((i + 0.5) / panelCount) * Math.PI * 2; // 0 = local +Z (front)
    if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.45) continue;
    const lx = Math.sin(angle) * radius,
      lz = Math.cos(angle) * radius;
    const [px, pz] = toWorld(lx, lz);
    const panelYaw = rot + angle;
    batch.box(
      2 * radius * Math.sin(Math.PI / panelCount) + 0.06,
      wallHeight,
      0.1,
      i % 2 ? RED : RED_DARK,
      px,
      y + wallHeight / 2,
      pz,
      panelYaw,
    );
    propBox(px, y + wallHeight / 2, pz, radius * Math.sin(Math.PI / panelCount) + 0.05, wallHeight / 2, 0.12, panelYaw);
  }
  batch.cyl(radius + 0.02, radius + 0.02, 0.18, panelCount, TRIM, x, y + wallHeight - 0.1, z);
  // conical roof (its underside is the ceiling), scalloped trim
  batch.cone(radius + 0.45, 2.6, panelCount, RED, x, y + wallHeight + 1.3, z);
  batch.cyl(radius + 0.5, radius + 0.5, 0.22, panelCount, TRIM, x, y + wallHeight + 0.05, z);
  for (let i = 0; i < panelCount; i++) {
    const angle = ((i + 0.5) / panelCount) * Math.PI * 2;
    batch.add(
      new THREE.ConeGeometry(0.28, 0.4, 3).rotateX(Math.PI),
      i % 2 ? RED_DARK : TRIM,
      { x: x + Math.cos(angle) * (radius + 0.48), y: y + wallHeight - 0.25, z: z + Math.sin(angle) * (radius + 0.48) },
      [0, Math.PI / 2 - angle, 0],
      { x: 1, y: 1, z: 0.15 },
    );
  }
  // centre pole rising through the apex with a horned skull
  batch.cyl(0.1, 0.12, wallHeight + 3.6, 6, WOOD_DARK, x, y + (wallHeight + 3.6) / 2, z);
  skull(x, y + wallHeight + 3.5, z, rot, 1.4, true);
  // tied-back door flaps and torches flanking the opening
  for (const side of [-1, 1]) {
    const [flapX, flapZ] = toWorld(side * radius * Math.sin(0.5), radius * Math.cos(0.5) + 0.05);
    batch.add(new THREE.CylinderGeometry(0.14, 0.2, wallHeight, 6), RED_DARK, {
      x: flapX,
      y: y + wallHeight / 2,
      z: flapZ,
    });
    const [torchX, torchZ] = toWorld(side * 1.9, radius + 0.8);
    const torchY = groundHeight(torchX, torchZ);
    cylinderBetween(vec3(torchX, torchY - 0.2, torchZ), vec3(torchX, torchY + 1.9, torchZ), 0.05, WOOD_DARK, 5);
    batch.cyl(0.12, 0.08, 0.18, 6, IRON_COLOR, torchX, torchY + 1.95, torchZ);
    addFlame(torchX, torchY + 2.0, torchZ, false, 0.9);
  }
  // inside: furs, a crude throne, a bedroll, a lantern
  batch.cyl(2.3, 2.3, 0.03, 12, 0x4a3426, x, y + 0.07, z);
  batch.cyl(1.6, 1.6, 0.035, 10, 0x6a4a2e, x, y + 0.08, z);
  const [throneX, throneZ] = toWorld(-1.7, -1.6);
  const throneYaw = rot + 0.6;
  const throneToWorld = localToWorld(throneX, throneZ, throneYaw);
  batch.box(1.0, 0.5, 0.8, WOOD_COLOR, throneX, y + 0.3, throneZ, throneYaw);
  let [partX, partZ] = throneToWorld(0, -0.42);
  batch.box(1.1, 1.5, 0.16, WOOD_DARK, partX, y + 0.95, partZ, throneYaw);
  skull(partX, y + 1.85, partZ, throneYaw, 1.1, true);
  [partX, partZ] = throneToWorld(0, 0.05);
  batch.box(0.9, 0.08, 0.7, 0x8a7a6a, partX, y + 0.58, partZ, throneYaw);
  propBox(throneX, y + 0.5, throneZ, 0.55, 0.5, 0.45, throneYaw);
  const [bedX, bedZ] = toWorld(1.7, -1.4);
  batch.box(0.9, 0.2, 1.9, 0x6e5a4a, bedX, y + 0.12, bedZ, rot - 0.6);
  batch.box(0.9, 0.08, 1.2, 0x8a3a2e, bedX, y + 0.25, bedZ, rot - 0.6);
  batch.box(0.25, 0.25, 0.25, hdrColor(0xffb653, 2.2), x, y + 2.6, z, 0, true);
  const [chestX, chestZ] = toWorld(0, -radius + 1.0);
  frontierSpots.banditChest.set(chestX, groundHeight(chestX, chestZ), chestZ);
  frontierSpots.banditChestYaw = rot;
  const [chiefX, chiefZ] = toWorld(0, radius + 3.2);
  frontierSpots.chiefSpot.set(chiefX, groundHeight(chiefX, chiefZ), chiefZ);
  reserve(x, z, radius + 1.5);
}

/** The pavilion at the back of the camp, flanked by a banner and a skull pole. */
export function placeChiefTent() {
  const [pavilionX, pavilionZ] = campPoint(GATE_ANGLE + Math.PI, 15.5);
  chiefTent(pavilionX, pavilionZ, yawToFire(pavilionX, pavilionZ));
  const [bannerX, bannerZ] = campPoint(GATE_ANGLE + Math.PI - 0.3, 11.6);
  banner(bannerX, bannerZ, yawToFire(bannerX, bannerZ) + Math.PI / 2, 0x8e1f2b, 5.6, 1.3, 2.6, 'skull');
  reserve(bannerX, bannerZ, 0.8);
  const [poleX, poleZ] = campPoint(GATE_ANGLE + Math.PI + 0.3, 11.6);
  skullPole(poleX, poleZ, yawToFire(poleX, poleZ));
  reserve(poleX, poleZ, 0.8);
}
