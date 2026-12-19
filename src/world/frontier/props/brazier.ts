// An iron brazier on three legs with glowing coals.
import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { range } from '../../../core/math';
import { IRON_COLOR } from './palette';
import { groundHeight } from './ground-frame';
import { propCylinder } from './colliders';
import { cylinderBetween, vec3 } from './cylinder-between';

/** Iron brazier on three legs, coals glowing in the bowl. Returns the y of the coals. */
export function brazier(x: number, z: number, height = 1.1, baseY?: number) {
  const y = baseY ?? groundHeight(x, z);
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    cylinderBetween(
      vec3(x + Math.cos(angle) * 0.45, y - 0.05, z + Math.sin(angle) * 0.45),
      vec3(x + Math.cos(angle) * 0.2, y + height - 0.2, z + Math.sin(angle) * 0.2),
      0.04,
      IRON_COLOR,
      4,
    );
  }
  batch.cyl(0.5, 0.28, 0.36, 10, 0x3a3532, x, y + height, z);
  batch.add(new THREE.TorusGeometry(0.5, 0.04, 4, 12).rotateX(Math.PI / 2), 0x4a4540, { x, y: y + height + 0.18, z });
  batch.cyl(0.42, 0.42, 0.05, 10, hdrColor(0xff5a1a, 1.6), x, y + height + 0.13, z, true);
  for (let i = 0; i < 5; i++)
    batch.add(new THREE.DodecahedronGeometry(0.1, 0), 0x2a2220, {
      x: x + range(-0.25, 0.25),
      y: y + height + 0.17,
      z: z + range(-0.25, 0.25),
    });
  propCylinder(x, y + height / 2, z, height / 2 + 0.1, 0.45);
  return y + height + 0.15;
}
