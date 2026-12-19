import * as THREE from 'three';
import { scene } from '../core/engine';
import { MARSH } from './layout';
import { fenStone, farGroup, nearGroup } from './fen/common';
import { registerChapelKeepOut, buildChapel, updateChapel } from './fen/chapel';
import { registerGraveyardKeepOut, buildGraveyard, updateGraveyard } from './fen/graveyard';
import { registerWalkKeepOut, buildBoardwalks } from './fen/boardwalk';
import { scatterFenTrees, buildTreeMeshes } from './fen/trees';
import { buildPlants } from './fen/plants';
import { WATER_RADIUS, buildMist, buildWater, buildWisps, setWispPlayer } from './fen/atmos';

/**
 * Gloamfen: the black-water swamp south-east of Millbrook.
 * - Hollow Rest, the graveyard on its western shore (iron fence, headstones, open graves, a mausoleum)
 * - plank boardwalks on posts from the graveyard's back gate out to
 * - the Drowned Chapel, a roofless gothic ruin whose nave is a boss arena
 * - dead oaks, weeping willows, drowned stumps, reed beds, lily pads, murky water, mist and wisps.
 *
 * Call buildFen() once before batch.build() (and preferably before buildNature(), so the reserved
 * spots keep the meadow trees off the boardwalk), then updateFen() every frame.
 */

export { graveSpots } from './fen/graveyard';
export { chapelAltar, chapelEntrance } from './fen/chapel';

let isBuilt = false;
export function buildFen() {
  if (isBuilt) return;
  isBuilt = true;
  // claim the ground first so plants and trees keep off paths, graves and the chapel
  registerChapelKeepOut();
  registerGraveyardKeepOut();
  registerWalkKeepOut();
  const deckEnd = buildBoardwalks();
  buildChapel(deckEnd);
  buildGraveyard();
  scatterFenTrees();
  buildTreeMeshes();
  buildPlants();
  buildWater();
  buildMist();
  buildWisps();
  fenStone.build();
  scene.add(farGroup, nearGroup);
}

let time = 0;
/** Within this distance of the fen's centre the small props, plants and particles are shown and animated. */
const NEAR_DISTANCE = WATER_RADIUS + 150;
export function updateFen(dt: number, player: THREE.Vector3) {
  time += dt;
  const isNear = Math.hypot(player.x - MARSH.x, player.z - MARSH.z) < NEAR_DISTANCE;
  nearGroup.visible = isNear;
  if (!isNear) return;
  setWispPlayer(player);
  updateChapel(time);
  updateGraveyard(time, dt, player);
}
