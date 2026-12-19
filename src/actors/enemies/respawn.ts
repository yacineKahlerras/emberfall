// Coming back after death (once the player is far away), and leaving the world for good.
import { scene } from '../../core/engine';
import { RAPIER, world } from '../../core/physics';
import { fx } from '../../game/fx';
import { game } from '../../game/state';
import { leaveSeat } from './camp/activities';
import type { Enemy } from './enemy';
import * as THREE from 'three';

/** Fallen enemies come back after this long, and only while the player is far from their post. */
const RESPAWN_AFTER = 600;
const RESPAWN_MIN_PLAYER_DISTANCE = 80;

export function isReadyToRespawn(enemy: Enemy) {
  if (!enemy.def.respawn || enemy.timeDead < 5) return false;
  if (enemy.timeDead < RESPAWN_AFTER && !enemy.isResetPending) return false;
  return enemy.home.distanceTo(game.player.position) > RESPAWN_MIN_PLAYER_DISTANCE;
}

export function respawn(enemy: Enemy) {
  enemy.isResetPending = false;
  if (enemy.patrolRoute) {
    enemy.home.copy(enemy.spawnPosition);
    enemy.patrolIndex = 0;
  }
  enemy.hp = enemy.maxHp;
  enemy.position.copy(enemy.home);
  enemy.collider = world.createCollider(
    RAPIER.ColliderDesc.capsule(enemy.def.capsuleHalfHeight, enemy.def.radius),
    enemy.physicsBody,
  );
  enemy.physicsBody.setTranslation(
    { x: enemy.home.x, y: enemy.home.y + enemy.def.capsuleHalfHeight + enemy.def.radius, z: enemy.home.z },
    true,
  );
  enemy.root.visible = true;
  enemy.root.rotation.set(0, 0, 0);
  enemy.root.scale.set(1, 1, 1);
  enemy.recoilSquash = enemy.recoilVelocity = 0;
  enemy.chipFraction = 1;
  enemy.isDissolving = false;
  enemy.knockback.set(0, 0, 0);
  leaveSeat(enemy);
  enemy.campActivity = null;
  enemy.sitAmount = 0;
  enemy.rouseLevel = 0;
  enemy.setState(enemy.isBuried ? 'dormant' : 'idle');
  fx.burst(enemy.position.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Color(1.5, 1.5, 3), 20, 3, 0.1);
}

export function removeFromWorld(enemy: Enemy) {
  scene.remove(enemy.root, enemy.healthBar);
  const i = game.enemies.indexOf(enemy);
  if (i >= 0) game.enemies.splice(i, 1);
  const j = game.targets.indexOf(enemy);
  if (j >= 0) game.targets.splice(j, 1);
}
