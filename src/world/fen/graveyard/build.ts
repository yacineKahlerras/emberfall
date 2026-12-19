/** Builds Hollow Rest piece by piece, and runs its candles and crows each frame. */

import * as THREE from 'three';
import { reserve } from '../../nature';
import { addKeepOut, groundY } from '../common';
import { addFenTree } from '../trees';
import { buildAngel } from './angel';
import { CENTER_X, CENTER_Z, EAST_X, NORTH_Z, SOUTH_Z, WEST_X } from './bounds';
import { buildCandles, updateCandleFlames } from './candles';
import { buildCrows, placeCrows, updateCrows } from './crows';
import { buildFence, gateTops, postTops } from './fence';
import { buildGraveRows, buildPaupersGraves, chooseGraveSpots, placeAngelVigil } from './grave-rows';
import { lanternPost } from './lantern';
import { buildMausoleum } from './mausoleum';
import { buildFlagstonePath } from './path';
import { buildStones, markerPerches } from './stones';

export function registerGraveyardKeepOut() {
  addKeepOut(
    (x, z, pad) =>
      x > WEST_X - 0.8 - pad && x < EAST_X + 0.8 + pad && z > NORTH_Z - 0.8 - pad && z < SOUTH_Z + 0.8 + pad,
  );
  reserve(CENTER_X, CENTER_Z, 18);
}

// dead trees: one twisted oak inside the fence, more crowding round it outside
function plantDeadTrees() {
  addFenTree('gnarl0', WEST_X + 3.3, SOUTH_Z - 2.6, 1.55, 0.8, 0.03);
  addFenTree('gnarl3', CENTER_X + 0.3, NORTH_Z + 1.6, 1.35, 2.2, 0.05);
  addFenTree('gnarl3', WEST_X - 3.5, NORTH_Z - 2.5, 1.5, 4.1, 0.09);
  addFenTree('gnarl1', EAST_X + 3.2, SOUTH_Z + 2.6, 1.3, undefined, 0.1);
  addFenTree('gnarl2', CENTER_X - 4, SOUTH_Z + 3.4, 1.2, undefined, 0.08);
}

// crows: on the gate posts to greet you, the rest on stones, tombs and the fence
function settleCrows() {
  const center = new THREE.Vector3(CENTER_X, groundY(CENTER_X, CENTER_Z), CENTER_Z);
  placeCrows(gateTops, 2, center);
  placeCrows(
    [
      ...markerPerches,
      ...postTops.filter((top) => !gateTops.includes(top)),
      new THREE.Vector3(CENTER_X, groundY(CENTER_X, CENTER_Z) + 3.92, CENTER_Z + 0.05),
    ],
    7,
    center,
  );
}

export function buildGraveyard() {
  buildFence();
  buildFlagstonePath();
  buildAngel(CENTER_X, CENTER_Z, -Math.PI / 2);
  buildMausoleum(CENTER_X + 7.5, CENTER_Z + 8.3, Math.PI);
  plantDeadTrees();

  const { mounds, opens } = buildGraveRows();
  placeAngelVigil();
  buildPaupersGraves();
  chooseGraveSpots(opens, mounds);

  lanternPost(WEST_X + 1.6, CENTER_Z + 2.6, 0, -1);
  lanternPost(EAST_X - 1.0, CENTER_Z + 1.8, 0, -1);

  buildStones();
  buildCandles();
  settleCrows();
  buildCrows();
}

/** Candle flicker and the crows (call while the player is near the fen). */
export function updateGraveyard(time: number, dt: number, player: THREE.Vector3) {
  updateCandleFlames(time);
  updateCrows(dt, player);
}
