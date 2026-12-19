// Chasing the player: give up when out of leash or sight, keep the right distance, circle while others
// swing, and start an attack when one is ready.
import * as THREE from 'three';
import { range } from '../../../core/math';
import { damageNumber } from '../../../game/fx';
import { game } from '../../../game/state';
import type { Enemy } from '../enemy';
import { blinkAway } from '../movement';
import { pickAttack, startAttack } from './attack';
import { faceToward, type AiFrame } from './frame';

/** Attack tokens: only a couple of melee foes swing at once; the rest circle and wait their turn. */
const MAX_MELEE_ATTACKERS = 2;
function countMeleeAttackers(except: Enemy) {
  let count = 0;
  for (const other of game.enemies)
    if (
      other !== except &&
      other.alive &&
      !other.isBoss &&
      !other.def.preferredDistance &&
      (other.state === 'windup' || other.state === 'strike')
    )
      count++;
  return count;
}

/** The 'chase' and 'search' states. */
export function updateChase(enemy: Enemy, frame: AiFrame) {
  if (!frame.isPlayerTargetable || enemy.position.distanceTo(enemy.home) > enemy.def.leashRange) {
    enemy.setState('return');
    return;
  }
  if (searchLastSeenSpot(enemy, frame)) return;
  if (!approachPlayer(enemy, frame)) return;
  if (
    enemy.nextAttackDelay <= 0 &&
    enemy.timeInState > 0.25 &&
    enemy.canSeePlayer &&
    (enemy.isBoss ||
      enemy.isSentry ||
      !!enemy.def.preferredDistance ||
      countMeleeAttackers(enemy) < MAX_MELEE_ATTACKERS)
  ) {
    const attack = pickAttack(enemy, frame.distanceToPlayer);
    if (attack) startAttack(enemy, attack);
  }
}

/** Lose interest if hidden for a while: walk to where you were last seen, then give up. Returns true if searching. */
function searchLastSeenSpot(enemy: Enemy, frame: AiFrame) {
  if (enemy.timeUnseen > 1.2 && !enemy.isBoss) {
    if (enemy.timeUnseen - frame.dt <= 1.2)
      damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.4, 0)), '?', 'alert');
    const toLastSeen = enemy.lastSeenPlayerAt.clone().sub(enemy.position).setY(0);
    if (toLastSeen.length() < 1.5 || enemy.timeUnseen > 7) {
      enemy.setState('return');
      return true;
    }
    frame.moveDirection = toLastSeen.normalize();
    frame.moveSpeed = enemy.def.speed * 0.7;
    return true;
  }
  return false;
}

/**
 * Pick how to move toward (or around) the player. Returns false when the enemy is waiting its turn to
 * swing (then it must not start an attack this frame).
 */
function approachPlayer(enemy: Enemy, frame: AiFrame) {
  const dt = frame.dt;
  const toPlayer = frame.toPlayer;
  const distance = frame.distanceToPlayer;
  const preferredDistance = enemy.def.preferredDistance;
  if (enemy.isSentry) {
    faceToward(enemy, toPlayer, 6, dt);
  } else if (preferredDistance) {
    // ranged: hold a comfortable distance and sidestep
    enemy.strafeTimer -= dt;
    if (enemy.strafeTimer <= 0) {
      enemy.strafeTimer = range(1.2, 2.5);
      enemy.strafeDirection *= -1;
    }
    const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(enemy.strafeDirection);
    if (distance < preferredDistance[0])
      frame.moveDirection = toPlayer.clone().normalize().negate().add(side.multiplyScalar(0.4)).normalize();
    else if (distance > preferredDistance[1]) frame.moveDirection = toPlayer.clone().normalize();
    else frame.moveDirection = side;
    frame.moveSpeed = enemy.def.speed * (distance < preferredDistance[0] ? 1 : 0.55);
    faceToward(enemy, toPlayer, 6, dt);
    // mages blink away when cornered
    if (enemy.kind === 'mage' && distance < 3 && (enemy.attackCooldowns.get('blink') ?? 0) <= 0) blinkAway(enemy);
  } else if ((enemy.kind === 'wolf' || enemy.kind === 'spider') && distance < 6.5 && enemy.nextAttackDelay > 0) {
    // pack hunters circle their prey between lunges
    const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(enemy.strafeDirection);
    frame.moveDirection = side.addScaledVector(toPlayer.clone().normalize(), distance > 4.5 ? 0.6 : -0.3).normalize();
    frame.moveSpeed = enemy.def.speed * 0.55;
  } else if (
    !enemy.isBoss &&
    !enemy.isSentry &&
    distance < enemy.def.attackRange + 2.5 &&
    countMeleeAttackers(enemy) >= MAX_MELEE_ATTACKERS
  ) {
    // others are already swinging: circle just out of reach, feinting in and out
    enemy.strafeTimer -= dt;
    if (enemy.strafeTimer <= 0) {
      enemy.strafeTimer = range(1.0, 2.2);
      enemy.strafeDirection *= -1;
    }
    const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(enemy.strafeDirection);
    const wantedDistance = enemy.def.attackRange + 1.2;
    frame.moveDirection = side
      .addScaledVector(toPlayer.clone().normalize(), distance > wantedDistance ? 0.7 : -0.6)
      .normalize();
    frame.moveSpeed = enemy.def.speed * 0.45;
    faceToward(enemy, toPlayer, 6, dt);
    return false;
  } else {
    frame.moveDirection = toPlayer.clone().normalize();
    frame.moveSpeed = enemy.def.speed * frame.speedFactor * (distance < enemy.def.attackRange ? 0 : 1);
  }
  return true;
}
