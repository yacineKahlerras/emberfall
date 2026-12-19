// How an attack reaches the player: melee arcs, ground blasts, and where a swing or throw comes from.
import { sfx } from '../../core/audio';
import { clamp } from '../../core/math';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import type { Enemy } from './enemy';
import * as THREE from 'three';

export function meleeHit(e: Enemy, dmg: number, reach: number, arc = 1.2, unblockable = false) {
  const p = game.player;
  const to = p.position.clone().sub(e.position).setY(0);
  const dist = to.length();
  if (dist > reach + e.radius) return false;
  const fwd = new THREE.Vector3(Math.sin(e.yaw), 0, Math.cos(e.yaw));
  const ang = Math.acos(clamp(fwd.dot(to.normalize()), -1, 1));
  if (ang > arc) return false;
  const res = p.takeDamage(Math.round(dmg * e.dmgMult), e.position, { attacker: e, unblockable });
  if (res === 'hit') sfx.hit(dmg > 18);
  return !!res;
}
export function areaHit(center: THREE.Vector3, radius: number, dmg: number, e: Enemy | null, unblockable = true) {
  const p = game.player;
  if (
    Math.hypot(p.position.x - center.x, p.position.z - center.z) < radius + 0.3 &&
    p.position.y - heightAt(p.position.x, p.position.z) < 1.4
  ) {
    if (p.takeDamage(Math.round(dmg * (e?.dmgMult ?? 1)), center, { attacker: e ?? undefined, unblockable }) === 'hit')
      sfx.hit(true);
  }
}
export const pointAhead = (e: Enemy, d: number) =>
  e.position.clone().add(new THREE.Vector3(Math.sin(e.yaw) * d, 0, Math.cos(e.yaw) * d));
export const handPosition = (e: Enemy, left = false) => {
  const h = e.humanoid!;
  h.root.updateMatrixWorld(true);
  return (left ? h.rig.handL : h.rig.handR).getWorldPosition(new THREE.Vector3());
};
