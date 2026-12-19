// Walking a routine: along the path to the spot, onto the fire-side seat, and up the door step.
import { angleDelta, clamp, damp, lerp } from '../../core/math';
import { townDoors } from '../../game/schedule';
import { CITY, heightAt } from '../../world/layout';
import type { Npc } from './npc';
import { arriveAtDestination } from './routine-plan';
import { RoutineState, Seat } from './types';

/** Walking to (or being at) a routine spot. Returns whether we're walking. */
export function moveOnRoutine(npc: Npc, dt: number, toYaw: number): boolean {
  const dest = npc.routeDest!;
  if (npc.routineState === 'travel') {
    if (npc.sitBlend > 0 && npc.seat) {
      // stand up off the log first
      npc.sitBlend = Math.max(0, npc.sitBlend - dt * 1.8);
      slideOntoSeat(npc, npc.seat);
      if (npc.sitBlend <= 0) {
        npc.seat.taken = null;
        npc.seat = null;
      }
      return false;
    }
    if (npc.isTalking) {
      npc.yaw += angleDelta(npc.yaw, toYaw) * damp(6, dt);
      return false;
    }
    const waypoint = npc.routePath[0];
    if (!waypoint) {
      arriveAtDestination(npc);
      return false;
    }
    const isLast = npc.routePath.length === 1;
    const wantSpeed = Math.min(npc.walkSpeed * npc.speedFactor, 2.6) * (npc.model.scale < 0.8 ? 1.4 : 1);
    const remaining = npc.walkTo(dt, waypoint.x, waypoint.z, wantSpeed, true);
    climbDoorStep(npc);
    if (remaining < (isLast ? 0.12 : 0.55)) {
      npc.routePath.shift();
      if (!npc.routePath.length) {
        arriveAtDestination(npc);
        if ((npc.routineState as RoutineState) === 'hidden') npc.setHidden(true);
      }
    }
    return true;
  }
  // at the spot
  if (dest.arrival === 'sit' && npc.seat) {
    if (npc.isTalking) return false;
    npc.yaw += angleDelta(npc.yaw, npc.seat.yaw) * damp(6, dt);
    if (Math.abs(angleDelta(npc.yaw, npc.seat.yaw)) < 0.3) npc.sitBlend = Math.min(1, npc.sitBlend + dt * 1.6);
    slideOntoSeat(npc, npc.seat);
    return false;
  }
  const wantYaw = npc.isTalking
    ? toYaw
    : dest.faceTarget
      ? Math.atan2(dest.faceTarget.x - npc.position.x, dest.faceTarget.z - npc.position.z)
      : dest.yaw;
  npc.yaw += angleDelta(npc.yaw, wantYaw) * damp(npc.isTalking ? 6 : 3, dt);
  return false;
}

/** Seated: slide from in front of the seat (bench or fire-side log) back onto it as the knees bend. */
export function slideOntoSeat(npc: Npc, seat: Seat) {
  const forwardX = Math.sin(seat.yaw),
    forwardZ = Math.cos(seat.yaw);
  const eased = npc.sitBlend * npc.sitBlend * (3 - 2 * npc.sitBlend);
  const approachX = seat.x + forwardX * 0.55,
    approachZ = seat.z + forwardZ * 0.55,
    seatX = seat.x + forwardX * 0.06,
    seatZ = seat.z + forwardZ * 0.06;
  npc.position.x = lerp(approachX, seatX, eased);
  npc.position.z = lerp(approachZ, seatZ, eased);
  npc.position.y = heightAt(npc.position.x, npc.position.z);
}

/** Climb the door step of our house (its floor stands on a 0.6 m plinth). */
function climbDoorStep(npc: Npc) {
  if (!npc.routine || npc.routine.door < 0) return;
  const doors = townDoors();
  const door = doors[npc.routine.door % doors.length];
  const dx = npc.position.x - CITY.x,
    dz = npc.position.z - CITY.z;
  const radius = Math.hypot(dx, dz);
  if (radius < 21.2 || radius > 25) return;
  const lateral = Math.abs(Math.sin(Math.atan2(dz, dx) - door.a)) * radius;
  if (lateral < 0.9) npc.position.y += clamp((radius - 21.3) / 1.1, 0, 1) * 0.6;
}
