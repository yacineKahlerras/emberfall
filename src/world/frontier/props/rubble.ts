// Scattered broken stones around a point.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { groundHeight } from './ground-frame';

/** Rubble: a cluster of broken stones. */
export function rubble(b: typeof batch, x: number, z: number, r: number, n: number, colors: number[]) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2,
      d = Math.sqrt(rng()) * r;
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    const s = range(0.18, 0.5) * (1 - d / (r * 1.6));
    b.add(
      new THREE.DodecahedronGeometry(s, 0),
      pick(colors),
      { x: px, y: groundHeight(px, pz) + s * 0.35, z: pz },
      [rng() * 3, rng() * 3, rng() * 3],
      { x: 1, y: range(0.6, 1), z: 1 },
    );
  }
}
