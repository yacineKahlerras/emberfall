/** The flagstone path from the main gate past the angel to the back gate, and the ring of flags round the angel. */

import * as THREE from 'three';
import { fenStone, groundY, randRange, randomPick } from '../common';
import { CENTER_X, CENTER_Z, EAST_X, WEST_X } from './bounds';
import { PATH_FLAG_COLORS, RING_FLAG_COLORS } from './palette';

// flagstone path from the gate, around the angel, out to the back gate
export function buildFlagstonePath() {
  for (let x = WEST_X + 0.5; x < EAST_X - 0.2; x += randRange(0.7, 0.95)) {
    const centerZ = x > CENTER_X + 7 ? CENTER_Z - ((x - CENTER_X - 7) / 6) * 2 : CENTER_Z;
    for (const offset of [-0.45, 0.45]) {
      const z = centerZ + offset + randRange(-0.12, 0.12);
      if (Math.abs(x - CENTER_X) < 1.7 && Math.abs(z - CENTER_Z) < 1.7) continue;
      fenStone.add(
        new THREE.BoxGeometry(randRange(0.55, 0.8), 0.08, randRange(0.5, 0.75)),
        randomPick(PATH_FLAG_COLORS),
        { x, y: groundY(x, z) + 0.015, z },
        [randRange(-0.03, 0.03), randRange(-0.3, 0.3), 0],
      );
    }
  }
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2,
      x = CENTER_X + Math.cos(angle) * 1.85,
      z = CENTER_Z + Math.sin(angle) * 1.85;
    fenStone.add(
      new THREE.BoxGeometry(0.55, 0.08, 0.5),
      randomPick(RING_FLAG_COLORS),
      { x, y: groundY(x, z) + 0.015, z },
      [0, -angle, 0],
    );
  }
}
