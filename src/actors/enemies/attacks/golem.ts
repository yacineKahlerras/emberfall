// Attack table for the Stone Warden, the golem boss guarding Ravenhold.
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { range } from '../../../core/math';
import { feel, fx, shockwave, telegraph } from '../../../game/fx';
import { leadTarget, lob, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { areaHit, handPosition, meleeHit, pointAhead } from '../hits';
import type { EnemyAttack } from '../types';
import * as THREE from 'three';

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
    onStart: (e) => telegraph(pointAhead(e, 3), 4.8, 1.05),
    onLand: (e) => {
      const c = pointAhead(e, 3);
      shockwave(c, 9);
      fx.debris(c, new THREE.Color(0x8a7f70), 18, 8, 0.35);
      fx.dust(c, 16);
      feel.addShake(0.9);
      sfx.slam();
      areaHit(c, 4.8, e.isEnraged ? 30 : 24, e, false);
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
    onLand: (e) => {
      shockwave(e.position, 11, new THREE.Color(2, 2, 3));
      feel.addShake(0.5);
      meleeHit(e, e.isEnraged ? 22 : 17, 5.4, Math.PI * 0.75);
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
    onStart: (e) => {
      e.targetMark = leadTarget(e.position, 16, 0.6).setY(0);
      telegraph(e.targetMark, 2.6, 1.0 + e.position.distanceTo(e.targetMark) / 16);
    },
    onLand: (e) => {
      const from = handPosition(e).add(new THREE.Vector3(0, 0.6, 0));
      const to = e.targetMark!.clone().setY(heightAt(e.targetMark!.x, e.targetMark!.z));
      const t = Math.max(0.7, from.distanceTo(to) / 16);
      spawnProjectile({
        kind: 'rock',
        owner: 'enemy',
        from,
        vel: lob(from, to, 18, t),
        gravity: 18,
        damage: 22,
        splash: 2.6,
        size: 0.9,
        radius: 0.8,
        source: e,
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
    onStart: (e) => telegraph(e.position, 8, 1.35, new THREE.Color(2.4, 1.0, 0.2)),
    onLand: (e) => {
      for (let i = 0; i < 3; i++)
        setTimeout(() => shockwave(e.position, 10 + i * 3, new THREE.Color(3, 1.5, 0.5)), i * 120);
      fx.debris(e.position, new THREE.Color(0x8a7f70), 30, 10, 0.4);
      feel.addShake(1.1);
      sfx.slam();
      areaHit(e.position, 8, 26, e);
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
    onStart: (e) => {
      e.targetMarks = Array.from({ length: 5 }, (_, i) => {
        const p = game.player.position.clone().add(new THREE.Vector3(range(-5, 5), 0, range(-5, 5)));
        if (i === 0) p.copy(game.player.position);
        telegraph(p, 2.4, 1.7);
        return p;
      });
      (sfx.roar(), rumble(0.6, 0.2, 600));
    },
    onLand: (e) => {
      for (const m of e.targetMarks) {
        const from = m.clone().add(new THREE.Vector3(range(-4, 4), 22, range(-4, 4)));
        spawnProjectile({
          kind: 'rock',
          owner: 'enemy',
          from,
          vel: m
            .clone()
            .setY(heightAt(m.x, m.z))
            .sub(from)
            .multiplyScalar(1 / 0.55),
          damage: 20,
          splash: 2.4,
          size: 0.8,
          radius: 0.7,
          source: e,
        });
      }
    },
  },
];
