/** Builds the main boardwalk, the broken spur and the corpse-lights along the main walk. */

import { buildCorpseLantern } from './lantern';
import { MAIN_WALK, SPUR_WALK } from './route';
import { WalkPath } from './walk-path';
import { buildWalkway } from './walkway';

/** Builds both boardwalks; returns the deck height where the main walk meets the chapel steps. */
export function buildBoardwalks() {
  const main = buildWalkway(MAIN_WALK);
  const spurPath = new WalkPath(SPUR_WALK);
  buildWalkway(SPUR_WALK, spurPath.totalLength - 4.5);
  for (const fraction of [0.42, 0.78]) {
    const point = main.path.pointAt(main.path.totalLength * fraction);
    buildCorpseLantern(
      point.x - point.tangentZ * 1.25,
      point.z + point.tangentX * 1.25,
      main.deckY(main.path.totalLength * fraction),
      point.tangentZ,
      -point.tangentX,
    );
  }
  return main.deckY(main.path.totalLength);
}
