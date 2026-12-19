// Not fighting: idling at camp, marching a patrol route or wandering near home; and walking back home.
import * as THREE from 'three';
import { range } from '../../../core/math';
import { heightAt } from '../../../world/layout';
import { joinCamp } from '../camp/activities';
import { updateCampLife } from '../camp/life';
import { findCampFor } from '../camp/sites';
import type { Enemy } from '../enemy';
import { raiseAlarm } from './alarm';
import type { AiFrame } from './frame';

export function updateIdle(enemy: Enemy, frame: AiFrame) {
  const dt = frame.dt;
  if (enemy.isCampable && enemy.camp === undefined) {
    enemy.camp = findCampFor(enemy);
    if (enemy.camp) joinCamp(enemy);
  }
  if (enemy.camp) {
    frame.isMovedByCamp = true;
    if (updateCampLife(enemy, dt, frame.distanceToPlayer, frame.isPlayerTargetable)) return;
  } else if (enemy.patrolRoute) {
    // march the route; the current waypoint becomes "home" so a chase returns to the road
    const waypoint = enemy.patrolRoute[enemy.patrolIndex];
    const toWaypoint = waypoint.clone().sub(enemy.position).setY(0);
    if (toWaypoint.length() < 1.2) {
      enemy.home.copy(waypoint).setY(heightAt(waypoint.x, waypoint.z));
      enemy.patrolIndex = (enemy.patrolIndex + 1) % enemy.patrolRoute.length;
      enemy.wanderTimer = range(1.5, 3.5);
    } else if ((enemy.wanderTimer -= dt) <= 0) {
      frame.moveDirection = toWaypoint.normalize();
      frame.moveSpeed = enemy.def.speed * 0.36;
    }
  } else {
    enemy.wanderTimer -= dt;
    if (enemy.wanderTimer <= 0) {
      enemy.wanderTimer = range(2, 5);
      enemy.wanderTarget =
        enemy.isBoss || enemy.isSentry
          ? null
          : enemy.home.clone().add(new THREE.Vector3(range(-7, 7), 0, range(-7, 7)));
    }
    if (enemy.wanderTarget) {
      const toTarget = enemy.wanderTarget.clone().sub(enemy.position).setY(0);
      if (toTarget.length() < 0.6) enemy.wanderTarget = null;
      else {
        frame.moveDirection = toTarget.normalize();
        frame.moveSpeed = enemy.def.speed * 0.3;
      }
    }
  }
  // spots you only if it can actually see you (or you're right on top of it)
  const distance = frame.distanceToPlayer;
  if (frame.isPlayerTargetable && ((distance < enemy.def.aggroRange && enemy.canSeePlayer) || distance < 2.5))
    raiseAlarm(enemy);
}

/** Gave up the chase: walk home, healing on the way, unless the player shows up again close by. */
export function updateReturn(enemy: Enemy, frame: AiFrame) {
  const toHome = enemy.home.clone().sub(enemy.position).setY(0);
  if (toHome.length() < 1.5) {
    enemy.setState('idle');
    enemy.hp = enemy.maxHp;
    return;
  }
  frame.moveDirection = toHome.normalize();
  frame.moveSpeed = enemy.def.speed * 0.8;
  enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.maxHp * 0.2 * frame.dt);
  if (frame.isPlayerTargetable && frame.distanceToPlayer < enemy.def.aggroRange * 0.6 && enemy.canSeePlayer)
    enemy.setState('chase');
}
