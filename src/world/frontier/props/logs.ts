// Cut logs: a stacked woodpile and a single log to sit on.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { rng, pick } from '../../../core/math';
import { LOGS } from './palette';
import { groundHeight, local } from './ground-frame';
import { propBox } from './colliders';

export function woodpile(x: number, z: number, rot: number, n = 4) {
  const y = groundHeight(x, z);
  const P = local(x, z, rot);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < n - row; i++) {
      const [px, pz] = P(0, (i - (n - row - 1) / 2) * 0.27);
      batch.add(
        new THREE.CylinderGeometry(0.13, 0.13, 1.4, 6).rotateZ(Math.PI / 2),
        pick(LOGS),
        { x: px, y: y + 0.13 + row * 0.23, z: pz },
        [rng() * 0.2, rot, 0],
      );
      const [ex, ez] = P(0.7, (i - (n - row - 1) / 2) * 0.27);
      batch.add(
        new THREE.CylinderGeometry(0.11, 0.11, 0.02, 6).rotateZ(Math.PI / 2),
        0xc49a6a,
        { x: ex, y: y + 0.13 + row * 0.23, z: ez },
        [0, rot, 0],
      );
    }
  }
  propBox(x, y + 0.35, z, 0.7, 0.35, n * 0.14, rot);
}

/** Log lying on the ground along local X (a seat). */
export function seatLog(x: number, z: number, rot: number, len = 2, r = 0.24) {
  const y = groundHeight(x, z) + r * 0.85;
  batch.add(new THREE.CylinderGeometry(r, r * 1.05, len, 8).rotateZ(Math.PI / 2), pick(LOGS), { x, y, z }, [0, rot, 0]);
  const P = local(x, z, rot);
  for (const sx of [-1, 1]) {
    const [ex, ez] = P((sx * len) / 2, 0);
    batch.add(
      new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.02, 8).rotateZ(Math.PI / 2),
      0xc49a6a,
      { x: ex, y, z: ez },
      [0, rot, 0],
    );
  }
  propBox(x, y, z, len / 2, r, r, rot);
}
