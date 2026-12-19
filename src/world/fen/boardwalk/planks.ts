/** The deck planks of a walkway: a few missing, a few short, loose and tilting past the break. */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { rand, randRange, randomPick } from '../common';
import type { Deck } from './deck';
import { IRON_COLOR, PLANK_COLORS } from './palette';
import { WALK_WIDTH } from './route';

export function layPlanks({ path, deckY, breakDistance, sag }: Deck) {
  for (let distance = 0.18; distance < path.totalLength - 0.1; distance += 0.33) {
    const point = path.pointAt(distance);
    const isNearEnds = distance < 1 || distance > path.totalLength - 1;
    const pastBreak = distance - breakDistance;
    if (!isNearEnds && rand() < (pastBreak > 0 ? 0.25 + pastBreak * 0.12 : 0.045)) continue;
    const y = deckY(distance) - 0.035 - sag(distance) + randRange(-0.008, 0.008);
    const yaw = Math.atan2(-point.tangentZ, point.tangentX);
    const isShort = !isNearEnds && rand() < 0.08;
    const length = isShort ? randRange(1.1, 1.4) : randRange(1.85, 2.08);
    const offset = isShort ? ((rand() < 0.5 ? -1 : 1) * (WALK_WIDTH - length)) / 2 : randRange(-0.05, 0.05);
    const normalX = -point.tangentZ,
      normalZ = point.tangentX;
    const roll = pastBreak > 0 ? randRange(-0.25, 0.25) * Math.min(1, pastBreak) : randRange(-0.012, 0.012);
    batch.add(
      new THREE.BoxGeometry(randRange(0.26, 0.31), 0.07, length),
      randomPick(PLANK_COLORS),
      { x: point.x + normalX * offset, y, z: point.z + normalZ * offset },
      [roll, yaw + randRange(-0.045, 0.045), pastBreak > 0 ? randRange(-0.15, 0.15) : 0],
    );
    // the odd iron nail head
    if (rand() < 0.3)
      batch.box(
        0.04,
        0.02,
        0.04,
        IRON_COLOR,
        point.x + normalX * (offset + length / 2 - 0.12),
        y + 0.04,
        point.z + normalZ * (offset + length / 2 - 0.12),
      );
  }
}
