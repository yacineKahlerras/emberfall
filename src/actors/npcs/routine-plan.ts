// The daily routine's plan: where the hour sends a villager, setting off there, and arriving.
import * as THREE from 'three';
import {
  BRAZIER,
  clockJumped,
  detour,
  mayBark,
  planFor,
  fireSpots as plazaFireSpots,
  tavernAnchors,
  townDoors,
  watchRoute,
  type Plan,
} from '../../game/schedule';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import { DAWN_LINES, DUSK_LINES } from './lines';
import type { Npc } from './npc';
import { fireSeat } from './seats';
import { RoutineDestination } from './types';

/** Where a plan takes us: the approach path, the spot, what to do there, and the way back out. */
function destinationFor(npc: Npc, plan: Plan): RoutineDestination {
  const routine = npc.routine!;
  const yawFacing = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);
  if (plan === 'tavern') {
    const tavern = tavernAnchors();
    if (tavern) {
      const spot = tavern.spots[routine.slot % tavern.spots.length];
      return {
        approachPath: [tavern.street, tavern.out, tavern.door, tavern.mid],
        spot: spot,
        yaw: yawFacing(spot, tavern.center),
        arrival: 'stand',
        exitPath: [tavern.mid, tavern.door, tavern.out, tavern.street],
        faceTarget: tavern.center,
      };
    }
    plan = 'home';
  }
  if (plan === 'home') {
    const doors = townDoors();
    const door = doors[((routine.door % doors.length) + doors.length) % doors.length];
    return {
      approachPath: [door.street, door.front],
      spot: door.inside,
      yaw: yawFacing(door.front, door.inside),
      arrival: 'hide',
      exitPath: [door.front, door.street],
    };
  }
  if (plan === 'fire') {
    const spot = plazaFireSpots[routine.slot % plazaFireSpots.length];
    return {
      approachPath: [],
      spot: spot,
      yaw: yawFacing(spot, BRAZIER),
      arrival: 'stand',
      exitPath: [],
      faceTarget: BRAZIER,
    };
  }
  if (plan === 'seat') {
    const spot = new THREE.Vector3(
      fireSeat.x + Math.sin(fireSeat.yaw) * 0.55,
      0,
      fireSeat.z + Math.cos(fireSeat.yaw) * 0.55,
    );
    spot.y = heightAt(spot.x, spot.z);
    return { approachPath: [], spot: spot, yaw: fireSeat.yaw, arrival: 'sit', exitPath: [] };
  }
  if (plan === 'patrol') {
    const watchPath = watchRoute();
    return { approachPath: [], spot: watchPath[0], yaw: npc.homeYaw, arrival: 'patrol', exitPath: [] };
  }
  const spot = npc.waypoints.length
    ? npc.waypoints[npc.waypointIndex]
        .clone()
        .setY(heightAt(npc.waypoints[npc.waypointIndex].x, npc.waypoints[npc.waypointIndex].z))
    : npc.homePos;
  return { approachPath: [], spot: spot, yaw: npc.homeYaw, arrival: 'day', exitPath: [] };
}

/** Follow the clock: start walking to wherever the hour wants us (or snap there when nobody can see). */
export function followRoutineClock(npc: Npc) {
  const plan = planFor(npc.routine!);
  if (plan === npc.plan) return;
  const playerPos = game.player.position;
  const isFar = Math.hypot(npc.position.x - playerPos.x, npc.position.z - playerPos.z) > 70;
  const shouldSnap = npc.plan === '' || clockJumped() || isFar;
  if (npc.isTalking) return; // finish the conversation first
  if (!shouldSnap && npc.routineState === 'day' && npc.activity !== 'route') {
    // get up off the bench before heading anywhere
    if (npc.activity === 'toSeat') npc.standUp();
    else {
      if (npc.activity === 'sit') npc.activity = 'rise';
      return;
    }
  }
  if (shouldSnap) npc.standUp();
  const previousPlan = npc.plan;
  npc.plan = plan;
  const dest = destinationFor(npc, plan);
  if (shouldSnap) {
    if (npc.seat) {
      npc.seat.taken = null;
      npc.seat = null;
    }
    npc.sitBlend = 0;
    npc.speed = 0;
    npc.position.copy(dest.spot);
    npc.yaw = dest.yaw;
    npc.routeExit = dest.exitPath;
    npc.routePath = [];
    npc.routeDest = dest;
    npc.setHidden(dest.arrival === 'hide');
    arriveAtDestination(npc, true);
    npc.rigidBody.setTranslation({ x: npc.position.x, y: npc.position.y + 0.85, z: npc.position.z }, true);
    return;
  }
  // say something on the way out (or back in, in the morning)
  if (npc.distToPlayer < 16 && plan !== 'patrol' && mayBark(6)) {
    const lines = plan === 'day' && previousPlan === 'home' ? DAWN_LINES : plan !== 'day' ? DUSK_LINES : null;
    if (lines) npc.pendingBark = lines[Math.floor(npc.random() * lines.length)];
  }
  const path: THREE.Vector3[] = [];
  if (npc.routineState === 'hidden' || npc.routineState === 'at') path.push(...npc.routeExit);
  if (npc.routineState === 'hidden') npc.setHidden(false); // step out from behind the door
  detour(path.length ? path[path.length - 1] : npc.position, dest.approachPath[0] ?? dest.spot, path);
  path.push(...dest.approachPath, dest.spot);
  npc.routePath = path;
  npc.routeDest = dest;
  npc.routeExit = [];
  npc.routineState = 'travel';
}

export function arriveAtDestination(npc: Npc, isSnap = false) {
  const dest = npc.routeDest!;
  npc.routeExit = dest.exitPath;
  npc.routineState =
    dest.arrival === 'hide' ? 'hidden' : dest.arrival === 'stand' || dest.arrival === 'sit' ? 'at' : 'day';
  if (dest.arrival === 'sit') {
    if (fireSeat.taken && fireSeat.taken !== npc) {
      dest.arrival = 'stand';
      dest.faceTarget = BRAZIER;
    } else {
      fireSeat.taken = npc;
      npc.seat = fireSeat;
      if (isSnap) npc.sitBlend = 1;
    }
  }
  if (dest.arrival === 'patrol') {
    npc.waypoints = watchRoute();
    npc.waypointIndex = isSnap ? 0 : 1 % npc.waypoints.length;
    npc.cannotSit = true;
  }
  if (dest.arrival === 'day' && npc.routine?.role === 'watch') npc.waypoints = [];
}
