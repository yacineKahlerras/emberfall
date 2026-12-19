// Attack tables for the restless dead of Gloamfen: ghouls and wraiths (plus the frost bolts the lich shares).
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { rng } from '../../../core/math';
import { FROST, fx, shockwave, telegraph } from '../../../game/fx';
import { aimAtMovingPlayer, spawnProjectile } from '../../../game/projectiles';
import type { Enemy } from '../enemy';
import { areaHit, handPosition, meleeHit } from '../hits';
import type { EnemyAttack } from '../types';

// ---------- The restless dead of Gloamfen ----------
export const GHOUL_ATTACKS: EnemyAttack[] = [
  {
    id: 'claw',
    swing: 'slashR',
    minRange: 0,
    maxRange: 2.2,
    weight: 3,
    cooldown: 0,
    windup: 0.38,
    strike: 0.25,
    recover: 0.45,
    swingPeak: 0.27,
    swingHitPoint: 0.45,
    onLand: (enemy) => meleeHit(enemy, 9, 2.2),
  },
  {
    id: 'frenzy',
    swing: 'slashL',
    minRange: 0,
    maxRange: 2.2,
    weight: 2,
    cooldown: 4,
    windup: 0.4,
    strike: 0.22,
    recover: 0.05,
    swingPeak: 0.24,
    swingHitPoint: 0.45,
    lungeSpeed: 3,
    chainsInto: 'frenzy2',
    onLand: (enemy) => meleeHit(enemy, 7, 2.2),
  },
  {
    id: 'frenzy2',
    swing: 'slashR',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.12,
    strike: 0.22,
    recover: 0.05,
    swingPeak: 0.27,
    swingHitPoint: 0.45,
    lungeSpeed: 3,
    chainsInto: 'frenzy3',
    onLand: (enemy) => meleeHit(enemy, 7, 2.2),
  },
  {
    id: 'frenzy3',
    swing: 'slashL',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.12,
    strike: 0.25,
    recover: 0.7,
    swingPeak: 0.24,
    swingHitPoint: 0.45,
    lungeSpeed: 4,
    onLand: (enemy) => meleeHit(enemy, 10, 2.3),
  },
  {
    id: 'pounce',
    swing: 'lunge',
    minRange: 3,
    maxRange: 8,
    weight: 2,
    cooldown: 4,
    windup: 0.55,
    strike: 0.6,
    recover: 0.6,
    swingPeak: 0.45,
    swingHitPoint: 0.6,
    lungeSpeed: 12,
    hopSpeed: 6,
    turnRate: 10,
    onEachFrame: (enemy) => {
      if (!enemy.hasHitLanded && enemy.state === 'strike' && enemy.distanceToPlayer < 1.7) {
        enemy.hasHitLanded = true;
        meleeHit(enemy, 13, 2.2, Math.PI);
      }
    },
  },
];
/** A fan of frost bolts aimed where the player is heading; `spread` lists each bolt's angle off-centre. */
export const castFrostBolts = (enemy: Enemy, from: THREE.Vector3, spread: number[], speed: number, damage: number) => {
  const base = aimAtMovingPlayer(from, speed, 0.6).sub(from).normalize();
  for (const angle of spread)
    spawnProjectile({
      kind: 'frost',
      owner: 'enemy',
      from,
      vel: base
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
        .multiplyScalar(speed),
      damage: damage,
      splash: 1.6,
      size: 0.34,
      source: enemy,
    });
};
export const WRAITH_ATTACKS: EnemyAttack[] = [
  {
    id: 'bolt',
    swing: 'cast',
    minRange: 2,
    maxRange: 18,
    weight: 3,
    cooldown: 2,
    windup: 0.75,
    strike: 0.25,
    recover: 0.6,
    swingPeak: 0.42,
    swingHitPoint: 0.5,
    turnRate: 8,
    onEachFrame: (enemy) => {
      if (rng() < 0.5) fx.fire(handPosition(enemy, true), 1, 0.04, 0.1, FROST);
    },
    onLand: (enemy) => castFrostBolts(enemy, handPosition(enemy, true), [0], 16, 13),
  },
  {
    id: 'fan',
    swing: 'cast',
    minRange: 3,
    maxRange: 14,
    weight: 1.2,
    cooldown: 6,
    windup: 1.0,
    strike: 0.25,
    recover: 0.8,
    swingPeak: 0.42,
    swingHitPoint: 0.5,
    turnRate: 6,
    onLand: (enemy) => castFrostBolts(enemy, handPosition(enemy, true), [-0.3, -0.1, 0.1, 0.3], 14, 10),
  },
  {
    id: 'wail',
    isUnblockable: true,
    swing: 'roar',
    minRange: 0,
    maxRange: 4,
    weight: 2,
    cooldown: 5,
    windup: 0.8,
    strike: 0.6,
    recover: 0.6,
    swingPeak: 0.3,
    swingHitPoint: 0.4,
    onStart: (enemy) => telegraph(enemy.position, 4, 0.85, FROST[1].clone()),
    onLand: (enemy) => {
      shockwave(enemy.position, 7, FROST[0].clone());
      fx.burst(enemy.position.clone().setY(enemy.position.y + 1.2), FROST[2], 40, 6, 0.12);
      areaHit(enemy.position, 4, 14, enemy);
      sfx.hiss();
    },
  },
];
