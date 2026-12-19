/** Scatters willows, dead oaks and stumps through the fen, each kind where it likes to grow. */

import { CHAPEL, MARSH, roadDistance } from '../../layout';
import { isFree } from '../../nature';
import { WATER_LEVEL, groundY, isBlocked, rand, randRange } from '../common';
import { addFenTree } from './planting';

/**
 * Tries up to `attempts` random spots in the fen and plants up to `count` trees with `plant`, at spots
 * that `accepts` (given x, z and the ground height) and that have `clearance` metres free around them.
 */
function tryPlace(
  count: number,
  attempts: number,
  accepts: (x: number, z: number, groundHeight: number) => boolean,
  plant: (x: number, z: number) => void,
  clearance: number,
) {
  for (let attempt = 0, planted = 0; attempt < attempts && planted < count; attempt++) {
    const angle = rand() * Math.PI * 2,
      distance = Math.sqrt(rand()) * MARSH.r * 1.08;
    const x = MARSH.x + Math.cos(angle) * distance,
      z = MARSH.z + Math.sin(angle) * distance;
    const groundHeight = groundY(x, z);
    if (
      groundHeight > WATER_LEVEL + 2.2 ||
      isBlocked(x, z, 1.5) ||
      roadDistance(x, z) < 5 ||
      Math.hypot(x - CHAPEL.x, z - CHAPEL.z) < CHAPEL.r + 6
    )
      continue;
    if (!accepts(x, z, groundHeight) || !isFree(x, z, clearance)) continue;
    plant(x, z);
    planted++;
  }
}

/** Scatter trees through the fen, keeping clear of everything already reserved (paths, chapel, graves). */
export function scatterFenTrees() {
  // willows want their feet on the banks
  tryPlace(
    8,
    900,
    (_x, _z, groundHeight) => groundHeight > WATER_LEVEL - 0.25 && groundHeight < WATER_LEVEL + 1.2,
    (x, z) => addFenTree('willow', x, z, randRange(0.95, 1.3), undefined, 0.05),
    4.5,
  );
  // gnarled dead oaks everywhere, drowned ones lean
  tryPlace(
    46,
    2000,
    () => true,
    (x, z) => {
      const isDrowned = groundY(x, z) < WATER_LEVEL - 0.2;
      addFenTree(
        (['gnarl0', 'gnarl1', 'gnarl2'] as const)[Math.floor(rand() * 3)],
        x,
        z,
        randRange(0.8, 1.35),
        undefined,
        isDrowned ? 0.16 : 0.07,
      );
    },
    2.6,
  );
  // broken stumps poking out of the pools
  tryPlace(
    34,
    1500,
    (_x, _z, groundHeight) => groundHeight < WATER_LEVEL + 0.3,
    (x, z) => addFenTree('stump', x, z, randRange(0.7, 1.3), undefined, 0.35),
    1.2,
  );
}
