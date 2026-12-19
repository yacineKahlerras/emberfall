// Scattered broken stones around a point.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { groundHeight } from './ground-frame';

/** Rubble: a cluster of broken stones. */
export function rubble(
  targetBatch: typeof batch,
  x: number,
  z: number,
  radius: number,
  count: number,
  colors: number[],
) {
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2,
      distance = Math.sqrt(rng()) * radius;
    const px = x + Math.cos(angle) * distance,
      pz = z + Math.sin(angle) * distance;
    const size = range(0.18, 0.5) * (1 - distance / (radius * 1.6));
    targetBatch.add(
      new THREE.DodecahedronGeometry(size, 0),
      pick(colors),
      { x: px, y: groundHeight(px, pz) + size * 0.35, z: pz },
      [rng() * 3, rng() * 3, rng() * 3],
      { x: 1, y: range(0.6, 1), z: 1 },
    );
  }
}
