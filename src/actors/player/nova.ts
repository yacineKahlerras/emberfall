// Flame Nova (ability 3): fire gathers in both hands, then a ring of fire bursts outward (wider from level 7).
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { range } from '../../core/math';
import { fx, feel, shockwave, flashLight, FIRE } from '../../game/fx';
import { playerStrike } from '../../game/combat';
import { progress as playerProgress } from '../../game/progress';
import type { AttackState } from './types';
import type { Player } from './player';

/** Runs every frame of a 'nova' move; progress is 0..1 through the move. */
export function updateFlameNovaCast(player: Player, attack: AttackState, progress: number) {
  if (attack.move === 'nova' && attack.hitIndex === 0 && progress >= 0.5) {
    attack.hitIndex = 1;
    flameNova(player);
  }
  if (attack.move === 'nova' && progress < 0.5) {
    const rightHand = player.model.rig.handR.getWorldPosition(new THREE.Vector3());
    fx.fire(rightHand, 2, 0.1, 0.14);
    fx.fire(player.model.rig.handL.getWorldPosition(new THREE.Vector3()), 2, 0.1, 0.14);
  }
}

/** Flame nova: a ring of fire bursts outward. */
function flameNova(player: Player) {
  const center = player.position.clone().add(new THREE.Vector3(0, 0.6, 0));
  flashLight(center, FIRE[1], 16, 0.5);
  sfx.boom();
  feel.addShake(0.7);
  shockwave(player.position, 9, FIRE[1].clone());
  shockwave(player.position, 6, FIRE[0].clone());
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2 + range(-0.05, 0.05);
    const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    fx.fire(center.clone().addScaledVector(outward, 1.2), 1, 0.15, 0.25);
    fx.burst(center.clone().addScaledVector(outward, 1), FIRE[i % 3], 1, 9, 0.16, -2);
  }
  fx.explosion(center, 3.2);
  // level 7: a wider, hotter nova
  const isBig = playerProgress.level >= 7;
  if (isBig) {
    shockwave(player.position, 12, FIRE[0].clone());
    fx.explosion(center, 4.2);
  }
  const hits = playerStrike(
    player.position,
    player.yaw,
    { damage: isBig ? 40 : 30, reach: isBig ? 8.5 : 6.5, arc: Math.PI, knock: 16, heavy: true },
    player.totalDamageMultiplier,
  );
  if (hits) {
    player.comboHits += hits;
    player.comboHitsTimer = 2.2;
  }
}
