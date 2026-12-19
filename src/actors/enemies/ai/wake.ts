// Waking up: sleepers and buried ghouls, clawing out of a grave, the "!" alert beat, and a boss's entrance roar.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { rumble } from '../../../core/input';
import { rng } from '../../../core/math';
import { damageNumber, feel, fx, shockwave } from '../../../game/fx';
import type { Enemy } from '../enemy';
import { onBossIntroHandler } from '../events';
import { faceToward, type AiFrame } from './frame';

/** Asleep (or buried): wait for the player to come close (and, unless buried, be seen). */
export function updateDormant(enemy: Enemy, frame: AiFrame) {
  if (enemy.isBuried) {
    enemy.root.visible = false;
    if (frame.isPlayerTargetable && frame.distanceToPlayer < 9) enemy.rise();
    return;
  }
  if (frame.isPlayerTargetable && frame.distanceToPlayer < 16 && enemy.canSeePlayer) enemy.awaken();
}

/** Clawing up out of the grave. */
export function updateRise(enemy: Enemy, frame: AiFrame) {
  const dt = frame.dt;
  const progress = Math.min(1, enemy.timeInState / 1.3);
  enemy.root.visible = true;
  if (rng() < 0.5) fx.dust(enemy.position, 2);
  if (enemy.timeInState > 0.1 && enemy.timeInState - dt <= 0.1) {
    fx.debris(enemy.position.clone().setY(enemy.position.y + 0.3), new THREE.Color(0x4a3a2a), 14, 5, 0.18);
    sfx.hiss();
  }
  faceToward(enemy, frame.toPlayer, 4, dt);
  enemy.riseProgress = progress;
  if (progress >= 1) {
    enemy.riseProgress = 1;
    enemy.setState('chase');
  }
}

/** Just spotted the player: turn to face them for a beat, then give chase. */
export function updateAlert(enemy: Enemy, frame: AiFrame) {
  faceToward(enemy, frame.toPlayer, 8, frame.dt);
  if (enemy.timeInState > 0.45) enemy.setState('chase');
}

/** Boss entrance: rise, roar, shockwave. */
export function updateBossIntro(enemy: Enemy, frame: AiFrame) {
  faceToward(enemy, frame.toPlayer, 3, frame.dt);
  if (!enemy.isIntroDone && enemy.timeInState > 0.5) {
    enemy.isIntroDone = true;
    const [name, subtitle] = enemy.def.boss!;
    damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.5, 0)), `${name}!`, 'crit');
    onBossIntroHandler?.(name, subtitle);
    shockwave(enemy.position, 12, new THREE.Color(4, 1.4, 0.4));
    fx.burst(
      enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.5, 0)),
      enemy.bossPalette()[1],
      60,
      8,
      0.18,
    );
    feel.addShake(0.9);
    (sfx.roar(), rumble(0.6, 0.2, 600));
  }
  if (enemy.timeInState > 2.4) enemy.setState('chase');
}
