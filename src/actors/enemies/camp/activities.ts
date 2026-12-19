// Choosing what a bandit does at camp (sit, sharpen, warm up, stretch, patrol, sleep) and where.
import { range, rng } from '../../../core/math';
import { game } from '../../../game/state';
import type { Enemy } from '../enemy';
import type { CampActivity, CampSeat } from './types';
import * as THREE from 'three';

export function joinCamp(enemy: Enemy) {
  const c = enemy.camp!;
  c.members.push(enemy);
  enemy.isCampGuard = Math.hypot(enemy.home.x - c.fire.x, enemy.home.z - c.fire.z) > 8;
  enemy.campActivityTimer = range(0, 2);
}

export function leaveSeat(enemy: Enemy) {
  if (enemy.campSeat) enemy.campSeat.taken = null;
  enemy.campSeat = null;
  enemy.seatVisualOffset.set(0, 0, 0);
}

/** The other half of a gate pair, if they're still about. */
export function guardPartner(enemy: Enemy): Enemy | null {
  let best: Enemy | null = null,
    bd = 14;
  for (const m of enemy.camp!.members) {
    if (m === enemy || !m.isCampGuard || !m.alive) continue;
    const d = m.home.distanceTo(enemy.home);
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

export function campWatcher(enemy: Enemy) {
  return enemy.camp!.members.find((m) => m.alive && !m.isCampGuard && m.state === 'idle') ?? null;
}

export function pickCampActivity(enemy: Enemy, night: boolean) {
  const prev = enemy.campActivity;
  let act: CampActivity;
  if (enemy.isCampGuard && guardPartner(enemy)) act = 'patrol';
  else if (night) act = campWatcher(enemy) === enemy ? (rng() < 0.6 ? 'sit' : 'warm') : 'sleep';
  else if (prev === 'sleep') act = 'stretch';
  else {
    const r = rng(),
      melee = enemy.kind === 'bandit';
    act = r < 0.36 ? 'sit' : r < 0.62 ? (melee ? 'sharpen' : 'sit') : r < 0.84 ? 'warm' : 'stretch';
    if (act === prev && act !== 'sit') act = 'sit';
  }
  if (act === 'sit' || act === 'sharpen' || act === 'sleep') {
    if (!enemy.campSeat) {
      let best: CampSeat | null = null,
        bd = Infinity;
      for (const s of enemy.camp!.seats) {
        if (s.taken) continue;
        const d = Math.hypot(s.x - enemy.position.x, s.z - enemy.position.z);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      if (best) {
        best.taken = enemy;
        enemy.campSeat = best;
      } else act = night ? 'warm' : 'stretch';
    }
  }
  enemy.campActivity = act;
  enemy.campActivityTimer = act === 'stretch' ? 3.3 : act === 'sleep' || act === 'patrol' ? 1e9 : range(10, 24);
}

/** Where the current activity wants us standing (for seats: just in front, the body then slides back onto it). */
export function campActivitySpot(enemy: Enemy, out: THREE.Vector3) {
  const c = enemy.camp!,
    act = enemy.campActivity;
  if (enemy.campSeat && (act === 'sit' || act === 'sharpen' || act === 'sleep')) {
    const s = enemy.campSeat;
    return out.set(s.x + Math.sin(s.yaw) * 0.7, 0, s.z + Math.cos(s.yaw) * 0.7);
  }
  if (act === 'warm') {
    const a = Math.atan2(enemy.home.z - c.fire.z, enemy.home.x - c.fire.x) + ((c.members.indexOf(enemy) % 3) - 1) * 0.5;
    return out.set(c.fire.x + Math.cos(a) * 2.0, 0, c.fire.z + Math.sin(a) * 2.0);
  }
  if (act === 'patrol') {
    const m = guardPartner(enemy);
    if (m) {
      const ax = (enemy.home.x + m.home.x) / 2,
        az = (enemy.home.z + m.home.z) / 2;
      const bx = ax + (c.fire.x - ax) * 0.45,
        bz = az + (c.fire.z - az) * 0.45;
      const far = Math.floor((game.time + c.patrolPhaseSeed) / 13) % 2 === 1;
      const L = Math.hypot(bx - ax, bz - az) || 1,
        side = c.members.indexOf(enemy) < c.members.indexOf(m) ? 0.75 : -0.75;
      const px = (-(bz - az) / L) * side,
        pz = ((bx - ax) / L) * side;
      return far ? out.set(bx + px, 0, bz + pz) : out.set(ax + px, 0, az + pz);
    }
  }
  return out.copy(enemy.position);
}
