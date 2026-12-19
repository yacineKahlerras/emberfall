// The camp-life update for an idle bandit: chatter, sleeping, waking, and walking to its spot.
import { angleDelta, damp, pick, range } from '../../../core/math';
import { bark, clockJumped, mayBark, sleepTime } from '../../../game/schedule';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { raiseAlarm } from '../ai/alarm';
import type { Enemy } from '../enemy';
import { campActivitySpot, campWatcher, leaveSeat, pickCampActivity } from './activities';
import { CAMP_LINES_DAY, CAMP_LINES_NIGHT } from './lines';
import * as THREE from 'three';

const _campSpot = new THREE.Vector3();

/** Idle round the fire. Returns true when it has dealt with spotting the player itself (asleep / waking). */
export function updateCampLife(enemy: Enemy, dt: number, dist: number, playerOk: boolean): boolean {
  const c = enemy.camp!;
  const night = sleepTime();
  enemy.talkTimer -= dt;
  // camp chatter, paced by the first member still standing
  if (c.members.find((m) => m.alive) === enemy && (c.chatterTimer -= dt) <= 0) {
    c.chatterTimer = range(7, 15);
    const awake = c.members.filter((m) => m.alive && m.state === 'idle' && m.campActivity !== 'sleep' && m.humanoid);
    const who = awake.length ? pick(awake) : null;
    if (who && who.distanceToPlayer < 28 && mayBark(4)) {
      bark(who.humanoid!.head, pick(night ? CAMP_LINES_NIGHT : CAMP_LINES_DAY), 0.5);
      who.talkTimer = 2.2;
    }
  }
  if (enemy.campActivity === 'wake') {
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
      if (playerOk) raiseAlarm(enemy);
    }
    return true;
  }
  if (enemy.campActivity === 'sleep' && enemy.sitAmount > 0.5 && night) {
    // asleep: only noise close by wakes them, and slowly; sprinting is loud, creeping is quiet
    const p = game.player,
      sp = Math.hypot(p.vel.x, p.vel.z);
    const loud = p.sprinting ? 2.6 : sp > 0.6 ? 0.9 : 0.25;
    if (playerOk && dist < 10) enemy.rouseLevel += dt * loud * (1.25 - dist / 10) * 1.3;
    else enemy.rouseLevel = Math.max(0, enemy.rouseLevel - dt * 0.1);
    placeCampBody(enemy);
    if (enemy.rouseLevel >= 1) enemy.wake(range(0.9, 1.4));
    return true;
  }
  const wantSleep = night && !enemy.isCampGuard && campWatcher(enemy) !== enemy;
  enemy.campActivityTimer -= dt;
  // joining (the player is still far off) or the clock jumped: be there already
  const snap = (enemy.campActivity === null && enemy.timeInState < 0.1 && enemy.distanceToPlayer > 60) || clockJumped();
  if (!enemy.campActivity || enemy.campActivityTimer <= 0 || wantSleep !== (enemy.campActivity === 'sleep') || snap)
    pickCampActivity(enemy, night);
  const act = enemy.campActivity!;
  const seated = act === 'sit' || act === 'sharpen' || act === 'sleep';
  const tgt = campActivitySpot(enemy, _campSpot);
  if (snap) {
    enemy.position.x = tgt.x;
    enemy.position.z = tgt.z;
    if (enemy.campSeat && (act === 'sit' || act === 'sharpen' || act === 'sleep')) {
      enemy.yaw = enemy.campSeat.yaw;
      enemy.sitAmount = 1;
    }
  }
  const dx = tgt.x - enemy.position.x,
    dz = tgt.z - enemy.position.z,
    d = Math.hypot(dx, dz);
  if (d > 0.15) {
    if (enemy.sitAmount > 0) {
      enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 2);
      enemy.currentSpeed = 0;
    } else {
      if (enemy.campSeat && !seated) leaveSeat(enemy);
      const v = enemy.def.speed * (act === 'patrol' ? 0.36 : 0.32),
        step = Math.min(d, v * dt);
      enemy.position.x += (dx / d) * step;
      enemy.position.z += (dz / d) * step;
      enemy.yaw += angleDelta(enemy.yaw, Math.atan2(dx, dz)) * damp(6, dt);
      enemy.currentSpeed = v;
    }
  } else {
    enemy.currentSpeed = 0;
    if (!seated && enemy.sitAmount > 0) enemy.sitAmount = Math.max(0, enemy.sitAmount - dt * 2);
    if (enemy.campSeat && !seated && enemy.sitAmount <= 0) leaveSeat(enemy);
    let face = enemy.yaw;
    if (seated && enemy.campSeat) face = enemy.campSeat.yaw;
    else if (act === 'warm') face = Math.atan2(c.fire.x - enemy.position.x, c.fire.z - enemy.position.z);
    else if (act === 'patrol')
      face =
        Math.floor((game.time + c.patrolPhaseSeed) / 13) % 2
          ? Math.atan2(c.fire.x - enemy.position.x, c.fire.z - enemy.position.z)
          : Math.atan2(enemy.position.x - c.fire.x, enemy.position.z - c.fire.z);
    enemy.yaw += angleDelta(enemy.yaw, face) * damp(act === 'patrol' ? 2 : 5, dt);
    if (seated && Math.abs(angleDelta(enemy.yaw, face)) < 0.3)
      enemy.sitAmount = Math.min(1, enemy.sitAmount + dt * 1.4);
  }
  placeCampBody(enemy);
  return false;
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
