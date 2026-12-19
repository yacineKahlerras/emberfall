// A bone-white skull (optionally horned), used on poles, the gate and the chief's throne.
import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { batch } from '../../../core/batch';
import { BONE } from '../props';

export function skull(x: number, y: number, z: number, rot: number, scale = 1, horns = false) {
  const toWorld = localToWorld(x, z, rot);
  batch.add(new THREE.IcosahedronGeometry(0.17 * scale, 1), BONE, { x, y, z }, [0, rot, 0], { x: 1, y: 0.95, z: 1.1 });
  const [jawX, jawZ] = toWorld(0, 0.07 * scale);
  batch.box(0.2 * scale, 0.1 * scale, 0.18 * scale, 0xd8ccb0, jawX, y - 0.14 * scale, jawZ, rot);
  for (const eyeOffset of [-0.065, 0.065]) {
    const [eyeX, eyeZ] = toWorld(eyeOffset * scale, 0.155 * scale);
    batch.box(0.06 * scale, 0.06 * scale, 0.03 * scale, 0x1a1210, eyeX, y - 0.01 * scale, eyeZ, rot);
  }
  if (horns) {
    for (const side of [-1, 1]) {
      const [hornX, hornZ] = toWorld(side * 0.2 * scale, 0);
      batch.add(
        new THREE.ConeGeometry(0.06 * scale, 0.42 * scale, 5),
        0xcfc2a0,
        { x: hornX, y: y + 0.12 * scale, z: hornZ },
        [0, rot, -side * 0.9],
      );
    }
  }
}
