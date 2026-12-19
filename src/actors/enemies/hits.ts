// How an attack reaches the player: melee arcs, ground blasts, and where a swing or throw comes from.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { clamp } from '../../core/math';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import type { Enemy } from './enemy';

/**
 * A melee blow: hits the player if within `reach` (plus the enemy's radius) and within `arc` radians of
 * where the enemy faces. Returns true if it connected (hit, blocked or parried).
 */
export function meleeHit(enemy: Enemy, damage: number, reach: number, arc = 1.2, unblockable = false) {
  const player = game.player;
  const toPlayer = player.position.clone().sub(enemy.position).setY(0);
  const distance = toPlayer.length();
  if (distance > reach + enemy.radius) return false;
  const forward = new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
  const angle = Math.acos(clamp(forward.dot(toPlayer.normalize()), -1, 1));
  if (angle > arc) return false;
  const result = player.takeDamage(Math.round(damage * enemy.dmgMult), enemy.position, {
    attacker: enemy,
    unblockable,
  });
  if (result === 'hit') sfx.hit(damage > 18);
  return !!result;
}

/** A blast on the ground: hits the player if inside the circle and not high in the air. */
export function areaHit(
  center: THREE.Vector3,
  radius: number,
  damage: number,
  enemy: Enemy | null,
  unblockable = true,
) {
  const player = game.player;
  if (
    Math.hypot(player.position.x - center.x, player.position.z - center.z) < radius + 0.3 &&
    player.position.y - heightAt(player.position.x, player.position.z) < 1.4
  ) {
    if (
      player.takeDamage(Math.round(damage * (enemy?.dmgMult ?? 1)), center, {
        attacker: enemy ?? undefined,
        unblockable,
      }) === 'hit'
    )
      sfx.hit(true);
  }
}

/** The point `distance` metres in front of the enemy. */
export const pointAhead = (enemy: Enemy, distance: number) =>
  enemy.position.clone().add(new THREE.Vector3(Math.sin(enemy.yaw) * distance, 0, Math.cos(enemy.yaw) * distance));

/** World position of a humanoid enemy's right (or left) hand: where thrown and shot things start. */
export const handPosition = (enemy: Enemy, left = false) => {
  const humanoid = enemy.humanoid!;
  humanoid.root.updateMatrixWorld(true);
  return (left ? humanoid.rig.handL : humanoid.rig.handR).getWorldPosition(new THREE.Vector3());
};
