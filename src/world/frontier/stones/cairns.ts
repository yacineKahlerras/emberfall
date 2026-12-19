// Little cairns of stacked stones between the standing stones.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight } from '../props';
import { GREYS } from './palette';
import { SX, SZ, R } from './site';

export function buildCairns() {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    const cx = SX + Math.cos(a) * (R + 3.5),
      cz = SZ + Math.sin(a) * (R + 3.5);
    let y = groundHeight(cx, cz);
    for (let k = 0; k < 4; k++) {
      const s = 0.38 - k * 0.07;
      batch.add(
        new THREE.DodecahedronGeometry(s, 0),
        pick(GREYS),
        { x: cx + range(-0.05, 0.05), y: y + s * 0.6, z: cz + range(-0.05, 0.05) },
        [rng() * 3, rng() * 3, 0],
        { x: 1, y: 0.65, z: 1 },
      );
      y += s * 1.05;
    }
    reserve(cx, cz, 0.8);
  }
}
