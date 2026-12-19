// Worn flagstones: the ring around the shrine circle and the paths out to the roads.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { groundHeight } from '../props';
import { PATHS } from './layout';
import { YARD_X, YARD_Z } from './frame';

/** Flat flagstones laid on the ground. */
function flagstone(x: number, z: number, radius: number) {
  batch.add(
    new THREE.CylinderGeometry(radius, radius * 1.04, 0.12, 7),
    pick([0x9a9184, 0x8d867b, 0xa39a8c, 0x948c7e]),
    { x, y: groundHeight(x, z) + 0.025, z },
    [0, rng() * 6, 0],
    { x: 1, y: 1, z: range(0.7, 1) },
  );
}

export function layShrineRing() {
  for (let ringRadius = 5.4; ringRadius < 7.2; ringRadius += 0.85) {
    const stoneCount = Math.floor((Math.PI * 2 * ringRadius) / 0.95);
    for (let i = 0; i < stoneCount; i++) {
      const angle = ((i + rng() * 0.3) / stoneCount) * Math.PI * 2;
      flagstone(YARD_X + Math.cos(angle) * ringRadius, YARD_Z + Math.sin(angle) * ringRadius, range(0.34, 0.44));
    }
  }
}

export function layPaths() {
  const paths = PATHS;
  for (const [ax, az, bx, bz] of paths) {
    const pathLength = Math.hypot(bx - ax, bz - az);
    for (let distance = 0.6; distance < pathLength - 7.6; distance += 0.9) {
      const progress = distance / pathLength,
        px = ax + (bx - ax) * progress,
        pz = az + (bz - az) * progress;
      const sideX = -(bz - az) / pathLength,
        sideZ = (bx - ax) / pathLength;
      for (const offset of [-0.85, 0, 0.85])
        if (rng() < 0.8)
          flagstone(
            px + sideX * (offset + range(-0.15, 0.15)),
            pz + sideZ * (offset + range(-0.15, 0.15)),
            range(0.3, 0.42),
          );
    }
  }
}
