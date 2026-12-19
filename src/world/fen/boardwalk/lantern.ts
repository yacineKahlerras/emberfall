/** Corpse-light: a rusted cage lantern on a crooked pole beside the boardwalk. */

import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { beamGeometry, groundY, ignoreCam, randRange } from '../common';
import { IRON_COLOR, POST_COLOR } from './palette';

/** Corpse-light: a rusted cage lantern on a crooked pole, glowing a cold, faint cyan. */
export function buildCorpseLantern(x: number, z: number, deckHeight: number, dirX: number, dirZ: number) {
  const ground = groundY(x, z);
  const top = deckHeight + 2.6;
  batch.add(
    new THREE.CylinderGeometry(0.07, 0.1, top - ground + 0.4, 6),
    POST_COLOR,
    { x, y: (top + ground - 0.4) / 2, z },
    [randRange(-0.04, 0.04), 0, randRange(-0.04, 0.04)],
  );
  const arm = beamGeometry(
    new THREE.Vector3(x, top - 0.1, z),
    new THREE.Vector3(x + dirX * 0.75, top + 0.05, z + dirZ * 0.75),
    0.06,
    0.06,
  );
  batch.add(arm.geometry, POST_COLOR, arm.position, arm.rotation);
  const lanternX = x + dirX * 0.7,
    lanternZ = z + dirZ * 0.7,
    lanternY = top - 0.55;
  batch.cyl(0.006, 0.006, 0.3, 3, IRON_COLOR, lanternX, top - 0.12, lanternZ);
  batch.cone(0.17, 0.16, 4, IRON_COLOR, lanternX, lanternY + 0.27, lanternZ);
  batch.box(0.26, 0.03, 0.26, IRON_COLOR, lanternX, lanternY - 0.18, lanternZ);
  for (const [cornerX, cornerZ] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    batch.box(0.025, 0.36, 0.025, IRON_COLOR, lanternX + cornerX * 0.11, lanternY, lanternZ + cornerZ * 0.11);
  batch.box(0.15, 0.22, 0.15, hdrColor(0x6fe8d8, 1.6), lanternX, lanternY - 0.02, lanternZ, 0, true);
  ignoreCam(staticCylinder(x, ground + 1.5, z, 1.5, 0.12));
}
