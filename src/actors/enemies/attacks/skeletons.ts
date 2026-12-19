// Attack tables for the risen dead of Ravenhold: skeletons, shield skeletons, archers and mages.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { range } from '../../../core/math';
import { FIRE, flashLight, fx, telegraph } from '../../../game/fx';
import { aimAtMovingPlayer, lobVelocity, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { areaHit, handPosition, meleeHit, pointAhead } from '../hits';
import type { EnemyAttack } from '../types';

const SKELETON_SLASH: EnemyAttack = {
  id: 'slash',
  swing: 'slashR',
  minRange: 0,
  maxRange: 2.4,
  weight: 3,
  cooldown: 0,
  windup: 0.55,
  strike: 0.32,
  recover: 0.55,
  swingPeak: 0.27,
  swingHitPoint: 0.45,
  onLand: (enemy) => meleeHit(enemy, 12, 2.5),
};
export const SKELETON_ATTACKS: EnemyAttack[] = [
  SKELETON_SLASH,
  {
    id: 'over',
    swing: 'overhead',
    minRange: 0,
    maxRange: 2.5,
    weight: 2,
    cooldown: 2,
    windup: 0.7,
    strike: 0.35,
    recover: 0.75,
    swingPeak: 0.44,
    swingHitPoint: 0.6,
    onLand: (enemy) => {
      meleeHit(enemy, 18, 2.7, 1.0);
      fx.dust(pointAhead(enemy, 1.8), 6);
    },
  },
  {
    id: 'lunge',
    swing: 'lunge',
    minRange: 2.2,
    maxRange: 5.5,
    weight: 2,
    cooldown: 4,
    windup: 0.6,
    strike: 0.35,
    recover: 0.6,
    swingPeak: 0.45,
    swingHitPoint: 0.6,
    lungeSpeed: 11,
    onLand: (enemy) => meleeHit(enemy, 15, 2.2, 0.9),
  },
  {
    id: 'combo1',
    swing: 'slashR',
    minRange: 0,
    maxRange: 2.3,
    weight: 1.5,
    cooldown: 6,
    windup: 0.5,
    strike: 0.26,
    recover: 0.08,
    swingPeak: 0.27,
    swingHitPoint: 0.45,
    chainsInto: 'combo2',
    onLand: (enemy) => meleeHit(enemy, 9, 2.5),
  },
  {
    id: 'combo2',
    swing: 'slashL',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.14,
    strike: 0.26,
    recover: 0.08,
    swingPeak: 0.24,
    swingHitPoint: 0.45,
    lungeSpeed: 4,
    chainsInto: 'combo3',
    onLand: (enemy) => meleeHit(enemy, 9, 2.5),
  },
  {
    id: 'combo3',
    swing: 'thrust',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.22,
    strike: 0.3,
    recover: 0.7,
    swingPeak: 0.3,
    swingHitPoint: 0.5,
    lungeSpeed: 7,
    onLand: (enemy) => meleeHit(enemy, 14, 3.0, 0.7),
  },
  {
    id: 'throw',
    swing: 'throwR',
    minRange: 5.5,
    maxRange: 14,
    weight: 2,
    cooldown: 4.5,
    windup: 0.65,
    strike: 0.3,
    recover: 0.5,
    swingPeak: 0.55,
    swingHitPoint: 0.62,
    onLand: (enemy) => {
      const from = handPosition(enemy);
      spawnProjectile({
        kind: 'bone',
        owner: 'enemy',
        from,
        vel: lobVelocity(from, aimAtMovingPlayer(from, 14, 0.6), 14, from.distanceTo(game.player.position) / 14),
        gravity: 14,
        damage: 10,
        size: 0.3,
        source: enemy,
      });
    },
  },
];
export const SHIELD_SKELETON_ATTACKS: EnemyAttack[] = [
  { ...SKELETON_SLASH, weight: 2 },
  {
    id: 'bash',
    swing: 'bash',
    minRange: 0,
    maxRange: 2.4,
    weight: 2,
    cooldown: 3,
    windup: 0.6,
    strike: 0.3,
    recover: 0.6,
    swingPeak: 0.4,
    swingHitPoint: 0.55,
    lungeSpeed: 7,
    onLand: (enemy) => {
      if (meleeHit(enemy, 10, 2.3, 1.0))
        game.player.velocity.addScaledVector(new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw)), 9);
    },
  },
  {
    id: 'over',
    swing: 'overhead',
    minRange: 0,
    maxRange: 2.5,
    weight: 1.5,
    cooldown: 3,
    windup: 0.75,
    strike: 0.35,
    recover: 0.8,
    swingPeak: 0.44,
    swingHitPoint: 0.6,
    onLand: (enemy) => meleeHit(enemy, 20, 2.7, 1.0),
  },
];
export const ARCHER_ATTACKS: EnemyAttack[] = [
  {
    id: 'shot',
    swing: 'bow',
    minRange: 3,
    maxRange: 24,
    weight: 3,
    cooldown: 1.2,
    windup: 0.95,
    strike: 0.2,
    recover: 0.6,
    swingPeak: 0.8,
    swingHitPoint: 0.82,
    turnRate: 10,
    onLand: (enemy) => {
      const from = handPosition(enemy, true).add(new THREE.Vector3(0, 0.1, 0));
      const to = aimAtMovingPlayer(from, 30, 0.85);
      spawnProjectile({
        kind: 'arrow',
        owner: 'enemy',
        from,
        vel: to
          .sub(from)
          .normalize()
          .multiplyScalar(30)
          .add(new THREE.Vector3(0, 0.8, 0)),
        gravity: 3,
        damage: 11,
        radius: 0.15,
        source: enemy,
      });
    },
  },
  {
    id: 'volley',
    swing: 'bow',
    minRange: 5,
    maxRange: 22,
    weight: 1,
    cooldown: 6,
    windup: 1.2,
    strike: 0.2,
    recover: 0.8,
    swingPeak: 0.8,
    swingHitPoint: 0.82,
    turnRate: 6,
    onLand: (enemy) => {
      const from = handPosition(enemy, true).add(new THREE.Vector3(0, 0.1, 0));
      const base = aimAtMovingPlayer(from, 28, 0.7).sub(from).normalize();
      for (const angle of [-0.14, 0, 0.14])
        spawnProjectile({
          kind: 'arrow',
          owner: 'enemy',
          from,
          vel: base
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
            .multiplyScalar(28)
            .add(new THREE.Vector3(0, 0.8, 0)),
          gravity: 3,
          damage: 9,
          radius: 0.15,
          source: enemy,
        });
    },
  },
  {
    id: 'smack',
    swing: 'slashL',
    minRange: 0,
    maxRange: 2.2,
    weight: 2,
    cooldown: 1.5,
    windup: 0.4,
    strike: 0.25,
    recover: 0.6,
    swingPeak: 0.24,
    swingHitPoint: 0.45,
    onLand: (enemy) => meleeHit(enemy, 8, 2.2),
  },
];
export const MAGE_ATTACKS: EnemyAttack[] = [
  {
    id: 'fireball',
    swing: 'staff',
    minRange: 3,
    maxRange: 20,
    weight: 3,
    cooldown: 2.2,
    windup: 0.75,
    strike: 0.25,
    recover: 0.6,
    swingPeak: 0.6,
    swingHitPoint: 0.72,
    turnRate: 8,
    onStart: (enemy) => flashLight(enemy.position.clone().setY(enemy.position.y + 2), FIRE[1], 6, 0.75),
    onEachFrame: (enemy) => {
      if (enemy.humanoid?.staffOrb)
        fx.fire(enemy.humanoid.staffOrb.getWorldPosition(new THREE.Vector3()), 1, 0.05, 0.12);
    },
    onLand: (enemy) => {
      const from = enemy.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3());
      const to = aimAtMovingPlayer(from, 17, 0.7);
      spawnProjectile({
        kind: 'fire',
        owner: 'enemy',
        from,
        vel: to.sub(from).normalize().multiplyScalar(17),
        damage: 16,
        splash: 2.2,
        size: 0.4,
        source: enemy,
      });
    },
  },
  {
    id: 'triple',
    swing: 'staff',
    minRange: 4,
    maxRange: 18,
    weight: 1.2,
    cooldown: 7,
    windup: 1.0,
    strike: 0.25,
    recover: 0.8,
    swingPeak: 0.6,
    swingHitPoint: 0.72,
    turnRate: 6,
    onLand: (enemy) => {
      const from = enemy.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3());
      const base = aimAtMovingPlayer(from, 15, 0.5).sub(from).normalize();
      for (const angle of [-0.25, 0, 0.25])
        spawnProjectile({
          kind: 'fire',
          owner: 'enemy',
          from,
          vel: base
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
            .multiplyScalar(15),
          damage: 13,
          splash: 2,
          size: 0.35,
          source: enemy,
        });
    },
  },
  {
    id: 'pillar',
    isUnblockable: true,
    swing: 'staffSlam',
    minRange: 0,
    maxRange: 14,
    weight: 1.5,
    cooldown: 6,
    windup: 1.1,
    strike: 0.25,
    recover: 0.7,
    swingPeak: 0.55,
    swingHitPoint: 0.68,
    onStart: (enemy) => {
      enemy.targetMark = game.player.position.clone();
      telegraph(enemy.targetMark, 2.6, 1.15, FIRE[2].clone().multiplyScalar(0.6));
    },
    onLand: (enemy) => {
      const at = enemy.targetMark!;
      fx.explosion(at.clone().setY(heightAt(at.x, at.z) + 0.3), 2.6);
      for (let i = 0; i < 20; i++)
        fx.fire(at.clone().add(new THREE.Vector3(range(-1.5, 1.5), 0.3, range(-1.5, 1.5))), 2, 0.2, 0.35);
      sfx.boom();
      areaHit(at, 2.6, 20, enemy);
    },
  },
];
