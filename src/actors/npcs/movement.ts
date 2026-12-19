// Where a villager walks this frame: their routine, a bench to sit on, their waypoints, or turning to face someone.
import { angleDelta, damp, lerp } from '../../core/math';
import { heightAt } from '../../world/layout';
import type { Npc } from './npc';
import { moveOnRoutine } from './routine-walk';
import { seats } from './seats';
import { Seat } from './types';

export function moveNpc(npc: Npc, dt: number, yawToPlayer: number, isNear: boolean): boolean {
  let isMoving = false;
  if (npc.routineState === 'travel' || npc.routineState === 'at') {
    isMoving = moveOnRoutine(npc, dt, yawToPlayer);
  } else if (npc.activity === 'sit' || npc.activity === 'toSeat' || npc.activity === 'rise') {
    const seat = npc.seat!;
    const forwardX = Math.sin(seat.yaw),
      forwardZ = Math.cos(seat.yaw);
    if (npc.isTalking) {
      // turn the head (not the body) to the player while seated
    } else if (npc.activity === 'toSeat') {
      const approachX = seat.x + forwardX * 0.55,
        approachZ = seat.z + forwardZ * 0.55;
      if (npc.walkTo(dt, approachX, approachZ, npc.walkSpeed * npc.speedFactor, true) > 0.12) isMoving = true;
      else {
        npc.speed = 0;
        npc.yaw += angleDelta(npc.yaw, seat.yaw) * damp(6, dt);
        if (Math.abs(angleDelta(npc.yaw, seat.yaw)) < 0.15) {
          npc.activity = 'sit';
          npc.sitTimeLeft = 14 + npc.random() * 22;
        }
      }
    } else if (npc.activity === 'sit') {
      npc.sitBlend = Math.min(1, npc.sitBlend + dt * 1.6);
      npc.yaw += angleDelta(npc.yaw, seat.yaw) * damp(6, dt);
      if ((npc.sitTimeLeft -= dt) <= 0) npc.activity = 'rise';
    } else {
      npc.sitBlend = Math.max(0, npc.sitBlend - dt * 1.8);
      if (npc.sitBlend <= 0) {
        npc.standUp();
        npc.sitCooldown = 40 + npc.random() * 60;
      }
    }
    if (npc.seat) {
      // slide from in front of the bench back onto the seat as the knees bend
      const eased = npc.sitBlend * npc.sitBlend * (3 - 2 * npc.sitBlend);
      const approachX = seat.x + forwardX * 0.55,
        approachZ = seat.z + forwardZ * 0.55,
        seatX = seat.x + forwardX * 0.06,
        seatZ = seat.z + forwardZ * 0.06;
      if (npc.activity !== 'toSeat') {
        npc.position.x = lerp(approachX, seatX, eased);
        npc.position.z = lerp(approachZ, seatZ, eased);
        npc.position.y = heightAt(npc.position.x, npc.position.z);
      }
    }
  } else if (npc.isTalking || (isNear && !npc.waypoints.length && !npc.partner)) {
    npc.yaw += angleDelta(npc.yaw, yawToPlayer) * damp(6, dt);
  } else if (npc.waypoints.length && !npc.isTalking) {
    // a free bench nearby? sit down a while
    if (
      npc.sitCooldown <= 0 &&
      npc.walkSpeed < 3 &&
      npc.waypoints.length >= 3 &&
      npc.markerKind === 'none' &&
      !npc.cannotSit
    ) {
      npc.sitCooldown = 6;
      let best: Seat | null = null,
        bestDist = 7;
      for (const s of seats) {
        if (s.taken) continue;
        const dist = Math.hypot(s.x - npc.position.x, s.z - npc.position.z);
        if (dist < bestDist) {
          bestDist = dist;
          best = s;
        }
      }
      if (best && npc.random() < 0.6) {
        best.taken = npc;
        npc.seat = best;
        npc.activity = 'toSeat';
      }
    }
    if (npc.activity === 'route') {
      if (npc.waitTime > 0) npc.waitTime -= dt;
      else {
        const waypoint = npc.waypoints[npc.waypointIndex];
        if (npc.walkTo(dt, waypoint.x, waypoint.z, npc.walkSpeed * npc.speedFactor, npc.walkSpeed < 3) < 0.4) {
          npc.waypointIndex = (npc.waypointIndex + 1) % npc.waypoints.length;
          npc.waitTime = npc.walkSpeed > 3 ? 0 : 1 + npc.random() * 2;
        } else isMoving = true;
      }
    }
  } else if (npc.partner && !isNear) {
    // face whoever we're chatting with
    const partnerPos = npc.partner.position;
    npc.yaw +=
      angleDelta(npc.yaw, Math.atan2(partnerPos.x - npc.position.x, partnerPos.z - npc.position.z)) * damp(2, dt);
  } else {
    npc.yaw += angleDelta(npc.yaw, npc.homeYaw) * damp(2, dt);
  }
  return isMoving;
}
