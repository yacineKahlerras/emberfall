// A boss at half health enrages: a burst of its colour, a roar that knocks you back, then faster attacks.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { rumble } from '../../core/input';
import { damageNumber, feel, flashLight, fx, shockwave } from '../../game/fx';
import type { Enemy } from './enemy';
import { areaHit } from './hits';

export function enrageBoss(enemy: Enemy) {
  enemy.isEnraged = true;
  damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.6, 0)), 'ENRAGED', 'crit');
  const color = enemy.bossPalette()[1];
  fx.burst(enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.6, 0)), color, 70, 9, 0.2);
  shockwave(enemy.position, 14, color.clone());
  flashLight(enemy.position.clone().setY(enemy.position.y + 3), color, 30, 0.8);
  feel.addShake(0.8);
  (sfx.roar(), rumble(0.6, 0.2, 600));
  if (enemy.humanoid) enemy.humanoid.setGlow(1.8);
  // roar before going all out
  enemy.currentAttack = {
    id: 'roar',
    isUnblockable: true,
    swing: 'roar',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.3,
    strike: 0.9,
    recover: 0.4,
    swingPeak: 0.25,
    swingHitPoint: 0.4,
    onLand: (boss) => areaHit(boss.position, 4.5, 10, boss),
  };
  enemy.setState('windup');
}
