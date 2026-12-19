// Moving an enemy's body: walking with the character controller, teleports, and placing the model.
import { sfx } from '../../core/audio';
import { range } from '../../core/math';
import { charController } from '../../core/physics';
import { waterDepthAt } from '../../core/surface';
import { ARCANE, FROST, fx } from '../../game/fx';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import type { Enemy } from './enemy';
import { lineOfSight } from './sight';
import * as THREE from 'three';

export function moveBody(enemy: Enemy, dt: number, v: THREE.Vector3) {
  enemy.verticalSpeed -= 25 * dt;
  enemy.knockback.multiplyScalar(Math.max(0, 1 - 6 * dt));
  // enemies don't swim: stop at the edge of water too deep to wade (knockback can still shove them in)
  if (v.x !== 0 || v.z !== 0) {
    const sp = Math.hypot(v.x, v.z) || 1;
    const ahead = waterDepthAt(enemy.position.x + (v.x / sp) * 1.2, enemy.position.z + (v.z / sp) * 1.2);
    if (ahead > 1.2 && ahead > waterDepthAt(enemy.position.x, enemy.position.z)) {
      v.x = 0;
      v.z = 0;
    }
  }
  const desired = { x: (v.x + enemy.knockback.x) * dt, y: enemy.verticalSpeed * dt, z: (v.z + enemy.knockback.z) * dt };
  charController.computeColliderMovement(enemy.collider, desired);
  const mv = charController.computedMovement();
  const was = enemy.isGrounded;
  enemy.isGrounded = charController.computedGrounded();
  if (enemy.isGrounded && enemy.verticalSpeed < 0) {
    if (!was && enemy.slimeParts) enemy.slimeParts.mesh.scale.set(1.3, 0.55, 1.3); // squash on landing
    enemy.verticalSpeed = -1;
  }
  const t = enemy.physicsBody.translation();
  const next = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z };
  const ground = heightAt(next.x, next.z);
  if (next.y < ground - 2) next.y = ground + enemy.def.capsuleHalfHeight + enemy.def.radius;
  enemy.physicsBody.setNextKinematicTranslation(next);
  enemy.position.set(next.x, next.y - enemy.def.capsuleHalfHeight - enemy.def.radius, next.z);
  enemy.currentSpeed = Math.hypot(mv.x, mv.z) / Math.max(dt, 1e-4);
}

export function blinkAway(enemy: Enemy) {
  enemy.attackCooldowns.set('blink', 7);
  const from = enemy.position.clone();
  fx.burst(from.clone().setY(from.y + 1), ARCANE[0], 30, 4, 0.14);
  const away = enemy.position.clone().sub(game.player.position).setY(0).normalize();
  const a = Math.atan2(away.x, away.z) + range(-0.8, 0.8);
  const to = new THREE.Vector3(enemy.position.x + Math.sin(a) * 9, 0, enemy.position.z + Math.cos(a) * 9);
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
  const p = game.player;
  fx.burst(enemy.position.clone().setY(enemy.position.y + 1.5), FROST[2], 40, 5, 0.14);
  const back = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(5);
  const to = p.position.clone().add(back);
  if (
    to.distanceTo(enemy.home) > enemy.def.leashRange - 4 ||
    !lineOfSight(p.position.clone().setY(p.position.y + 1), to.clone().setY(heightAt(to.x, to.z) + 1))
  )
    return;
  to.y = heightAt(to.x, to.z);
  enemy.position.copy(to);
  enemy.physicsBody.setTranslation(
    { x: to.x, y: to.y + enemy.def.capsuleHalfHeight + enemy.def.radius, z: to.z },
    true,
  );
  enemy.yaw = Math.atan2(p.position.x - to.x, p.position.z - to.z);
  fx.burst(to.clone().setY(to.y + 1.5), FROST[2], 40, 5, 0.14);
  sfx.fire();
}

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
    const s = enemy.campSeat,
      e = enemy.sitAmount * enemy.sitAmount * (3 - 2 * enemy.sitAmount);
    enemy.root.position.x += (s.x + Math.sin(s.yaw) * 0.06 - enemy.position.x) * e;
    enemy.root.position.z += (s.z + Math.cos(s.yaw) * 0.06 - enemy.position.z) * e;
  }
}
