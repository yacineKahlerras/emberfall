// The camp-life update for an idle bandit: chatter, sleeping, waking, and walking to its spot.
import * as THREE from 'three';
import { angleDelta, damp, pick, range } from '../../../core/math';
import { bark, clockJumped, mayBark, sleepTime } from '../../../game/schedule';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { raiseAlarm } from '../ai/alarm';
import type { Enemy } from '../enemy';
import { campActivitySpot, campWatcher, leaveSeat, pickCampActivity } from './activities';
import { CAMP_LINES_DAY, CAMP_LINES_NIGHT } from './lines';
import type { Camp } from './types';

const _campSpot = new THREE.Vector3();

/** Idle round the fire. Returns true when it has dealt with spotting the player itself (asleep / waking). */
export function updateCampLife(
  enemy: Enemy,
  dt: number,
  distanceToPlayer: number,
  isPlayerTargetable: boolean,
): boolean {
  const camp = enemy.camp!;
  const isNight = sleepTime();
  enemy.talkTimer -= dt;
  updateCampChatter(enemy, camp, dt, isNight);
  if (enemy.campActivity === 'wake') {
    updateWaking(enemy, dt, isPlayerTargetable);
    return true;
  }
  if (enemy.campActivity === 'sleep' && enemy.sitAmount > 0.5 && isNight) {
    updateSleeping(enemy, dt, distanceToPlayer, isPlayerTargetable);
    return true;
  }
  const wantsSleep = isNight && !enemy.isCampGuard && campWatcher(enemy) !== enemy;
  enemy.campActivityTimer -= dt;
  // joining (the player is still far off) or the clock jumped: be there already
  const shouldSnap =
    (enemy.campActivity === null && enemy.timeInState < 0.1 && enemy.distanceToPlayer > 60) || clockJumped();
  if (
    !enemy.campActivity ||
    enemy.campActivityTimer <= 0 ||
    wantsSleep !== (enemy.campActivity === 'sleep') ||
    shouldSnap
  )
    pickCampActivity(enemy, isNight);
  goToCampSpot(enemy, camp, dt, shouldSnap);
  placeCampBody(enemy);
  return false;
}

/** Camp chatter, paced by the first member still standing. */
function updateCampChatter(enemy: Enemy, camp: Camp, dt: number, isNight: boolean) {
  if (camp.members.find((member) => member.alive) === enemy && (camp.chatterTimer -= dt) <= 0) {
    camp.chatterTimer = range(7, 15);
    const awake = camp.members.filter(
      (member) => member.alive && member.state === 'idle' && member.campActivity !== 'sleep' && member.humanoid,
    );
    const speaker = awake.length ? pick(awake) : null;
    if (speaker && speaker.distanceToPlayer < 28 && mayBark(4)) {
      bark(speaker.humanoid!.head, pick(isNight ? CAMP_LINES_NIGHT : CAMP_LINES_DAY), 0.5);
      speaker.talkTimer = 2.2;
    }
  }
}

/** Woken: get up, turn toward the player, then raise the alarm once the delay runs out. */
function updateWaking(enemy: Enemy, dt: number, isPlayerTargetable: boolean) {
  enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 1.4);
  enemy.yaw +=
    angleDelta(
      enemy.yaw,
      Math.atan2(game.player.position.x - enemy.position.x, game.player.position.z - enemy.position.z),
    ) * damp(2, dt);
  enemy.currentSpeed = 0;
  placeCampBody(enemy);
  if ((enemy.campActivityTimer -= dt) <= 0) {
    enemy.campActivity = null;
    enemy.rouseLevel = 0;
    if (isPlayerTargetable) raiseAlarm(enemy);
  }
}

/** Asleep: only noise close by wakes them, and slowly; sprinting is loud, creeping is quiet. */
function updateSleeping(enemy: Enemy, dt: number, distanceToPlayer: number, isPlayerTargetable: boolean) {
  const player = game.player,
    playerSpeed = Math.hypot(player.velocity.x, player.velocity.z);
  const loudness = player.isSprinting ? 2.6 : playerSpeed > 0.6 ? 0.9 : 0.25;
  if (isPlayerTargetable && distanceToPlayer < 10)
    enemy.rouseLevel += dt * loudness * (1.25 - distanceToPlayer / 10) * 1.3;
  else enemy.rouseLevel = Math.max(0, enemy.rouseLevel - dt * 0.1);
  placeCampBody(enemy);
  if (enemy.rouseLevel >= 1) enemy.wake(range(0.9, 1.4));
}

/** Walk to where the current activity happens (standing up first), then face the right way and sit down. */
function goToCampSpot(enemy: Enemy, camp: Camp, dt: number, shouldSnap: boolean) {
  const activity = enemy.campActivity!;
  const isSeated = activity === 'sit' || activity === 'sharpen' || activity === 'sleep';
  const spot = campActivitySpot(enemy, _campSpot);
  if (shouldSnap) {
    enemy.position.x = spot.x;
    enemy.position.z = spot.z;
    if (enemy.campSeat && (activity === 'sit' || activity === 'sharpen' || activity === 'sleep')) {
      enemy.yaw = enemy.campSeat.yaw;
      enemy.sitAmount = 1;
    }
  }
  const dx = spot.x - enemy.position.x,
    dz = spot.z - enemy.position.z,
    distance = Math.hypot(dx, dz);
  if (distance > 0.15) {
    if (enemy.sitAmount > 0) {
      enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 2);
      enemy.currentSpeed = 0;
    } else {
      if (enemy.campSeat && !isSeated) leaveSeat(enemy);
      const walkSpeed = enemy.def.speed * (activity === 'patrol' ? 0.36 : 0.32),
        step = Math.min(distance, walkSpeed * dt);
      enemy.position.x += (dx / distance) * step;
      enemy.position.z += (dz / distance) * step;
      enemy.yaw += angleDelta(enemy.yaw, Math.atan2(dx, dz)) * damp(6, dt);
      enemy.currentSpeed = walkSpeed;
    }
  } else {
    enemy.currentSpeed = 0;
    if (!isSeated && enemy.sitAmount > 0) enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 2);
    if (enemy.campSeat && !isSeated && enemy.sitAmount <= 0) leaveSeat(enemy);
    let facing = enemy.yaw;
    if (isSeated && enemy.campSeat) facing = enemy.campSeat.yaw;
    else if (activity === 'warm') facing = Math.atan2(camp.fire.x - enemy.position.x, camp.fire.z - enemy.position.z);
    else if (activity === 'patrol')
      facing =
        Math.floor((game.time + camp.patrolPhaseSeed) / 13) % 2
          ? Math.atan2(camp.fire.x - enemy.position.x, camp.fire.z - enemy.position.z)
          : Math.atan2(enemy.position.x - camp.fire.x, enemy.position.z - camp.fire.z);
    enemy.yaw += angleDelta(enemy.yaw, facing) * damp(activity === 'patrol' ? 2 : 5, dt);
    if (isSeated && Math.abs(angleDelta(enemy.yaw, facing)) < 0.3)
      enemy.sitAmount = Math.min(1, enemy.sitAmount + dt * 1.4);
  }
}

/** Move the body kinematically (camp idling ignores the character controller) and set the seat slide. */
export function placeCampBody(enemy: Enemy) {
  enemy.position.y = heightAt(enemy.position.x, enemy.position.z);
  enemy.isGrounded = true;
  enemy.verticalSpeed = 0;
  enemy.physicsBody.setNextKinematicTranslation({
    x: enemy.position.x,
    y: enemy.position.y + enemy.def.capsuleHalfHeight + enemy.def.radius,
    z: enemy.position.z,
  });
}
