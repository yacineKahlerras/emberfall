/** Robed stone statues either side of the great window; one has lost its head. */

import * as THREE from 'three';
import { staticBox } from '../../../core/physics';
import { fenStone } from '../common';
import { CENTER_Z, EAST_WALL_X, FLOOR_Y } from './layout';
import { STATUE_STONE, STATUE_STONE_DARK, TRIM } from './palette';

// robed statues either side of the great window, one has lost its head
export function buildStatues() {
  for (const side of [-1, 1]) {
    const x = EAST_WALL_X - 1.15,
      z = CENTER_Z + side * 3.4,
      y = FLOOR_Y + 0.36;
    fenStone.box(0.95, 0.75, 0.95, TRIM, x, y + 0.375, z);
    fenStone.add(new THREE.CylinderGeometry(0.2, 0.36, 1.7, 9), STATUE_STONE, { x, y: y + 0.75 + 0.85, z });
    fenStone.add(new THREE.CylinderGeometry(0.24, 0.2, 0.22, 9), STATUE_STONE, { x, y: y + 2.5, z });
    if (side < 0) {
      fenStone.add(new THREE.SphereGeometry(0.2, 9, 7), STATUE_STONE, { x: x - 0.05, y: y + 2.78, z }, undefined, {
        x: 1,
        y: 1.15,
        z: 1,
      });
      fenStone.add(
        new THREE.SphereGeometry(0.25, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.6),
        STATUE_STONE_DARK,
        { x, y: y + 2.82, z },
        [0, 0, 0.45],
      );
    } else {
      fenStone.add(new THREE.DodecahedronGeometry(0.12, 0), STATUE_STONE, { x, y: y + 2.66, z });
      fenStone.add(
        new THREE.SphereGeometry(0.2, 9, 7),
        STATUE_STONE_DARK,
        { x: x - 1.6, y: FLOOR_Y + 0.36 + 0.19, z: z - 0.9 },
        undefined,
        { x: 1, y: 1.15, z: 1 },
      );
    }
    // hands folded in prayer
    fenStone.add(new THREE.BoxGeometry(0.22, 0.3, 0.14), STATUE_STONE, { x: x - 0.3, y: y + 2.05, z }, [
      0,
      Math.PI / 2,
      0.3,
    ]);
    staticBox(x, y + 1.3, z, 0.48, 1.3, 0.48);
  }
}
