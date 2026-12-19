// The camp gate: two big posts, a crossbeam with skulls and a sign, and two leaves swung open inward.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, pick } from '../../../core/math';
import { WOOD_DARK, ROPE, LOG_COLORS, yawAlong, groundHeight, vec3, cylinderBetween, yawQuaternion } from '../props';
import { skull } from './skull';
import { campPoint, GATE_ANGLE, PALISADE_RADIUS, GATE_HALF_GAP_ANGLE } from './camp-frame';

export function buildGate() {
  const outwardX = Math.cos(GATE_ANGLE),
    outwardZ = Math.sin(GATE_ANGLE);
  const posts = [
    campPoint(GATE_ANGLE - GATE_HALF_GAP_ANGLE, PALISADE_RADIUS),
    campPoint(GATE_ANGLE + GATE_HALF_GAP_ANGLE, PALISADE_RADIUS),
  ];
  buildGatePosts(posts, outwardX, outwardZ);
  buildGateCrossbeam(posts, outwardX, outwardZ);
  buildGateLeaves(posts, outwardX, outwardZ);
}

function buildGatePosts(posts: [number, number][], outwardX: number, outwardZ: number) {
  for (const [px, pz] of posts) {
    const y = groundHeight(px, pz);
    batch.add(new THREE.CylinderGeometry(0.42, 0.46, 7.6, 7), 0x5a3d2b, { x: px, y: y - 0.6 + 3.8, z: pz });
    batch.cone(0.42, 0.8, 7, 0x8a6a48, px, y + 7.4, pz);
    staticBox(px, y + 3, pz, 0.45, 3.6, 0.45);
    skull(px + outwardX * 0.47, y + 5.2, pz + outwardZ * 0.47, Math.atan2(outwardX, outwardZ), 1.1);
  }
}

function buildGateCrossbeam(posts: [number, number][], outwardX: number, outwardZ: number) {
  const [ax, az] = posts[0],
    [bx, bz] = posts[1];
  const y = Math.max(groundHeight(ax, az), groundHeight(bx, bz));
  cylinderBetween(vec3(ax, y + 6.1, az), vec3(bx, y + 6.1, bz), 0.24, 0x5e4130, 7);
  cylinderBetween(vec3(ax, y + 5.55, az), vec3(bx, y + 5.55, bz), 0.18, 0x67462e, 7);
  const midX = (ax + bx) / 2,
    midZ = (az + bz) / 2;
  skull(midX + outwardX * 0.3, y + 6.15, midZ + outwardZ * 0.3, Math.atan2(outwardX, outwardZ), 1.5, true);
  // a crude sign hanging below
  for (const offset of [-0.6, 0.6]) {
    const ropeX = midX - outwardZ * offset,
      ropeZ = midZ + outwardX * offset;
    cylinderBetween(vec3(ropeX, y + 5.45, ropeZ), vec3(ropeX, y + 4.9, ropeZ), 0.012, ROPE, 3);
  }
  batch.box(1.7, 0.55, 0.08, 0x6e4a2e, midX + outwardX * 0.1, y + 4.7, midZ + outwardZ * 0.1, yawAlong(ax, az, bx, bz));
  batch.box(
    1.0,
    0.08,
    0.1,
    0x8e1f2b,
    midX + outwardX * 0.12,
    y + 4.72,
    midZ + outwardZ * 0.12,
    yawAlong(ax, az, bx, bz) + 0.4,
  );
  batch.box(
    1.0,
    0.08,
    0.1,
    0x8e1f2b,
    midX + outwardX * 0.12,
    y + 4.72,
    midZ + outwardZ * 0.12,
    yawAlong(ax, az, bx, bz) - 0.4,
  );
}

function buildGateLeaves(posts: [number, number][], outwardX: number, outwardZ: number) {
  for (let leafIndex = 0; leafIndex < 2; leafIndex++) {
    const [hingeX, hingeZ] = posts[leafIndex],
      [otherPostX, otherPostZ] = posts[1 - leafIndex];
    const postGap = Math.hypot(otherPostX - hingeX, otherPostZ - hingeZ);
    const towardX = (otherPostX - hingeX) / postGap,
      towardZ = (otherPostZ - hingeZ) / postGap;
    const open = 1.25 + range(-0.1, 0.1);
    const leafDirX = towardX * Math.cos(open) - outwardX * Math.sin(open),
      leafDirZ = towardZ * Math.cos(open) - outwardZ * Math.sin(open);
    const leaf = 3.0;
    const leafYaw = yawAlong(0, 0, leafDirX, leafDirZ);
    for (let i = 0; i < 6; i++) {
      const distance = 0.45 + i * 0.5;
      const x = hingeX + leafDirX * distance,
        z = hingeZ + leafDirZ * distance;
      const height = range(3.9, 4.3),
        y = groundHeight(x, z) + 0.05;
      batch.cyl(0.2, 0.21, height, 6, pick(LOG_COLORS), x, y + height / 2, z);
      batch.cone(0.2, 0.55, 6, 0x8a6a48, x, y + height + 0.27, z);
    }
    const leafCenterX = hingeX + leafDirX * (leaf / 2 + 0.2),
      leafCenterZ = hingeZ + leafDirZ * (leaf / 2 + 0.2);
    const leafGroundY = groundHeight(leafCenterX, leafCenterZ);
    // braces on the inner face (Z of the leaf)
    const inX = -leafDirZ,
      inZ = leafDirX;
    const innerSign = inX * -outwardX + inZ * -outwardZ > 0 ? 1 : -1;
    for (const braceY of [1.0, 3.0])
      batch.box(
        leaf,
        0.2,
        0.12,
        WOOD_DARK,
        leafCenterX + inX * innerSign * 0.24,
        leafGroundY + braceY,
        leafCenterZ + inZ * innerSign * 0.24,
        leafYaw,
      );
    batch.add(
      new THREE.BoxGeometry(leaf * 1.1, 0.16, 0.1),
      WOOD_DARK,
      { x: leafCenterX + inX * innerSign * 0.26, y: leafGroundY + 2.0, z: leafCenterZ + inZ * innerSign * 0.26 },
      [0, leafYaw, 0.6],
    );
    staticBox(leafCenterX, leafGroundY + 2.1, leafCenterZ, leaf / 2, 2.1, 0.22, yawQuaternion(leafYaw));
  }
}
