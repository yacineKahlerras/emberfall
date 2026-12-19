// Attack tables for the wild things: wolves, spiders, spiderlings and slimes.
import { sfx } from '../../../core/audio';
import { leadTarget, spawnProjectile } from '../../../game/projectiles';
import { meleeHit } from '../hits';
import type { EnemyAttack } from '../types';
import * as THREE from 'three';

export const WOLF_ATTACKS: EnemyAttack[] = [
  {
    id: 'bite',
    minRange: 0,
    maxRange: 2.0,
    weight: 3,
    cooldown: 0.6,
    windup: 0.35,
    strike: 0.25,
    recover: 0.5,
    lungeSpeed: 5,
    onLand: (e) => {
      if (meleeHit(e, 9, 1.8, 1.0)) sfx.bark();
    },
  },
  {
    id: 'pounce',
    minRange: 3,
    maxRange: 9,
    weight: 3,
    cooldown: 3.5,
    windup: 0.6,
    strike: 0.6,
    recover: 0.6,
    lungeSpeed: 13,
    hopSpeed: 6.5,
    turnRate: 10,
    onStart: () => sfx.bark(),
    onEachFrame: (e) => {
      if (!e.hasHitLanded && e.distanceToPlayer < 1.6) {
        e.hasHitLanded = true;
        meleeHit(e, 14, 2.2, Math.PI);
      }
    },
  },
];
export const SPIDER_ATTACKS: EnemyAttack[] = [
  {
    id: 'fangs',
    minRange: 0,
    maxRange: 2.2,
    weight: 3,
    cooldown: 0.8,
    windup: 0.45,
    strike: 0.25,
    recover: 0.5,
    lungeSpeed: 4,
    onLand: (e) => meleeHit(e, 10, 2.0, 1.0),
  },
  {
    id: 'leap',
    minRange: 3.5,
    maxRange: 9,
    weight: 2,
    cooldown: 4,
    windup: 0.55,
    strike: 0.6,
    recover: 0.6,
    lungeSpeed: 11,
    hopSpeed: 7,
    turnRate: 10,
    onStart: () => sfx.hiss(),
    onEachFrame: (e) => {
      if (!e.hasHitLanded && e.distanceToPlayer < 1.8) {
        e.hasHitLanded = true;
        meleeHit(e, 14, 2.4, Math.PI);
      }
    },
  },
  {
    id: 'web',
    minRange: 4,
    maxRange: 15,
    weight: 2,
    cooldown: 5,
    windup: 0.6,
    strike: 0.2,
    recover: 0.5,
    turnRate: 8,
    onLand: (e) => {
      const from = e.position
        .clone()
        .add(new THREE.Vector3(0, 0.6 * e.modelScale, 0))
        .add(new THREE.Vector3(Math.sin(e.yaw) * 0.5, 0, Math.cos(e.yaw) * 0.5));
      const to = leadTarget(from, 16, 0.8);
      spawnProjectile({
        kind: 'web',
        owner: 'enemy',
        from,
        vel: to.sub(from).normalize().multiplyScalar(16),
        damage: 4,
        size: 0.35,
        source: e,
      });
    },
  },
];
export const SPIDERLING_ATTACKS: EnemyAttack[] = [
  {
    id: 'nip',
    minRange: 0,
    maxRange: 1.6,
    weight: 1,
    cooldown: 0.6,
    windup: 0.3,
    strike: 0.2,
    recover: 0.4,
    lungeSpeed: 5,
    onLand: (e) => meleeHit(e, 5, 1.5, 1.2),
  },
];

export const SLIME_ATTACK: EnemyAttack = {
  id: 'hop',
  minRange: 0,
  maxRange: 2.4,
  weight: 1,
  cooldown: 0.5,
  windup: 0.55,
  strike: 0.45,
  recover: 0.8,
  onLand: () => {},
};
