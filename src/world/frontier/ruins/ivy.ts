// Ivy clumps hugging a wall face.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, pick } from '../../../core/math';
import { IVY } from './palette';

export /** Ivy: flattened leafy clumps hugging a face, with a few hanging strands. */
function ivy(x: number, y0: number, z: number, rot: number, h: number, w: number) {
  batch.add(new THREE.IcosahedronGeometry(1, 1), pick(IVY), { x, y: y0 + h / 2, z }, [0, rot, 0], {
    x: w / 2,
    y: h / 2,
    z: 0.18,
  });
  for (let i = 0; i < 3; i++) {
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const lx = range(-w / 2, w / 2);
    const px = x + lx * c,
      pz = z - lx * s;
    batch.add(
      new THREE.IcosahedronGeometry(1, 0),
      pick(IVY),
      { x: px, y: y0 + h * range(0.5, 1.05), z: pz },
      [0, rot, 0],
      { x: range(0.3, 0.6), y: range(0.4, 0.8), z: 0.14 },
    );
  }
}
