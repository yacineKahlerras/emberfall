/** A perched crow: preening and looking about, until the player comes too close and the murder takes off. */

import * as THREE from 'three';
import { sfx3d } from '../../../../core/audio';
import { rand, randRange } from '../../common';
import { SCARE_DISTANCE, crows, type Crow } from './crow';

const awayFromPlayer = new THREE.Vector3();

/** Sends a crow up and away from the player. */
export function scare(crow: Crow, player: THREE.Vector3) {
  if (crow.state === 'flee') return;
  crow.state = 'flee';
  crow.timeInState = 0;
  awayFromPlayer.subVectors(crow.position, player).setY(0);
  if (awayFromPlayer.lengthSq() < 1e-3) awayFromPlayer.set(rand() - 0.5, 0, rand() - 0.5);
  awayFromPlayer.normalize();
  crow.velocity.set(awayFromPlayer.x * randRange(3, 4.5), randRange(4.5, 6), awayFromPlayer.z * randRange(3, 4.5));
}

export function updatePerchedCrow(crow: Crow, dt: number, player: THREE.Vector3) {
  const distanceToPlayer = Math.hypot(crow.position.x - player.x, crow.position.z - player.z);
  if (distanceToPlayer < SCARE_DISTANCE && Math.abs(player.y - crow.position.y) < 6) {
    scare(crow, player);
    // the rest of the murder goes up with it, a beat later
    let flushedCount = 1;
    for (const other of crows)
      if (other !== crow && other.state === 'perch' && other.position.distanceTo(crow.position) < 9) {
        scare(other, player);
        other.timeInState = -randRange(0.05, 0.4);
        flushedCount++;
      }
    sfx3d('crowFlush', crow.position, flushedCount); // one burst of wings and alarm calls for the lot
    return;
  }
  // look about, peck, the odd hop round on the spot
  if ((crow.lookTimer -= dt) < 0) {
    crow.lookTimer = randRange(0.6, 2.8);
    crow.lookYaw = randRange(-1.2, 1.2);
    if (rand() < 0.25) crow.hopProgress = 1;
  }
  crow.hopProgress = Math.max(0, crow.hopProgress - dt * 4);
  if (crow.hopProgress > 0) crow.yaw += dt * 3 * Math.sign(crow.lookYaw || 1);
  crow.position.copy(crow.perch).setY(crow.perch.y + Math.sin(crow.hopProgress * Math.PI) * 0.06);
  crow.pitch = Math.max(0, Math.sin(crow.timeInState * 0.9 + crow.phase)) ** 8 * 0.6; // a peck now and then
  crow.flapAmount = Math.max(0, crow.flapAmount - dt * 3);
  crow.bankAngle = 0;
}
