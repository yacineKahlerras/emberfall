// Attack tables for the Redcap bandits and their chief, Varg Redcap.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { range, rng } from '../../../core/math';
import { FIRE, feel, fx, shockwave, telegraph } from '../../../game/fx';
import { aimAtMovingPlayer, lobVelocity, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import type { Enemy } from '../enemy';
import { areaHit, handPosition, meleeHit, pointAhead } from '../hits';
import { summonEnemy } from '../summon';
import type { EnemyAttack } from '../types';
import { SKELETON_ATTACKS } from './skeletons';

// ---------- Bandits ----------
/** Lob a fire bomb from the hand to land at `to`. */
const throwFireBomb = (enemy: Enemy, to: THREE.Vector3, damage = 14) => {
  const from = handPosition(enemy).add(new THREE.Vector3(0, 0.3, 0));
  to.y = heightAt(to.x, to.z);
  const flightTime = Math.max(0.7, from.distanceTo(to) / 13);
  spawnProjectile({
    kind: 'fire',
    owner: 'enemy',
    from,
    vel: lobVelocity(from, to, 16, flightTime),
    gravity: 16,
    damage: damage,
    splash: 2.4,
    size: 0.3,
    source: enemy,
  });
};
export const BANDIT_ATTACKS: EnemyAttack[] = [
  ...SKELETON_ATTACKS.filter((angle) => angle.id !== 'throw'),
  {
    id: 'bomb',
    swing: 'throwR',
    minRange: 5,
    maxRange: 13,
    weight: 1.5,
    cooldown: 7,
    windup: 0.7,
    strike: 0.3,
    recover: 0.5,
    swingPeak: 0.55,
    swingHitPoint: 0.62,
    onStart: (enemy) => {
      enemy.targetMark = aimAtMovingPlayer(enemy.position, 13, 0.7);
      telegraph(
        enemy.targetMark.clone().setY(heightAt(enemy.targetMark.x, enemy.targetMark.z)),
        2.4,
        1.3,
        FIRE[2].clone().multiplyScalar(0.6),
      );
    },
    onEachFrame: (enemy) => {
      if (rng() < 0.5) fx.fire(handPosition(enemy), 1, 0.03, 0.06);
    },
    onLand: (enemy) => throwFireBomb(enemy, enemy.targetMark!.clone()),
  },
];
export const CHIEF_ATTACKS: EnemyAttack[] = [
  {
    id: 'cleave',
    swing: 'slashR',
    minRange: 0,
    maxRange: 3.4,
    weight: 3,
    cooldown: 0,
    windup: 0.6,
    strike: 0.32,
    recover: 0.5,
    swingPeak: 0.27,
    swingHitPoint: 0.45,
    chainsInto: 'cleave2',
    onLand: (enemy) => {
      meleeHit(enemy, enemy.isEnraged ? 20 : 16, 3.4, 1.4);
      fx.dust(pointAhead(enemy, 2), 5);
    },
  },
  {
    id: 'cleave2',
    swing: 'slashL',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.2,
    strike: 0.3,
    recover: 0.7,
    swingPeak: 0.24,
    swingHitPoint: 0.45,
    lungeSpeed: 5,
    onLand: (enemy) => meleeHit(enemy, enemy.isEnraged ? 20 : 16, 3.4, 1.4),
  },
  {
    id: 'crush',
    swing: 'overhead',
    minRange: 0,
    maxRange: 4,
    weight: 2,
    cooldown: 4,
    windup: 0.95,
    strike: 0.35,
    recover: 0.9,
    swingPeak: 0.44,
    swingHitPoint: 0.6,
    turnRate: 4,
    onStart: (enemy) => telegraph(pointAhead(enemy, 2.4), 3.2, 1.05),
    onLand: (enemy) => {
      const center = pointAhead(enemy, 2.4);
      shockwave(center, 7);
      fx.debris(center, new THREE.Color(0x6a5a48), 14, 7, 0.25);
      fx.dust(center, 12);
      feel.addShake(0.7);
      sfx.slam();
      areaHit(center, 3.2, 26, enemy, false);
    },
  },
  {
    id: 'rush',
    swing: 'lunge',
    minRange: 4,
    maxRange: 14,
    weight: 2,
    cooldown: 5,
    windup: 0.8,
    strike: 0.7,
    recover: 0.8,
    swingPeak: 0.45,
    swingHitPoint: 0.6,
    lungeSpeed: 16,
    turnRate: 8,
    onStart: () => (sfx.roar(), rumble(0.6, 0.2, 600)),
    onEachFrame: (enemy) => {
      if (!enemy.hasHitLanded && enemy.state === 'strike' && enemy.distanceToPlayer < 2.2) {
        enemy.hasHitLanded = true;
        meleeHit(enemy, 22, 2.6, Math.PI);
        feel.addShake(0.5);
      }
      if (rng() < 0.6) fx.dust(enemy.position, 2);
    },
  },
  {
    id: 'bombs',
    swing: 'throwR',
    minRange: 4,
    maxRange: 20,
    weight: 2,
    cooldown: 7,
    windup: 0.9,
    strike: 0.3,
    recover: 0.6,
    swingPeak: 0.55,
    swingHitPoint: 0.62,
    onStart: (enemy) => {
      enemy.targetMarks = Array.from({ length: enemy.isEnraged ? 5 : 3 }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-4, 4), 0, range(-4, 4))),
      );
      for (const mark of enemy.targetMarks)
        telegraph(mark.clone().setY(heightAt(mark.x, mark.z)), 2.4, 1.4, FIRE[2].clone().multiplyScalar(0.6));
    },
    onLand: (enemy) => {
      for (const mark of enemy.targetMarks) throwFireBomb(enemy, mark.clone(), 16);
    },
  },
  {
    id: 'warcry',
    isUnblockable: true,
    swing: 'roar',
    minRange: 0,
    maxRange: 30,
    weight: 1.5,
    cooldown: 16,
    windup: 0.5,
    strike: 1.0,
    recover: 0.4,
    swingPeak: 0.3,
    swingHitPoint: 0.4,
    isPhase2Only: true,
    onStart: () => (sfx.roar(), rumble(0.6, 0.2, 600)),
    onLand: (enemy) => {
      shockwave(enemy.position, 10, FIRE[1].clone());
      areaHit(enemy.position, 4, 10, enemy);
      for (let i = 0; i < 2; i++) {
        const angle = enemy.yaw + Math.PI + (i ? 0.7 : -0.7);
        const summoned = summonEnemy(
          'bandit',
          enemy.position.x + Math.sin(angle) * 3,
          enemy.position.z + Math.cos(angle) * 3,
          {
            elite: false,
          },
        );
        summoned.summoned = true;
        summoned.state = 'chase';
        fx.dust(summoned.position, 10);
      }
    },
  },
];
