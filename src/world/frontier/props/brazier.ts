// An iron brazier on three legs with glowing coals.
import * as THREE from 'three';
import { batch, hdr } from '../../../core/batch';
import { range } from '../../../core/math';
import { IRON } from './palette';
import { groundHeight } from './ground-frame';
import { propCyl } from './colliders';
import { cylinderBetween, vec3 } from './cylinder-between';

/** Iron brazier on three legs, coals glowing in the bowl. Returns the y of the coals. */
export function brazier(x: number, z: number, h = 1.1, y0?: number) {
  const y = y0 ?? groundHeight(x, z);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    cylinderBetween(
      vec3(x + Math.cos(a) * 0.45, y - 0.05, z + Math.sin(a) * 0.45),
      vec3(x + Math.cos(a) * 0.2, y + h - 0.2, z + Math.sin(a) * 0.2),
      0.04,
      IRON,
      4,
    );
  }
  batch.cyl(0.5, 0.28, 0.36, 10, 0x3a3532, x, y + h, z);
  batch.add(new THREE.TorusGeometry(0.5, 0.04, 4, 12).rotateX(Math.PI / 2), 0x4a4540, { x, y: y + h + 0.18, z });
  batch.cyl(0.42, 0.42, 0.05, 10, hdr(0xff5a1a, 1.6), x, y + h + 0.13, z, true);
  for (let i = 0; i < 5; i++)
    batch.add(new THREE.DodecahedronGeometry(0.1, 0), 0x2a2220, {
      x: x + range(-0.25, 0.25),
      y: y + h + 0.17,
      z: z + range(-0.25, 0.25),
    });
  propCyl(x, y + h / 2, z, h / 2 + 0.1, 0.45);
  return y + h + 0.15;
}
