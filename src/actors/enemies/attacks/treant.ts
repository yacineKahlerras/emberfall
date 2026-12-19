// Attack table for Old Mossroot, the treant boss of the Whispering Woods.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { range } from '../../../core/math';
import { VENOM, feel, fx, shockwave, telegraph } from '../../../game/fx';
import { lobVelocity, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { areaHit, handPosition, meleeHit, pointAhead } from '../hits';
import { eruptSpikes } from '../spikes';
import type { EnemyAttack } from '../types';

export const TREANT_ATTACKS: EnemyAttack[] = [
  {
    id: 'sweep',
    swing: 'sweep',
    minRange: 0,
    maxRange: 6,
    weight: 3,
    cooldown: 2,
    windup: 0.9,
    strike: 0.4,
    recover: 0.8,
    swingPeak: 0.55,
    swingHitPoint: 0.8,
    turnRate: 4,
    onLand: (enemy) => {
      shockwave(enemy.position, 12, VENOM[1].clone());
      feel.addShake(0.5);
      fx.burst(pointAhead(enemy, 3), new THREE.Color(0.4, 1.4, 0.3), 20, 6, 0.12, 6);
      meleeHit(enemy, enemy.isEnraged ? 22 : 17, 6.2, Math.PI * 0.75);
    },
  },
  {
    id: 'smash',
    swing: 'grab',
    minRange: 0,
    maxRange: 6,
    weight: 2,
    cooldown: 3,
    windup: 1.0,
    strike: 0.4,
    recover: 0.9,
    swingPeak: 0.6,
    swingHitPoint: 0.7,
    turnRate: 3,
    onStart: (enemy) => telegraph(pointAhead(enemy, 3.5), 3.8, 1.0),
    onLand: (enemy) => {
      const center = pointAhead(enemy, 3.5);
      shockwave(center, 8);
      fx.debris(center, new THREE.Color(0x5a4030), 16, 8, 0.3);
      feel.addShake(0.8);
      sfx.slam();
      areaHit(center, 3.8, 26, enemy, false);
    },
  },
  {
    id: 'roots',
    isUnblockable: true,
    swing: 'staffSlam',
    minRange: 0,
    maxRange: 22,
    weight: 3,
    cooldown: 5,
    windup: 1.0,
    strike: 0.3,
    recover: 0.6,
    swingPeak: 0.55,
    swingHitPoint: 0.68,
    onStart: (enemy) => {
      const count = enemy.isEnraged ? 5 : 3;
      enemy.targetMarks = Array.from({ length: count }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-4.5, 4.5), 0, range(-4.5, 4.5))),
      );
      for (const mark of enemy.targetMarks) telegraph(mark, 2.1, 1.25, new THREE.Color(1.2, 2.4, 0.3));
    },
    onLand: (enemy) => {
      for (const mark of enemy.targetMarks) {
        eruptSpikes(mark, 2.1, 'wood');
        areaHit(mark, 2.1, 18, enemy);
      }
      sfx.slam();
      feel.addShake(0.5);
    },
  },
  {
    id: 'seeds',
    swing: 'throwR',
    minRange: 6,
    maxRange: 24,
    weight: 2,
    cooldown: 6,
    windup: 0.9,
    strike: 0.3,
    recover: 0.6,
    swingPeak: 0.55,
    swingHitPoint: 0.62,
    turnRate: 5,
    onLand: (enemy) => {
      const from = handPosition(enemy).add(new THREE.Vector3(0, 0.5, 0));
      for (let i = 0; i < (enemy.isEnraged ? 5 : 3); i++) {
        const to = game.player.position.clone().add(new THREE.Vector3(range(-3, 3), 0, range(-3, 3)));
        to.y = heightAt(to.x, to.z);
        const flightTime = Math.max(0.8, from.distanceTo(to) / 13) * range(0.9, 1.15);
        spawnProjectile({
          kind: 'seed',
          owner: 'enemy',
          from,
          vel: lobVelocity(from, to, 16, flightTime),
          gravity: 16,
          damage: 14,
          splash: 2.2,
          size: 0.38,
          source: enemy,
        });
      }
    },
  },
  {
    id: 'thorns',
    isUnblockable: true,
    swing: 'roar',
    minRange: 0,
    maxRange: 10,
    weight: 2,
    cooldown: 11,
    windup: 1.3,
    strike: 0.6,
    recover: 0.6,
    swingPeak: 0.4,
    swingHitPoint: 0.5,
    isPhase2Only: true,
    onStart: (enemy) => {
      telegraph(enemy.position, 7.5, 1.35, new THREE.Color(1.2, 2.4, 0.3));
      (sfx.roar(), rumble(0.6, 0.2, 600));
    },
    onLand: (enemy) => {
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        eruptSpikes(
          enemy.position.clone().add(new THREE.Vector3(Math.cos(angle) * 4.5, 0, Math.sin(angle) * 4.5)),
          1.8,
          'wood',
        );
      }
      areaHit(enemy.position, 7.5, 24, enemy);
      feel.addShake(0.9);
      sfx.slam();
    },
  },
];
