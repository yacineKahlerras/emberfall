// Choosing what a bandit does at camp (sit, sharpen, warm up, stretch, patrol, sleep) and where.
import * as THREE from 'three';
import { range, rng } from '../../../core/math';
import { game } from '../../../game/state';
import type { Enemy } from '../enemy';
import type { CampActivity, CampSeat } from './types';

export function joinCamp(enemy: Enemy) {
  const camp = enemy.camp!;
  camp.members.push(enemy);
  enemy.isCampGuard = Math.hypot(enemy.home.x - camp.fire.x, enemy.home.z - camp.fire.z) > 8;
  enemy.campActivityTimer = range(0, 2);
}

export function leaveSeat(enemy: Enemy) {
  if (enemy.campSeat) enemy.campSeat.occupant = null;
  enemy.campSeat = null;
  enemy.seatVisualOffset.set(0, 0, 0);
}

/** The other half of a gate pair, if they're still about. */
export function guardPartner(enemy: Enemy): Enemy | null {
  let best: Enemy | null = null,
    bestDistance = 14;
  for (const member of enemy.camp!.members) {
    if (member === enemy || !member.isCampGuard || !member.alive) continue;
    const distance = member.home.distanceTo(enemy.home);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = member;
    }
  }
  return best;
}

/** The one member who stays up at night (the first idle non-guard still alive). */
export function campWatcher(enemy: Enemy) {
  return enemy.camp!.members.find((member) => member.alive && !member.isCampGuard && member.state === 'idle') ?? null;
}

export function pickCampActivity(enemy: Enemy, isNight: boolean) {
  const previous = enemy.campActivity;
  let activity: CampActivity;
  if (enemy.isCampGuard && guardPartner(enemy)) activity = 'patrol';
  else if (isNight) activity = campWatcher(enemy) === enemy ? (rng() < 0.6 ? 'sit' : 'warm') : 'sleep';
  else if (previous === 'sleep') activity = 'stretch';
  else {
    const roll = rng(),
      hasBlade = enemy.kind === 'bandit';
    activity = roll < 0.36 ? 'sit' : roll < 0.62 ? (hasBlade ? 'sharpen' : 'sit') : roll < 0.84 ? 'warm' : 'stretch';
    if (activity === previous && activity !== 'sit') activity = 'sit';
  }
  if (activity === 'sit' || activity === 'sharpen' || activity === 'sleep') {
    if (!enemy.campSeat) {
      // take the nearest free seat
      let best: CampSeat | null = null,
        bestDistance = Infinity;
      for (const seat of enemy.camp!.seats) {
        if (seat.occupant) continue;
        const distance = Math.hypot(seat.x - enemy.position.x, seat.z - enemy.position.z);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = seat;
        }
      }
      if (best) {
        best.occupant = enemy;
        enemy.campSeat = best;
      } else activity = isNight ? 'warm' : 'stretch';
    }
  }
  enemy.campActivity = activity;
  enemy.campActivityTimer =
    activity === 'stretch' ? 3.3 : activity === 'sleep' || activity === 'patrol' ? 1e9 : range(10, 24);
}

/** Where the current activity wants us standing (for seats: just in front, the body then slides back onto it). */
export function campActivitySpot(enemy: Enemy, out: THREE.Vector3) {
  const camp = enemy.camp!,
    activity = enemy.campActivity;
  if (enemy.campSeat && (activity === 'sit' || activity === 'sharpen' || activity === 'sleep')) {
    const seat = enemy.campSeat;
    return out.set(seat.x + Math.sin(seat.yaw) * 0.7, 0, seat.z + Math.cos(seat.yaw) * 0.7);
  }
  if (activity === 'warm') {
    const angle =
      Math.atan2(enemy.home.z - camp.fire.z, enemy.home.x - camp.fire.x) +
      ((camp.members.indexOf(enemy) % 3) - 1) * 0.5;
    return out.set(camp.fire.x + Math.cos(angle) * 2.0, 0, camp.fire.z + Math.sin(angle) * 2.0);
  }
  if (activity === 'patrol') {
    const partner = guardPartner(enemy);
    if (partner) {
      // pace between the gate (midpoint of the pair's posts) and a point 45% of the way to the fire
      const gateX = (enemy.home.x + partner.home.x) / 2,
        gateZ = (enemy.home.z + partner.home.z) / 2;
      const innerX = gateX + (camp.fire.x - gateX) * 0.45,
        innerZ = gateZ + (camp.fire.z - gateZ) * 0.45;
      const isAtInnerEnd = Math.floor((game.time + camp.patrolPhaseSeed) / 13) % 2 === 1;
      const length = Math.hypot(innerX - gateX, innerZ - gateZ) || 1,
        side = camp.members.indexOf(enemy) < camp.members.indexOf(partner) ? 0.75 : -0.75;
      const sideX = (-(innerZ - gateZ) / length) * side,
        sideZ = ((innerX - gateX) / length) * side;
      return isAtInnerEnd ? out.set(innerX + sideX, 0, innerZ + sideZ) : out.set(gateX + sideX, 0, gateZ + sideZ);
    }
  }
  return out.copy(enemy.position);
}
