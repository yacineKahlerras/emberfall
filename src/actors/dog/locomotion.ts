// Moving the dog: jump with the player, turn toward the goal and run there with the character controller.
import * as THREE from 'three';
import { angleDelta, damp } from '../../core/math';
import { isScenery, RAPIER } from '../../core/physics';
import { heightAt } from '../../world/layout';
import type { Player } from '../player';
import type { Dog } from './dog';
import { DogIntent } from './types';

// scratch (none of it outlives the call; Rapier copies the movement objects in)
const direction = new THREE.Vector3(),
  toLook = new THREE.Vector3(),
  forward = new THREE.Vector3(),
  desired = { x: 0, y: 0, z: 0 },
  next = { x: 0, y: 0, z: 0 };

export function moveDog(dog: Dog, dt: number, intent: DogIntent, player: Player, dist: number) {
  let wantSpeed = intent.wantSpeed;
  const { goal, lookTarget } = intent;
  // jump along with the player
  if (dog.isGrounded && player.verticalVelocity > 6 && !player.isGrounded && dist < 7 && dog.state !== 'fight')
    dog.verticalSpeed = 5.5;

  // --- locomotion ---
  if (goal && wantSpeed > 0) {
    direction.copy(goal).sub(dog.pos).setY(0);
    const goalDist = direction.length();
    if (goalDist > 0.05) direction.divideScalar(goalDist);
    if (goalDist < 1.2 && dog.state === 'follow') wantSpeed *= goalDist / 1.2;
    // turn first, then accelerate along the facing (dogs arc rather than strafe)
    dog.yaw += angleDelta(dog.yaw, Math.atan2(direction.x, direction.z)) * damp(wantSpeed > 5 ? 7 : 5, dt);
  } else if (lookTarget) {
    toLook.copy(lookTarget).sub(dog.pos).setY(0);
    if (
      toLook.lengthSq() > 0.01 &&
      Math.abs(angleDelta(dog.yaw, Math.atan2(toLook.x, toLook.z))) > 1.2 &&
      dog.poseBlend.lie < 0.5
    ) {
      // shuffle round to face whoever it is watching
      dog.yaw += angleDelta(dog.yaw, Math.atan2(toLook.x, toLook.z)) * damp(2.5, dt);
      wantSpeed = 0.6;
    }
  }
  dog.speed += (wantSpeed - dog.speed) * damp(wantSpeed > dog.speed ? 3.5 : 6, dt);
  if (dog.speed < 0.02) dog.speed = 0;
  forward.set(Math.sin(dog.yaw), 0, Math.cos(dog.yaw));
  dog.velocity.copy(forward).multiplyScalar(dog.speed);
  dog.verticalSpeed -= 22 * dt;
  desired.x = dog.velocity.x * dt;
  desired.y = dog.verticalSpeed * dt;
  desired.z = dog.velocity.z * dt;
  dog.controller.computeColliderMovement(
    dog.collider,
    desired,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    isScenery,
  );
  const movement = dog.controller.computedMovement();
  dog.isGrounded = dog.controller.computedGrounded();
  if (dog.isGrounded && dog.verticalSpeed < 0) dog.verticalSpeed = -1;
  const translation = dog.rigidBody.translation();
  next.x = translation.x + movement.x;
  next.y = translation.y + movement.y;
  next.z = translation.z + movement.z;
  const floor = heightAt(next.x, next.z);
  if (next.y < floor - 1) next.y = floor + 0.36;
  dog.rigidBody.setNextKinematicTranslation(next);
  // stuck against something while following: hop around it
  const movedSpeed = Math.hypot(movement.x, movement.z) / Math.max(dt, 1e-4);
  if (wantSpeed > 3 && movedSpeed < wantSpeed * 0.2 && dog.timeInState > 0.5 && dog.isGrounded && dog.state !== 'fight')
    dog.yaw += dt * 3 * (Math.sin(dog.animTime) > 0 ? 1 : -1);
  dog.pos.set(next.x, next.y - 0.36, next.z);
}
