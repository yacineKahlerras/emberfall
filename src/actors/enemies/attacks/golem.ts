// Attack table for the Stone Warden, the golem boss guarding Ravenhold.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { range } from '../../../core/math';
import { feel, fx, shockwave, telegraph } from '../../../game/fx';
import { aimAtMovingPlayer, lobVelocity, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { areaHit, handPosition, meleeHit, pointAhead } from '../hits';
import type { EnemyAttack } from '../types';

export const GOLEM_ATTACKS: EnemyAttack[] = [
  {
    id: 'slam',
    swing: 'slam',
    minRange: 0,
    maxRange: 5,
    weight: 3,
    cooldown: 2,
    windup: 1.0,
    strike: 0.4,
    recover: 0.9,
    swingPeak: 0.6,
    swingHitPoint: 0.75,
    turnRate: 3,
    onStart: (enemy) => telegraph(pointAhead(enemy, 3), 4.8, 1.05),
    onLand: (enemy) => {
      const center = pointAhead(enemy, 3);
      shockwave(center, 9);
      fx.debris(center, new THREE.Color(0x8a7f70), 18, 8, 0.35);
      fx.dust(center, 16);
      feel.addShake(0.9);
      sfx.slam();
      areaHit(center, 4.8, enemy.isEnraged ? 30 : 24, enemy, false);
    },
  },
  {
    id: 'sweep',
    swing: 'sweep',
    minRange: 0,
    maxRange: 5.5,
    weight: 2,
    cooldown: 3,
    windup: 0.8,
    strike: 0.4,
    recover: 0.8,
    swingPeak: 0.55,
    swingHitPoint: 0.8,
    turnRate: 4,
    onLand: (enemy) => {
      shockwave(enemy.position, 11, new THREE.Color(2, 2, 3));
      feel.addShake(0.5);
      meleeHit(enemy, enemy.isEnraged ? 22 : 17, 5.4, Math.PI * 0.75);
    },
  },
  {
    id: 'hurl',
    swing: 'throwR',
    minRange: 7,
    maxRange: 26,
    weight: 2,
    cooldown: 5,
    windup: 1.0,
    strike: 0.3,
    recover: 0.7,
    swingPeak: 0.55,
    swingHitPoint: 0.62,
    turnRate: 5,
    onStart: (enemy) => {
      enemy.targetMark = aimAtMovingPlayer(enemy.position, 16, 0.6).setY(0);
      telegraph(enemy.targetMark, 2.6, 1.0 + enemy.position.distanceTo(enemy.targetMark) / 16);
    },
    onLand: (enemy) => {
      const from = handPosition(enemy).add(new THREE.Vector3(0, 0.6, 0));
      const to = enemy.targetMark!.clone().setY(heightAt(enemy.targetMark!.x, enemy.targetMark!.z));
      const flightTime = Math.max(0.7, from.distanceTo(to) / 16);
      spawnProjectile({
        kind: 'rock',
        owner: 'enemy',
        from,
        vel: lobVelocity(from, to, 18, flightTime),
        gravity: 18,
        damage: 22,
        splash: 2.6,
        size: 0.9,
        radius: 0.8,
        source: enemy,
      });
    },
  },
  {
    id: 'quake',
    isUnblockable: true,
    swing: 'slam',
    minRange: 0,
    maxRange: 9,
    weight: 1.5,
    cooldown: 9,
    windup: 1.3,
    strike: 0.4,
    recover: 1.0,
    swingPeak: 0.6,
    swingHitPoint: 0.75,
    onStart: (enemy) => telegraph(enemy.position, 8, 1.35, new THREE.Color(2.4, 1.0, 0.2)),
    onLand: (enemy) => {
      for (let i = 0; i < 3; i++)
        setTimeout(() => shockwave(enemy.position, 10 + i * 3, new THREE.Color(3, 1.5, 0.5)), i * 120);
      fx.debris(enemy.position, new THREE.Color(0x8a7f70), 30, 10, 0.4);
      feel.addShake(1.1);
      sfx.slam();
      areaHit(enemy.position, 8, 26, enemy);
    },
  },
  {
    id: 'meteor',
    isUnblockable: true,
    swing: 'roar',
    minRange: 0,
    maxRange: 30,
    weight: 2,
    cooldown: 10,
    windup: 1.2,
    strike: 0.6,
    recover: 0.6,
    swingPeak: 0.4,
    swingHitPoint: 0.5,
    isPhase2Only: true,
    onStart: (enemy) => {
      enemy.targetMarks = Array.from({ length: 5 }, (_, i) => {
        const target = game.player.position.clone().add(new THREE.Vector3(range(-5, 5), 0, range(-5, 5)));
        if (i === 0) target.copy(game.player.position);
        telegraph(target, 2.4, 1.7);
        return target;
      });
      (sfx.roar(), rumble(0.6, 0.2, 600));
    },
    onLand: (enemy) => {
      for (const mark of enemy.targetMarks) {
        const from = mark.clone().add(new THREE.Vector3(range(-4, 4), 22, range(-4, 4)));
        spawnProjectile({
          kind: 'rock',
          owner: 'enemy',
          from,
          vel: mark
            .clone()
            .setY(heightAt(mark.x, mark.z))
            .sub(from)
            .multiplyScalar(1 / 0.55),
          damage: 20,
          splash: 2.4,
          size: 0.8,
          radius: 0.7,
          source: enemy,
        });
      }
    },
  },
];
