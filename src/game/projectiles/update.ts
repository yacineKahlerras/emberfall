// The per-frame projectile loop: steer, move, collide, draw, and land or expire each projectile in turn.
import * as THREE from 'three';
import { fx } from '../fx';
import { game, type Hittable } from '../state';
import { activeProjectiles, removeProjectileAt } from './active';
import { traceFlightPath, checkPlayerHit, checkTargetHits } from './collisions';
import { updateStuckProjectile, orientAndTrail } from './flight-visuals';
import { resolveImpact } from './impact';
import type { Projectile } from './types';

export function updateProjectiles(dt: number) {
  const player = game.player;
  for (let i = activeProjectiles.length - 1; i >= 0; i--) {
    const projectile = activeProjectiles[i];
    if (projectile.stuckTimeLeft > 0) {
      updateStuckProjectile(projectile, i, dt);
      continue;
    }
    projectile.life -= dt;
    steerTowardTarget(projectile, dt);
    projectile.vel.y -= projectile.gravity * dt;
    const step = projectile.vel.clone().multiplyScalar(dt);
    const path = traceFlightPath(projectile, step);
    const where = path.where;
    let done = path.done;
    let hitTarget: Hittable | null = null;
    let hitChar = false;

    // characters
    if (projectile.isDud) {
      /* harmless */
    } else if (projectile.owner === 'enemy' && player.alive) {
      const outcome = checkPlayerHit(projectile, i, where, player);
      if (outcome === 'handled') continue;
      if (outcome === 'hit') {
        hitChar = true;
        done = true;
      }
    } else if (projectile.owner === 'player') {
      hitTarget = checkTargetHits(projectile, where);
      if (hitTarget) done = true;
    }

    projectile.pos.copy(where);
    projectile.model.position.copy(where);
    orientAndTrail(projectile, where, dt);

    if (done) landProjectile(projectile, i, where, hitTarget, hitChar);
    else if (projectile.life <= 0) removeProjectileAt(i);
  }
}

/** gentle homing for the player's fire bolts */
function steerTowardTarget(projectile: Projectile, dt: number) {
  if (projectile.homing && projectile.homing.canBeHit()) {
    const target = projectile.homing;
    const want = new THREE.Vector3(target.position.x, target.position.y + target.height * 0.55, target.position.z)
      .sub(projectile.pos)
      .normalize()
      .multiplyScalar(projectile.vel.length());
    projectile.vel.lerp(want, Math.min(1, dt * 4));
  }
}

/** It hit something: a dud breaks apart, anything else resolves its impact (a grounded arrow stays stuck). */
function landProjectile(
  projectile: Projectile,
  i: number,
  where: THREE.Vector3,
  hitTarget: Hittable | null,
  hitChar: boolean,
) {
  if (projectile.isDud && projectile.kind !== 'arrow') {
    fx.debris(where, new THREE.Color(0xe6dcc4), 4, 3, 0.1);
    removeProjectileAt(i);
    return;
  }
  if (!resolveImpact(projectile, where, hitTarget, hitChar || !!hitTarget)) return; // arrow stuck in the ground
  removeProjectileAt(i);
}
