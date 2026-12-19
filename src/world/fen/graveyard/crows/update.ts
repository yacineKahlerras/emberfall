/** Builds the flock's meshes and runs it every frame: the odd caw, each crow's behaviour, then the poses. */

import * as THREE from 'three';
import { sfx3d } from '../../../../core/audio';
import { rand, randRange } from '../../common';
import { crows } from './crow';
import { updateFlyingCrow } from './flight';
import { createCrowMeshes, crowMeshes, writeCrowInstances } from './meshes';
import { updatePerchedCrow } from './perched';

let secondsToNextCaw = 4; // seconds to the next call from a perched crow

export function buildCrows() {
  if (!crows.length) return;
  createCrowMeshes();
  updateCrows(0, new THREE.Vector3(0, -1e4, 0));
}

// now and then one of the perched birds calls (sfx3d drops it when too far to hear)
function maybeCaw(dt: number) {
  if ((secondsToNextCaw -= dt) <= 0) {
    secondsToNextCaw = randRange(7, 20);
    const perched = crows.filter((crow) => crow.state === 'perch');
    if (perched.length) {
      const caller = perched[Math.floor(rand() * perched.length)];
      sfx3d('caw', caller.position, rand() < 0.5 ? 1 : 2 + Math.floor(rand() * 2));
    }
  }
}

export function updateCrows(dt: number, player: THREE.Vector3) {
  if (!crowMeshes.bodies || !crowMeshes.wings) return;
  maybeCaw(dt);
  for (const crow of crows) {
    crow.timeInState += dt;
    if (crow.state === 'perch') updatePerchedCrow(crow, dt, player);
    else updateFlyingCrow(crow, dt, player);
  }
  writeCrowInstances();
}
