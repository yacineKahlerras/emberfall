// A bone-white skull (optionally horned), used on poles, the gate and the chief's throne.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { BONE, local } from '../props';

export function skull(x: number, y: number, z: number, rot: number, s = 1, horns = false) {
  const P = local(x, z, rot);
  batch.add(new THREE.IcosahedronGeometry(0.17 * s, 1), BONE, { x, y, z }, [0, rot, 0], { x: 1, y: 0.95, z: 1.1 });
  const [jx, jz] = P(0, 0.07 * s);
  batch.box(0.2 * s, 0.1 * s, 0.18 * s, 0xd8ccb0, jx, y - 0.14 * s, jz, rot);
  for (const ex of [-0.065, 0.065]) {
    const [ex2, ez2] = P(ex * s, 0.155 * s);
    batch.box(0.06 * s, 0.06 * s, 0.03 * s, 0x1a1210, ex2, y - 0.01 * s, ez2, rot);
  }
  if (horns) {
    for (const sx of [-1, 1]) {
      const [hx, hz] = P(sx * 0.2 * s, 0);
      batch.add(new THREE.ConeGeometry(0.06 * s, 0.42 * s, 5), 0xcfc2a0, { x: hx, y: y + 0.12 * s, z: hz }, [
        0,
        rot,
        -sx * 0.9,
      ]);
    }
  }
}
