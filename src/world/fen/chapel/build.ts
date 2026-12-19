/** Builds the Drowned Chapel, part by part, and claims its ground from trees and plants. */

import * as THREE from 'three';
import { scene } from '../../../core/engine';
import { reserve } from '../../nature';
import { addKeepOut, nearGroup } from '../common';
import { mergeParts } from '../geo';
import { swayingMaterial } from '../materials';
import { altar } from './altar';
import { NORTH_BAYS, SOUTH_BAYS } from './bays';
import { eastWall } from './east-wall';
import { foundation } from './foundation';
import { CENTER_X, CENTER_Z, EAST_WALL_X, FLOOR_Y, NORTH_WALL_Z, PLINTH, SOUTH_WALL_Z, STEPS_START_X } from './layout';
import { chapelLight } from './light';
import { clutterNave } from './nave-clutter';
import { dressNaveFloor } from './nave-floor';
import { roof, roofMossStrands } from './roof';
import { sideWall } from './side-walls';
import { surroundings } from './surroundings';
import { westFacade } from './west-facade';

export function registerChapelKeepOut() {
  addKeepOut(
    (x, z, pad) =>
      x > STEPS_START_X - 0.5 - pad &&
      x < PLINTH.x1 + 0.6 + pad &&
      z > PLINTH.z0 - 0.6 - pad &&
      z < PLINTH.z1 + 0.6 + pad,
  );
  reserve(CENTER_X, CENTER_Z, 15);
}

/** Builds the chapel. `deckEnd` is the boardwalk height where it meets the steps. */
export function buildChapel(deckEnd: number) {
  foundation(deckEnd);
  sideWall(NORTH_WALL_Z, -1, NORTH_BAYS);
  sideWall(SOUTH_WALL_Z, 1, SOUTH_BAYS);
  westFacade();
  eastWall();
  roof();
  altar();
  // the nave: floor dressing, pews, rubble
  dressNaveFloor();
  clutterNave();
  surroundings();
  if (roofMossStrands.length) {
    const moss = new THREE.Mesh(mergeParts(roofMossStrands), swayingMaterial(0.5, true, 'chapelMoss'));
    moss.castShadow = true;
    nearGroup.add(moss);
  }
  // a cold light from the great window, pulsing faintly (see updateChapel)
  chapelLight.position.set(EAST_WALL_X - 2.6, FLOOR_Y + 4.6, CENTER_Z);
  scene.add(chapelLight);
}
