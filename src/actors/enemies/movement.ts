// Moving an enemy's body: walking with the character controller, teleports, and placing the model.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { range } from '../../core/math';
import { characterController } from '../../core/physics';
import { waterDepthAt } from '../../core/surface';
import { ARCANE, FROST, fx } from '../../game/fx';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import type { Enemy } from './enemy';
import { lineOfSight } from './sight';

// scratch for the controller calls (Rapier copies them in)
const desired = { x: 0, y: 0, z: 0 },
  next = { x: 0, y: 0, z: 0 };

/** Walk with the character controller (gravity, knockback, slopes), stopping at deep water. `velocity` is flat. */
export function moveBody(enemy: Enemy, dt: number, velocity: THREE.Vector3) {
  enemy.verticalSpeed -= 25 * dt;
  enemy.knockback.multiplyScalar(Math.max(0, 1 - 6 * dt));
  // enemies don't swim: stop at the edge of water too deep to wade (knockback can still shove them in)
  if (velocity.x !== 0 || velocity.z !== 0) {
    const speed = Math.hypot(velocity.x, velocity.z) || 1;
    const depthAhead = waterDepthAt(
      enemy.position.x + (velocity.x / speed) * 1.2,
      enemy.position.z + (velocity.z / speed) * 1.2,
    );
    if (depthAhead > 1.2 && depthAhead > waterDepthAt(enemy.position.x, enemy.position.z)) {
      velocity.x = 0;
      velocity.z = 0;
    }
  }
  desired.x = (velocity.x + enemy.knockback.x) * dt;
  desired.y = enemy.verticalSpeed * dt;
  desired.z = (velocity.z + enemy.knockback.z) * dt;
  characterController.computeColliderMovement(enemy.collider, desired);
  const movement = characterController.computedMovement();
  const wasGrounded = enemy.isGrounded;
  enemy.isGrounded = characterController.computedGrounded();
  if (enemy.isGrounded && enemy.verticalSpeed < 0) {
    if (!wasGrounded && enemy.slimeParts) enemy.slimeParts.mesh.scale.set(1.3, 0.55, 1.3); // squash on landing
    enemy.verticalSpeed = -1;
  }
  const current = enemy.physicsBody.translation();
  next.x = current.x + movement.x;
  next.y = current.y + movement.y;
  next.z = current.z + movement.z;
  const ground = heightAt(next.x, next.z);
  if (next.y < ground - 2) next.y = ground + enemy.def.capsuleHalfHeight + enemy.def.radius;
  enemy.physicsBody.setNextKinematicTranslation(next);
  enemy.position.set(next.x, next.y - enemy.def.capsuleHalfHeight - enemy.def.radius, next.z);
  enemy.currentSpeed = Math.hypot(movement.x, movement.z) / Math.max(dt, 1e-4);
}

/** Mages: vanish in a puff and reappear 9 m further from the player (if the spot is in sight). */
export function blinkAway(enemy: Enemy) {
  enemy.attackCooldowns.set('blink', 7);
  const from = enemy.position.clone();
  fx.burst(from.clone().setY(from.y + 1), ARCANE[0], 30, 4, 0.14);
  const away = enemy.position.clone().sub(game.player.position).setY(0).normalize();
  const angle = Math.atan2(away.x, away.z) + range(-0.8, 0.8);
  const to = new THREE.Vector3(enemy.position.x + Math.sin(angle) * 9, 0, enemy.position.z + Math.cos(angle) * 9);
  to.y = heightAt(to.x, to.z);
  if (!lineOfSight(from.clone().setY(from.y + 1), to.clone().setY(to.y + 1))) return;
  enemy.position.copy(to);
  enemy.physicsBody.setTranslation(
    { x: to.x, y: to.y + enemy.def.capsuleHalfHeight + enemy.def.radius, z: to.z },
    true,
  );
  fx.burst(to.clone().setY(to.y + 1), ARCANE[0], 30, 4, 0.14);
  sfx.fire();
}

/** The Hollow King vanishes and reappears behind the player. */
export function blinkBehind(enemy: Enemy) {
  const player = game.player;
  fx.burst(enemy.position.clone().setY(enemy.position.y + 1.5), FROST[2], 40, 5, 0.14);
  const behindPlayer = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).multiplyScalar(5);
  const to = player.position.clone().add(behindPlayer);
  if (
    to.distanceTo(enemy.home) > enemy.def.leashRange - 4 ||
    !lineOfSight(player.position.clone().setY(player.position.y + 1), to.clone().setY(heightAt(to.x, to.z) + 1))
  )
    return;
  to.y = heightAt(to.x, to.z);
  enemy.position.copy(to);
  enemy.physicsBody.setTranslation(
    { x: to.x, y: to.y + enemy.def.capsuleHalfHeight + enemy.def.radius, z: to.z },
    true,
  );
  enemy.yaw = Math.atan2(player.position.x - to.x, player.position.z - to.z);
  fx.burst(to.clone().setY(to.y + 1.5), FROST[2], 40, 5, 0.14);
  sfx.fire();
}

/** Place the visible model where the body is (sunk while rising from a grave, slid onto a camp seat). */
export function syncModelToBody(enemy: Enemy) {
  enemy.root.position.set(
    enemy.position.x,
    enemy.state === 'dead' ? enemy.root.position.y : enemy.position.y,
    enemy.position.z,
  );
  if (enemy.state !== 'dead') enemy.root.position.y = enemy.position.y - (1 - enemy.riseProgress) * 1.7;
  enemy.root.rotation.y = enemy.yaw;
  // seated at camp: the body slides back from where it stands onto the log
  if (enemy.campSeat && enemy.sitAmount > 0) {
    const seat = enemy.campSeat,
      slide = enemy.sitAmount * enemy.sitAmount * (3 - 2 * enemy.sitAmount); // smoothstep
    enemy.root.position.x += (seat.x + Math.sin(seat.yaw) * 0.06 - enemy.position.x) * slide;
    enemy.root.position.z += (seat.z + Math.cos(seat.yaw) * 0.06 - enemy.position.z) * slide;
  }
}
