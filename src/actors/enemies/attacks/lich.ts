// Attack table for the Hollow King, the lich boss of the drowned chapel in Gloamfen.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { range, rng } from '../../../core/math';
import { FROST, feel, flashLight, fx, shockwave, telegraph } from '../../../game/fx';
import { game } from '../../../game/state';
import { areaHit, handPosition } from '../hits';
import { blinkBehind } from '../movement';
import { eruptSpikes } from '../spikes';
import { summonEnemy } from '../summon';
import type { EnemyAttack } from '../types';
import { castFrostBolts } from './gloamfen';

export const LICH_ATTACKS: EnemyAttack[] = [
  {
    id: 'volley',
    swing: 'staff',
    minRange: 0,
    maxRange: 22,
    weight: 3,
    cooldown: 2.4,
    windup: 0.8,
    strike: 0.25,
    recover: 0.6,
    swingPeak: 0.6,
    swingHitPoint: 0.72,
    turnRate: 6,
    onEachFrame: (enemy) => {
      if (enemy.humanoid?.staffOrb)
        fx.fire(enemy.humanoid.staffOrb.getWorldPosition(new THREE.Vector3()), 1, 0.06, 0.14, FROST);
    },
    onLand: (enemy) =>
      castFrostBolts(
        enemy,
        enemy.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3()),
        enemy.isEnraged ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.22, 0, 0.22],
        17,
        15,
      ),
  },
  {
    id: 'frostNova',
    isUnblockable: true,
    swing: 'nova',
    minRange: 0,
    maxRange: 6,
    weight: 2.5,
    cooldown: 5,
    windup: 1.0,
    strike: 0.4,
    recover: 0.8,
    swingPeak: 0.45,
    swingHitPoint: 0.55,
    onStart: (enemy) => telegraph(enemy.position, 6, 1.05, FROST[1].clone()),
    onLand: (enemy) => {
      shockwave(enemy.position, 12, FROST[0].clone());
      shockwave(enemy.position, 8, FROST[2].clone());
      fx.burst(enemy.position.clone().setY(enemy.position.y + 1), FROST[2], 80, 10, 0.14);
      flashLight(enemy.position.clone().setY(enemy.position.y + 2), FROST[1], 20, 0.5);
      feel.addShake(0.6);
      sfx.boom();
      areaHit(enemy.position, 6, 24, enemy);
    },
  },
  {
    id: 'spikes',
    isUnblockable: true,
    swing: 'staffSlam',
    minRange: 0,
    maxRange: 24,
    weight: 2.5,
    cooldown: 5,
    windup: 1.0,
    strike: 0.3,
    recover: 0.6,
    swingPeak: 0.55,
    swingHitPoint: 0.68,
    onStart: (enemy) => {
      const count = enemy.isEnraged ? 6 : 4;
      enemy.targetMarks = Array.from({ length: count }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-5, 5), 0, range(-5, 5))),
      );
      for (const mark of enemy.targetMarks) telegraph(mark, 2, 1.2, FROST[1].clone());
    },
    onLand: (enemy) => {
      for (const mark of enemy.targetMarks) {
        eruptSpikes(mark, 2, 'ice');
        areaHit(mark, 2, 18, enemy);
      }
      sfx.slam();
      feel.addShake(0.5);
    },
  },
  {
    id: 'raise',
    swing: 'roar',
    minRange: 0,
    maxRange: 30,
    weight: 1.5,
    cooldown: 15,
    windup: 1.0,
    strike: 0.6,
    recover: 0.6,
    swingPeak: 0.3,
    swingHitPoint: 0.4,
    onStart: () => (sfx.roar(), rumble(0.6, 0.2, 600)),
    onLand: (enemy) => {
      for (let i = 0; i < (enemy.isEnraged ? 3 : 2); i++) {
        const angle = rng() * Math.PI * 2;
        const summoned = summonEnemy(
          'ghoul',
          enemy.position.x + Math.sin(angle) * 4,
          enemy.position.z + Math.cos(angle) * 4,
          {
            elite: false,
            buried: true,
          },
        );
        summoned.summoned = true;
        summoned.rise();
      }
    },
  },
  {
    id: 'blinkStrike',
    swing: 'cast',
    minRange: 0,
    maxRange: 30,
    weight: 1.5,
    cooldown: 9,
    windup: 0.5,
    strike: 0.25,
    recover: 0.5,
    swingPeak: 0.42,
    swingHitPoint: 0.5,
    isPhase2Only: true,
    onStart: (enemy) => blinkBehind(enemy),
    onLand: (enemy) => castFrostBolts(enemy, handPosition(enemy, true), [-0.15, 0.15], 20, 14),
  },
];
