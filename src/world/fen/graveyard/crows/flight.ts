/** A crow in the air: bursting away, circling the graveyard, gliding back to land; then steering and banking. */

import * as THREE from 'three';
import { CALM_DISTANCE, SCARE_DISTANCE, type Crow } from './crow';

// scratch vectors
const offset = new THREE.Vector3(),
  desiredVelocity = new THREE.Vector3();

/** Returns the wing beat for this frame (1 flapping, 0 gliding). */
function flee(crow: Crow, dt: number) {
  // burst up and away, then curve into a wide circle overhead
  crow.velocity.y = Math.max(crow.velocity.y - 3 * dt, 1.2);
  crow.velocity.multiplyScalar(1 + dt * 0.3).clampLength(0, 9);
  if (crow.timeInState > 2.2) {
    crow.state = 'wheel';
    crow.timeInState = 0;
  }
  return 1;
}

function wheel(crow: Crow, dt: number, player: THREE.Vector3) {
  // circle the graveyard on set wings, now and then flapping
  offset.subVectors(crow.position, crow.circleCenter).setY(0);
  const radius = offset.length() || 1;
  desiredVelocity
    .set(-offset.z * crow.circleDirection, 0, offset.x * crow.circleDirection)
    .normalize()
    .multiplyScalar(7.5);
  desiredVelocity.addScaledVector(offset, ((crow.circleRadius - radius) / radius) * 0.8);
  desiredVelocity.y = (crow.circleCenter.y + crow.altitude - crow.position.y) * 0.8;
  crow.velocity.lerp(desiredVelocity, Math.min(1, dt * 1.5));
  const flap = Math.sin(crow.timeInState * 0.9 + crow.phase) > 0.3 ? 1 : 0;
  const isCalm = Math.hypot(crow.perch.x - player.x, crow.perch.z - player.z) > CALM_DISTANCE;
  if (isCalm && crow.timeInState > 7) {
    crow.state = 'return';
    crow.timeInState = 0;
  }
  return flap;
}

function returnToPerch(crow: Crow, dt: number, player: THREE.Vector3) {
  // glide in to the perch, flare and land
  offset.subVectors(crow.perch, crow.position);
  const distance = offset.length();
  if (Math.hypot(crow.perch.x - player.x, crow.perch.z - player.z) < SCARE_DISTANCE) {
    crow.state = 'wheel';
    crow.timeInState = 0;
  }
  const speed = Math.min(7, 1 + distance * 0.9);
  crow.velocity.lerp(offset.normalize().multiplyScalar(speed), Math.min(1, dt * 2.5));
  const flap = distance < 2.5 ? 1 : 0.4;
  if (distance < 0.12) {
    crow.state = 'perch';
    crow.position.copy(crow.perch);
    crow.velocity.set(0, 0, 0);
    crow.timeInState = 0;
    crow.flapAmount = 1;
  }
  return flap;
}

/** Moves the crow and turns it to face where it is going, banking into turns and pitching with the climb. */
function steer(crow: Crow, dt: number) {
  crow.position.addScaledVector(crow.velocity, dt);
  const horizontalSpeed = Math.hypot(crow.velocity.x, crow.velocity.z);
  if (horizontalSpeed > 0.3) {
    const wantedYaw = Math.atan2(crow.velocity.x, crow.velocity.z);
    let turn = wantedYaw - crow.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    crow.yaw += turn * Math.min(1, dt * 6);
    crow.bankAngle += (THREE.MathUtils.clamp(-turn * 1.5, -0.7, 0.7) - crow.bankAngle) * Math.min(1, dt * 4);
  }
  crow.pitch +=
    (THREE.MathUtils.clamp(-Math.atan2(crow.velocity.y, Math.max(horizontalSpeed, 0.5)) * 0.6, -0.6, 0.5) -
      crow.pitch) *
    Math.min(1, dt * 5);
}

export function updateFlyingCrow(crow: Crow, dt: number, player: THREE.Vector3) {
  if (crow.timeInState < 0) return; // still on the stone, about to go
  let flap = 1;
  if (crow.state === 'flee') flap = flee(crow, dt);
  else if (crow.state === 'wheel') flap = wheel(crow, dt, player);
  else flap = returnToPerch(crow, dt, player);
  steer(crow, dt);
  crow.flapAmount = flap;
  crow.lookYaw = 0;
}
