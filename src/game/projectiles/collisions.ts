// Collision checks for a projectile's step this frame: scenery and ground, the player (with parries and blocks), and enemies.
import * as THREE from 'three';
import { RAPIER, world, isScenery } from '../../core/physics';
import { range, rng } from '../../core/math';
import { fx } from '../fx';
import { game, type Hittable } from '../state';
import { heightAt } from '../../world/layout';
import { removeProjectileAt } from './active';
import type { Projectile } from './types';

const flightRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
const scratch = new THREE.Vector3();

/** Where the projectile ends up after this step, and whether it ran into scenery or the ground on the way. */
export function traceFlightPath(projectile: Projectile, step: THREE.Vector3) {
  const len = step.length();
  let done = false;
  let where = projectile.pos.clone().add(step);

  // scenery along the path
  if (len > 1e-5) {
    flightRay.origin = { x: projectile.pos.x, y: projectile.pos.y, z: projectile.pos.z };
    const direction = step.clone().divideScalar(len);
    flightRay.dir = { x: direction.x, y: direction.y, z: direction.z };
    const hit = world.castRay(flightRay, len, true, undefined, undefined, undefined, undefined, isScenery);
    if (hit) {
      where = projectile.pos.clone().addScaledVector(direction, hit.timeOfImpact);
      done = true;
    }
  }
  if (!done && where.y < heightAt(where.x, where.z)) {
    where.y = heightAt(where.x, where.z) + 0.05;
    done = true;
  }
  return { where, done };
}

/**
 * An enemy projectile reaching the player. 'miss': flies on. 'hit': it struck the player and lands.
 * 'handled': it was parried back, glanced off the shield, or was blocked and removed: skip the rest of this frame.
 */
export function checkPlayerHit(
  projectile: Projectile,
  i: number,
  where: THREE.Vector3,
  player: typeof game.player,
): 'miss' | 'hit' | 'handled' {
  const closestBodyPoint = new THREE.Vector3(
    player.position.x,
    THREE.MathUtils.clamp(where.y, player.position.y + 0.2, player.position.y + 1.7),
    player.position.z,
  );
  if (closestBodyPoint.distanceTo(where) < projectile.radius + 0.42) {
    const hitResult = player.takeDamage(projectile.damage, projectile.pos, {
      ranged: true,
      projectile: projectile.kind,
    });
    if (hitResult === 'parried' && projectile.kind !== 'rock' && projectile.kind !== 'web') {
      // perfect parry: knock it straight back at whoever threw it
      projectile.owner = 'player';
      projectile.vel.negate().multiplyScalar(1.4);
      projectile.vel.y = Math.max(projectile.vel.y, 1);
      projectile.damage *= 2;
      projectile.homing = (projectile.source as Hittable) ?? null;
      projectile.life = 3;
      return 'handled';
    }
    if (hitResult === 'blocked') {
      fx.sparks(where, undefined, 14, 6);
      if (projectile.kind === 'arrow' || projectile.kind === 'bone') {
        // glances off the shield and clatters away
        projectile.isDud = true;
        projectile.vel.multiplyScalar(-0.18).add(scratch.set((rng() - 0.5) * 4, 4.5, (rng() - 0.5) * 4));
        projectile.gravity = 16;
        projectile.life = 2;
        return 'handled';
      }
      if (projectile.kind !== 'fire' && projectile.kind !== 'arcane') {
        removeProjectileAt(i);
        return 'handled';
      }
    }
    if (projectile.kind === 'web' && hitResult === 'hit') player.slow(3);
    return 'hit';
  }
  return 'miss';
}

/** A player projectile reaching an enemy: hits the first one in range and returns it (or null). */
export function checkTargetHits(projectile: Projectile, where: THREE.Vector3): Hittable | null {
  for (const target of game.targets) {
    if (!target.canBeHit()) continue;
    const closestY = THREE.MathUtils.clamp(where.y, target.position.y, target.position.y + target.height);
    if (
      Math.hypot(target.position.x - where.x, closestY - where.y, target.position.z - where.z) <
      projectile.radius + target.radius
    ) {
      const dir = new THREE.Vector3(
        target.position.x - projectile.pos.x,
        0,
        target.position.z - projectile.pos.z,
      ).normalize();
      target.onHit({
        damage: Math.round(projectile.damage * range(0.9, 1.1)),
        dir,
        knock: 8,
        crit: rng() < 0.1,
        heavy: true,
      });
      return target;
    }
  }
  return null;
}
