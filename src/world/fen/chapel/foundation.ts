/** The plinth the chapel stands on, and the steps from the boardwalk up to its porch. */

import { staticBox } from '../../../core/physics';
import { WATER_LEVEL, fenStone, groundY, randomPick } from '../common';
import { CENTER_Z, FLOOR_Y, LOWEST_GROUND, PLINTH, STEPS_START_X } from './layout';
import { TRIM } from './palette';

const STEP_COLORS = [0x7a776f, 0x726f68];

// ---------- plinth, porch, steps ----------
function buildPlinth() {
  const bottom = LOWEST_GROUND - 0.5;
  const height = FLOOR_Y - bottom;
  const centerX = (PLINTH.x0 + PLINTH.x1) / 2,
    centerZ = (PLINTH.z0 + PLINTH.z1) / 2,
    lengthX = PLINTH.x1 - PLINTH.x0,
    lengthZ = PLINTH.z1 - PLINTH.z0;
  fenStone.box(lengthX, height, lengthZ, 0x6e6c66, centerX, bottom + height / 2, centerZ);
  fenStone.box(lengthX + 0.3, 0.22, lengthZ + 0.3, TRIM, centerX, FLOOR_Y - 0.13, centerZ); // a projecting top course
  fenStone.box(lengthX + 0.08, 0.45, lengthZ + 0.08, 0x46503c, centerX, WATER_LEVEL + 0.05, centerZ); // slime at the waterline
  staticBox(centerX, bottom + height / 2, centerZ, lengthX / 2, height / 2, lengthZ / 2);
}

// steps from the boardwalk up to the porch, between low cheek walls
function buildSteps(deckEnd: number) {
  const rise = FLOOR_Y - deckEnd;
  const stepCount = Math.max(2, Math.ceil(rise / 0.19));
  const tread = (PLINTH.x0 - STEPS_START_X) / stepCount;
  for (let i = 0; i < stepCount; i++) {
    const top = deckEnd + (rise * (i + 1)) / stepCount;
    const x = STEPS_START_X + tread * (i + 0.5);
    const bottom = Math.min(groundY(x, CENTER_Z), WATER_LEVEL) - 0.5;
    fenStone.box(tread + 0.04, top - bottom, 3.6, randomPick(STEP_COLORS), x, (top + bottom) / 2, CENTER_Z);
    staticBox(x, (top + bottom) / 2, CENTER_Z, tread / 2, (top - bottom) / 2, 1.8);
  }
  for (const offsetZ of [-2.05, 2.05]) {
    const bottom = Math.min(groundY(STEPS_START_X, CENTER_Z + offsetZ), WATER_LEVEL) - 0.5;
    const top = FLOOR_Y + 0.45;
    fenStone.box(
      PLINTH.x0 - STEPS_START_X + 0.2,
      top - bottom,
      0.5,
      TRIM,
      (STEPS_START_X + PLINTH.x0) / 2 - 0.1,
      (top + bottom) / 2,
      CENTER_Z + offsetZ,
    );
    staticBox(
      (STEPS_START_X + PLINTH.x0) / 2,
      (top + bottom) / 2,
      CENTER_Z + offsetZ,
      (PLINTH.x0 - STEPS_START_X) / 2,
      (top - bottom) / 2,
      0.25,
    );
  }
}

/** `deckEnd` is the boardwalk's height where it meets the steps. */
export function foundation(deckEnd: number) {
  buildPlinth();
  buildSteps(deckEnd);
}
