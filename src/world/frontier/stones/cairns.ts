// Little cairns of stacked stones between the standing stones.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight } from '../props';
import { GREYS } from './palette';
import { CIRCLE_X, CIRCLE_Z, CIRCLE_RADIUS } from './site';

export function buildCairns() {
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.6;
    const cairnX = CIRCLE_X + Math.cos(angle) * (CIRCLE_RADIUS + 3.5),
      cairnZ = CIRCLE_Z + Math.sin(angle) * (CIRCLE_RADIUS + 3.5);
    let y = groundHeight(cairnX, cairnZ);
    for (let layer = 0; layer < 4; layer++) {
      const size = 0.38 - layer * 0.07;
      batch.add(
        new THREE.DodecahedronGeometry(size, 0),
        pick(GREYS),
        { x: cairnX + range(-0.05, 0.05), y: y + size * 0.6, z: cairnZ + range(-0.05, 0.05) },
        [rng() * 3, rng() * 3, 0],
        { x: 1, y: 0.65, z: 1 },
      );
      y += size * 1.05;
    }
    reserve(cairnX, cairnZ, 0.8);
  }
}
