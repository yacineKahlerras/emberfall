// Ivy clumps hugging a wall face.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, pick } from '../../../core/math';
import { IVY_COLORS } from './palette';

export /** Ivy: flattened leafy clumps hugging a face, with a few hanging strands. */
function ivy(x: number, baseY: number, z: number, rot: number, height: number, width: number) {
  batch.add(new THREE.IcosahedronGeometry(1, 1), pick(IVY_COLORS), { x, y: baseY + height / 2, z }, [0, rot, 0], {
    x: width / 2,
    y: height / 2,
    z: 0.18,
  });
  for (let i = 0; i < 3; i++) {
    const cosYaw = Math.cos(rot),
      sinYaw = Math.sin(rot);
    const lx = range(-width / 2, width / 2);
    const px = x + lx * cosYaw,
      pz = z - lx * sinYaw;
    batch.add(
      new THREE.IcosahedronGeometry(1, 0),
      pick(IVY_COLORS),
      { x: px, y: baseY + height * range(0.5, 1.05), z: pz },
      [0, rot, 0],
      { x: range(0.3, 0.6), y: range(0.4, 0.8), z: 0.14 },
    );
  }
}
