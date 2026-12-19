// An A-frame canvas tent with rolled-back flaps, guy ropes, patches and a bedroll.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, pick } from '../../../core/math';
import { reserve } from '../../nature';
import {
  WOOD_DARK,
  ROPE,
  localToWorld,
  groundHeight,
  lowestGroundUnder,
  vec3,
  cylinderBetween,
  propBox,
} from '../props';
import { TENT_CANVAS_COLORS, TENTS } from './layout';
import { campPoint, yawToFire, GATE_ANGLE } from './camp-frame';

/** A-frame canvas tent; the opening at local +Z. */
function tent(x: number, z: number, rot: number, length: number, width: number, height: number, color: number) {
  const y = lowestGroundUnder(x, z, Math.max(length, width) / 2) - 0.05;
  const toWorld = localToWorld(x, z, rot);
  batch.roof(length, width, height, color, x, y, z, rot + Math.PI / 2);
  const dark = new THREE.Color(color).multiplyScalar(0.55);
  // dark opening and rolled-back flaps
  const [openingX, openingZ] = toWorld(0, length / 2 + 0.02);
  batch.roof(0.05, width * 0.5, height * 0.66, 0x1e1712, openingX, y, openingZ, rot + Math.PI / 2);
  for (const side of [-1, 1]) {
    const [ax, az] = toWorld(side * width * 0.27, length / 2 + 0.07),
      [bx, bz] = toWorld(side * width * 0.1, length / 2 + 0.07);
    cylinderBetween(vec3(ax, y + 0.05, az), vec3(bx, y + height * 0.72, bz), 0.07, dark, 5);
  }
  // poles, ridge, guy ropes and stakes
  for (const endSign of [-1, 1]) {
    const [px, pz] = toWorld(0, endSign * (length / 2 + 0.06));
    batch.cyl(0.05, 0.06, height + 0.3, 5, WOOD_DARK, px, y + (height + 0.3) / 2, pz);
    const [stakeX, stakeZ] = toWorld(0, endSign * (length / 2 + 1.15));
    cylinderBetween(
      vec3(px, y + height + 0.05, pz),
      vec3(stakeX, groundHeight(stakeX, stakeZ) + 0.12, stakeZ),
      0.012,
      ROPE,
      3,
    );
    batch.box(0.06, 0.32, 0.06, WOOD_DARK, stakeX, groundHeight(stakeX, stakeZ) + 0.1, stakeZ);
    for (const side of [-1, 1]) {
      const [pegX, pegZ] = toWorld(side * (width / 2 + 0.15), endSign * (length / 2 - 0.2));
      batch.box(0.05, 0.25, 0.05, WOOD_DARK, pegX, groundHeight(pegX, pegZ) + 0.08, pegZ);
    }
  }
  {
    const [ridgeStart, ridgeEnd] = [toWorld(0, -length / 2 - 0.3), toWorld(0, length / 2 + 0.3)];
    cylinderBetween(
      vec3(ridgeStart[0], y + height + 0.02, ridgeStart[1]),
      vec3(ridgeEnd[0], y + height + 0.02, ridgeEnd[1]),
      0.05,
      WOOD_DARK,
      5,
    );
  }
  // sewn-on patches on the slopes
  const slopeAngle = Math.atan2(height, width / 2),
    slopeLength = Math.hypot(height, width / 2);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const lz = range(-length / 3, length / 3);
    const slopeFraction = range(0.3, 0.6);
    const lx = side * (width / 2) * (1 - slopeFraction) + side * (height / slopeLength) * 0.025,
      ly = height * slopeFraction + (width / 2 / slopeLength) * 0.025;
    const [px, pz] = toWorld(lx, lz);
    batch.add(
      new THREE.BoxGeometry(range(0.4, 0.6), 0.02, range(0.4, 0.7)),
      pick([0x9a8466, 0x5a4a3a, 0xa86a4a]),
      { x: px, y: y + ly, z: pz },
      [0, rot, -side * slopeAngle],
    );
  }
  // bedroll peeking out of the opening
  const [bedrollX, bedrollZ] = toWorld(0.2, length / 2 - 0.5);
  batch.add(
    new THREE.CylinderGeometry(0.18, 0.18, 0.9, 8).rotateZ(Math.PI / 2),
    pick([0x6a5a8a, 0x5a6a4a, 0x8a5a3a]),
    { x: bedrollX, y: y + 0.18, z: bedrollZ },
    [0, rot, 0],
  );
  propBox(x, y + height * 0.45, z, width * 0.36, height * 0.45, length / 2, rot);
  reserve(x, z, Math.max(length, width) * 0.6 + 0.8);
}

/** Pitch the ring of tents around the fire. */
export function placeTents() {
  const tents = TENTS;
  tents.forEach(([angleOffset, distance, length, width, height], i) => {
    const [tentX, tentZ] = campPoint(GATE_ANGLE + angleOffset, distance);
    tent(
      tentX,
      tentZ,
      yawToFire(tentX, tentZ) + range(-0.15, 0.15),
      length,
      width,
      height,
      TENT_CANVAS_COLORS[i % TENT_CANVAS_COLORS.length],
    );
  });
}
