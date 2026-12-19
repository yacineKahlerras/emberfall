// Attack tables for the wild things: wolves, spiders, spiderlings and slimes.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { aimAtMovingPlayer, spawnProjectile } from '../../../game/projectiles';
import { meleeHit } from '../hits';
import type { EnemyAttack } from '../types';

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
    onLand: (enemy) => {
      if (meleeHit(enemy, 9, 1.8, 1.0)) sfx.bark();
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
    onEachFrame: (enemy) => {
      if (!enemy.hasHitLanded && enemy.distanceToPlayer < 1.6) {
        enemy.hasHitLanded = true;
        meleeHit(enemy, 14, 2.2, Math.PI);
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
    onLand: (enemy) => meleeHit(enemy, 10, 2.0, 1.0),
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
    onEachFrame: (enemy) => {
      if (!enemy.hasHitLanded && enemy.distanceToPlayer < 1.8) {
        enemy.hasHitLanded = true;
        meleeHit(enemy, 14, 2.4, Math.PI);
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
    onLand: (enemy) => {
      const from = enemy.position
        .clone()
        .add(new THREE.Vector3(0, 0.6 * enemy.modelScale, 0))
        .add(new THREE.Vector3(Math.sin(enemy.yaw) * 0.5, 0, Math.cos(enemy.yaw) * 0.5));
      const to = aimAtMovingPlayer(from, 16, 0.8);
      spawnProjectile({
        kind: 'web',
        owner: 'enemy',
        from,
        vel: to.sub(from).normalize().multiplyScalar(16),
        damage: 4,
        size: 0.35,
        source: enemy,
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
    onLand: (enemy) => meleeHit(enemy, 5, 1.5, 1.2),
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
