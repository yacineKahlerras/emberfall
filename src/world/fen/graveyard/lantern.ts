/** A hooked lantern post: a wooden pole with an iron arm and a caged, lit lantern. */

import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { addFlame } from '../../structures';
import { beamGeometry, groundY, ignoreCam } from '../common';
import { IRON } from './palette';

// ---------- hooked lantern posts ----------
export function lanternPost(x: number, z: number, dirX: number, dirZ: number) {
  const ground = groundY(x, z);
  batch.cyl(0.08, 0.1, 3.3, 6, 0x2e2620, x, ground + 1.65, z);
  const top = ground + 3.2;
  const arm = beamGeometry(
    new THREE.Vector3(x, top, z),
    new THREE.Vector3(x + dirX * 0.85, top + 0.12, z + dirZ * 0.85),
    0.05,
    0.05,
  );
  batch.add(arm.geometry, IRON, arm.position, arm.rotation);
  batch.add(
    new THREE.TorusGeometry(0.1, 0.015, 3, 8, Math.PI * 1.5),
    IRON,
    { x: x + dirX * 0.92, y: top + 0.02, z: z + dirZ * 0.92 },
    [0, Math.atan2(-dirZ, dirX), 0],
  );
  const lanternX = x + dirX * 0.8,
    lanternZ = z + dirZ * 0.8,
    lanternY = top - 0.7;
  batch.cyl(0.008, 0.008, 0.35, 3, IRON, lanternX, top - 0.12, lanternZ);
  batch.cone(0.19, 0.2, 4, IRON, lanternX, lanternY + 0.32, lanternZ);
  batch.cyl(0.04, 0.04, 0.08, 6, IRON, lanternX, lanternY + 0.45, lanternZ);
  batch.box(0.28, 0.035, 0.28, IRON, lanternX, lanternY - 0.2, lanternZ);
  for (const [cornerX, cornerZ] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    batch.box(0.025, 0.42, 0.025, IRON, lanternX + cornerX * 0.125, lanternY, lanternZ + cornerZ * 0.125);
  batch.box(0.2, 0.03, 0.2, hdrColor(0xffb35c, 1.2), lanternX, lanternY + 0.2, lanternZ, 0, true);
  addFlame(lanternX, lanternY - 0.17, lanternZ, true, 0.45);
  ignoreCam(staticBox(x, ground + 1.6, z, 0.1, 1.6, 0.1));
}
