/** Bunches of wilted flowers laid on graves by someone who still remembers. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { groundY, rand, randRange, randomPick } from '../common';

const FLOWER_HEAD_COLORS = [0x6a2a32, 0x4e2a48, 0x7a6a3a, 0x8a5a4a, 0x5a3a52];
const RIBBON_COLORS = [0x5a2a2a, 0x7a7060, 0x3a3050];

/** A bunch of wilted flowers laid down at (x, z), stems pointing along yaw. */
export function placeWiltedBunch(x: number, z: number, yaw: number, y?: number) {
  const ground = y ?? groundY(x, z);
  const headColor = randomPick(FLOWER_HEAD_COLORS);
  for (let i = 0; i < 6; i++) {
    // stems laid together, splaying at the flower end; heads droop over the tips
    const spread = randRange(-0.35, 0.35),
      length = randRange(0.32, 0.46);
    const angle = yaw + spread * 0.5;
    const [stemX, stemZ] = [x + Math.sin(angle) * length * 0.5, z + Math.cos(angle) * length * 0.5];
    batch.add(
      new THREE.CylinderGeometry(0.007, 0.009, length, 3),
      i % 2 ? 0x56532e : 0x4a4a28,
      { x: stemX, y: ground + 0.025, z: stemZ },
      [Math.PI / 2, angle, 0],
    );
    const headX = x + Math.sin(angle) * length,
      headZ = z + Math.cos(angle) * length;
    batch.add(
      new THREE.ConeGeometry(0.035, 0.06, 5),
      i === 0 ? 0x7a6a4a : headColor,
      { x: headX, y: ground + 0.04, z: headZ },
      [Math.PI / 2 + randRange(0.3, 0.9), angle, randRange(-0.4, 0.4)],
    );
    // a couple of fallen petals
    if (i < 2)
      batch.add(
        new THREE.CircleGeometry(0.018, 4),
        headColor,
        { x: headX + randRange(-0.12, 0.12), y: ground + 0.012, z: headZ + randRange(-0.12, 0.12) },
        [-Math.PI / 2, rand() * 3, 0],
      );
  }
  // a faded ribbon round the stems
  batch.add(
    new THREE.TorusGeometry(0.03, 0.009, 3, 8),
    randomPick(RIBBON_COLORS),
    { x: x + Math.sin(yaw) * 0.12, y: ground + 0.03, z: z + Math.cos(yaw) * 0.12 },
    [0, yaw, 0],
  );
}
