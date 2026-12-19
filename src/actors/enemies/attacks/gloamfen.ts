// Attack tables for the restless dead of Gloamfen: ghouls, wraiths and the Hollow King (lich).
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { range, rng } from '../../../core/math';
import { FROST, feel, flashLight, fx, shockwave, telegraph } from '../../../game/fx';
import { leadTarget, spawnProjectile } from '../../../game/projectiles';
import { game } from '../../../game/state';
import type { Enemy } from '../enemy';
import { areaHit, handPosition, meleeHit } from '../hits';
import { blinkBehind } from '../movement';
import { summonEnemy } from '../summon';
import { eruptSpikes } from '../spikes';
import type { EnemyAttack } from '../types';
import * as THREE from 'three';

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
    onLand: (e) => meleeHit(e, 9, 2.2),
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
    onLand: (e) => meleeHit(e, 7, 2.2),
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
    onLand: (e) => meleeHit(e, 7, 2.2),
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
    onLand: (e) => meleeHit(e, 10, 2.3),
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
    onEachFrame: (e) => {
      if (!e.hasHitLanded && e.state === 'strike' && e.distanceToPlayer < 1.7) {
        e.hasHitLanded = true;
        meleeHit(e, 13, 2.2, Math.PI);
      }
    },
  },
];
export const castFrostBolts = (e: Enemy, from: THREE.Vector3, spread: number[], speed: number, dmg: number) => {
  const base = leadTarget(from, speed, 0.6).sub(from).normalize();
  for (const a of spread)
    spawnProjectile({
      kind: 'frost',
      owner: 'enemy',
      from,
      vel: base
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), a)
        .multiplyScalar(speed),
      damage: dmg,
      splash: 1.6,
      size: 0.34,
      source: e,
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
    onEachFrame: (e) => {
      if (rng() < 0.5) fx.fire(handPosition(e, true), 1, 0.04, 0.1, FROST);
    },
    onLand: (e) => castFrostBolts(e, handPosition(e, true), [0], 16, 13),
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
    onLand: (e) => castFrostBolts(e, handPosition(e, true), [-0.3, -0.1, 0.1, 0.3], 14, 10),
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
    onStart: (e) => telegraph(e.position, 4, 0.85, FROST[1].clone()),
    onLand: (e) => {
      shockwave(e.position, 7, FROST[0].clone());
      fx.burst(e.position.clone().setY(e.position.y + 1.2), FROST[2], 40, 6, 0.12);
      areaHit(e.position, 4, 14, e);
      sfx.hiss();
    },
  },
];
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
    onEachFrame: (e) => {
      if (e.humanoid?.staffOrb)
        fx.fire(e.humanoid.staffOrb.getWorldPosition(new THREE.Vector3()), 1, 0.06, 0.14, FROST);
    },
    onLand: (e) =>
      castFrostBolts(
        e,
        e.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3()),
        e.isEnraged ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.22, 0, 0.22],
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
    onStart: (e) => telegraph(e.position, 6, 1.05, FROST[1].clone()),
    onLand: (e) => {
      shockwave(e.position, 12, FROST[0].clone());
      shockwave(e.position, 8, FROST[2].clone());
      fx.burst(e.position.clone().setY(e.position.y + 1), FROST[2], 80, 10, 0.14);
      flashLight(e.position.clone().setY(e.position.y + 2), FROST[1], 20, 0.5);
      feel.addShake(0.6);
      sfx.boom();
      areaHit(e.position, 6, 24, e);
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
    onStart: (e) => {
      const n = e.isEnraged ? 6 : 4;
      e.targetMarks = Array.from({ length: n }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-5, 5), 0, range(-5, 5))),
      );
      for (const m of e.targetMarks) telegraph(m, 2, 1.2, FROST[1].clone());
    },
    onLand: (e) => {
      for (const m of e.targetMarks) {
        eruptSpikes(m, 2, 'ice');
        areaHit(m, 2, 18, e);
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
    onLand: (e) => {
      for (let i = 0; i < (e.isEnraged ? 3 : 2); i++) {
        const a = rng() * Math.PI * 2;
        const s = summonEnemy('ghoul', e.position.x + Math.sin(a) * 4, e.position.z + Math.cos(a) * 4, {
          elite: false,
          buried: true,
        });
        s.summoned = true;
        s.rise();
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
    onStart: (e) => blinkBehind(e),
    onLand: (e) => castFrostBolts(e, handPosition(e, true), [-0.15, 0.15], 20, 14),
  },
];
