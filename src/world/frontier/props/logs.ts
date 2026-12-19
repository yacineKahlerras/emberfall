// Cut logs: a stacked woodpile and a single log to sit on.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { rng, pick } from '../../../core/math';
import { LOG_COLORS } from './palette';
import { groundHeight, localToWorld } from './ground-frame';
import { propBox } from './colliders';

export function woodpile(x: number, z: number, rot: number, baseCount = 4) {
  const y = groundHeight(x, z);
  const toWorld = localToWorld(x, z, rot);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < baseCount - row; i++) {
      const [px, pz] = toWorld(0, (i - (baseCount - row - 1) / 2) * 0.27);
      batch.add(
        new THREE.CylinderGeometry(0.13, 0.13, 1.4, 6).rotateZ(Math.PI / 2),
        pick(LOG_COLORS),
        { x: px, y: y + 0.13 + row * 0.23, z: pz },
        [rng() * 0.2, rot, 0],
      );
      const [endX, endZ] = toWorld(0.7, (i - (baseCount - row - 1) / 2) * 0.27);
      batch.add(
        new THREE.CylinderGeometry(0.11, 0.11, 0.02, 6).rotateZ(Math.PI / 2),
        0xc49a6a,
        { x: endX, y: y + 0.13 + row * 0.23, z: endZ },
        [0, rot, 0],
      );
    }
  }
  propBox(x, y + 0.35, z, 0.7, 0.35, baseCount * 0.14, rot);
}

/** Log lying on the ground along local X (a seat). */
export function seatLog(x: number, z: number, rot: number, length = 2, radius = 0.24) {
  const y = groundHeight(x, z) + radius * 0.85;
  batch.add(
    new THREE.CylinderGeometry(radius, radius * 1.05, length, 8).rotateZ(Math.PI / 2),
    pick(LOG_COLORS),
    { x, y, z },
    [0, rot, 0],
  );
  const toWorld = localToWorld(x, z, rot);
  for (const side of [-1, 1]) {
    const [endX, endZ] = toWorld((side * length) / 2, 0);
    batch.add(
      new THREE.CylinderGeometry(radius * 0.88, radius * 0.88, 0.02, 8).rotateZ(Math.PI / 2),
      0xc49a6a,
      { x: endX, y, z: endZ },
      [0, rot, 0],
    );
  }
  propBox(x, y, z, length / 2, radius, radius, rot);
}
