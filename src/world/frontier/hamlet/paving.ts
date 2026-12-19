// Worn flagstones: the ring around the shrine circle and the paths out to the roads.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { groundHeight } from '../props';
import { PATHS } from './layout';
import { cx, cz } from './frame';

/** Flat flagstones laid on the ground. */
function flagstone(x: number, z: number, r: number) {
  batch.add(
    new THREE.CylinderGeometry(r, r * 1.04, 0.12, 7),
    pick([0x9a9184, 0x8d867b, 0xa39a8c, 0x948c7e]),
    { x, y: groundHeight(x, z) + 0.025, z },
    [0, rng() * 6, 0],
    { x: 1, y: 1, z: range(0.7, 1) },
  );
}

export function layShrineRing() {
  for (let r = 5.4; r < 7.2; r += 0.85) {
    const n = Math.floor((Math.PI * 2 * r) / 0.95);
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.3) / n) * Math.PI * 2;
      flagstone(cx + Math.cos(a) * r, cz + Math.sin(a) * r, range(0.34, 0.44));
    }
  }
}

export function layPaths() {
  const paths = PATHS;
  for (const [ax, az, bx, bz] of paths) {
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0.6; d < len - 7.6; d += 0.9) {
      const t = d / len,
        px = ax + (bx - ax) * t,
        pz = az + (bz - az) * t;
      const nx = -(bz - az) / len,
        nz = (bx - ax) / len;
      for (const o of [-0.85, 0, 0.85])
        if (rng() < 0.8)
          flagstone(px + nx * (o + range(-0.15, 0.15)), pz + nz * (o + range(-0.15, 0.15)), range(0.3, 0.42));
    }
  }
}
