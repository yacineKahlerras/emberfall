// Attack table for the Broodmother, the giant spider boss of Thornwood.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { range } from '../../../core/math';
import { VENOM, feel, fx, shockwave, telegraph } from '../../../game/fx';
import { aimAtMovingPlayer, lobVelocity, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { areaHit, meleeHit } from '../hits';
import { summonEnemy } from '../summon';
import type { EnemyAttack } from '../types';

export const BROOD_ATTACKS: EnemyAttack[] = [
  {
    id: 'fangs',
    minRange: 0,
    maxRange: 4.5,
    weight: 3,
    cooldown: 1.2,
    windup: 0.6,
    strike: 0.3,
    recover: 0.6,
    lungeSpeed: 6,
    onLand: (enemy) => meleeHit(enemy, 18, 4.2, 1.0),
  },
  {
    id: 'leap',
    minRange: 5,
    maxRange: 18,
    weight: 2,
    cooldown: 5,
    windup: 0.8,
    strike: 0.75,
    recover: 0.8,
    lungeSpeed: 14,
    hopSpeed: 9,
    turnRate: 8,
    onStart: (enemy) => {
      enemy.targetMark = game.player.position.clone();
      telegraph(enemy.targetMark, 4, 1.4, VENOM[1].clone());
      sfx.hiss();
    },
    onEachFrame: (enemy) => {
      if (!enemy.hasHitLanded && enemy.state === 'strike' && enemy.timeInState > 0.3 && enemy.isGrounded) {
        enemy.hasHitLanded = true;
        shockwave(enemy.position, 9, VENOM[1].clone());
        fx.dust(enemy.position, 20);
        feel.addShake(0.9);
        sfx.slam();
        areaHit(enemy.position, 4, 24, enemy, false);
      }
    },
  },
  {
    id: 'webs',
    minRange: 4,
    maxRange: 20,
    weight: 2,
    cooldown: 4.5,
    windup: 0.7,
    strike: 0.3,
    recover: 0.6,
    turnRate: 8,
    onLand: (enemy) => {
      const from = enemy.position
        .clone()
        .add(new THREE.Vector3(Math.sin(enemy.yaw) * 1.6, 1.4, Math.cos(enemy.yaw) * 1.6));
      const base = aimAtMovingPlayer(from, 17, 0.6).sub(from).normalize();
      for (const angle of enemy.isEnraged ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.25, 0, 0.25])
        spawnProjectile({
          kind: 'web',
          owner: 'enemy',
          from,
          vel: base
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
            .multiplyScalar(17),
          damage: 6,
          size: 0.4,
          source: enemy,
        });
    },
  },
  {
    id: 'venom',
    minRange: 3,
    maxRange: 20,
    weight: 2,
    cooldown: 6,
    windup: 0.8,
    strike: 0.3,
    recover: 0.6,
    turnRate: 6,
    onLand: (enemy) => {
      const from = enemy.position.clone().add(new THREE.Vector3(0, 1.8, 0));
      for (let i = 0; i < 4; i++) {
        const to = game.player.position.clone().add(new THREE.Vector3(range(-3.5, 3.5), 0, range(-3.5, 3.5)));
        to.y = heightAt(to.x, to.z);
        spawnProjectile({
          kind: 'seed',
          owner: 'enemy',
          from,
          vel: lobVelocity(from, to, 16, Math.max(0.8, from.distanceTo(to) / 12)),
          gravity: 16,
          damage: 14,
          splash: 2.2,
          size: 0.36,
          source: enemy,
        });
      }
    },
  },
  {
    id: 'brood',
    minRange: 0,
    maxRange: 30,
    weight: 1.5,
    cooldown: 14,
    windup: 1.2,
    strike: 0.4,
    recover: 0.6,
    isPhase2Only: true,
    onStart: () => sfx.hiss(),
    onLand: (enemy) => {
      for (let i = 0; i < 4; i++) {
        const angle = enemy.yaw + Math.PI + range(-1.2, 1.2);
        const summoned = summonEnemy(
          'spiderling',
          enemy.position.x + Math.sin(angle) * 2.5,
          enemy.position.z + Math.cos(angle) * 2.5,
        );
        summoned.state = 'chase';
        fx.burst(summoned.position.clone().setY(summoned.position.y + 0.4), VENOM[0], 10, 3, 0.1);
      }
    },
  },
];
