// Ember Bolt (ability 1): flames gather in the left hand, then a homing fire bolt (plus twin side bolts from level 4).
import * as THREE from 'three';
import { rng } from '../../core/math';
import { fx, flashLight, FIRE } from '../../game/fx';
import { progress as playerProgress } from '../../game/progress';
import { spawnProjectile } from '../../game/projectiles';
import type { AttackState } from './types';
import type { Player } from './player';

/** Runs every frame of a 'cast' move; progress is 0..1 through the move. */
export function updateEmberBoltCast(player: Player, attack: AttackState, progress: number) {
  if (attack.move === 'cast' && attack.hitIndex === 0 && progress >= 0.46) {
    attack.hitIndex = 1;
    const hand = new THREE.Vector3();
    player.model.rig.handL.getWorldPosition(hand);
    const facing = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const target = player.findSoftTarget(facing, 28, 0.6);
    const aim = target
      ? target.position
          .clone()
          .add(new THREE.Vector3(0, target.height * 0.5, 0))
          .sub(hand)
          .normalize()
      : facing.clone().setY(0.02).normalize();
    spawnProjectile({
      kind: 'bolt',
      owner: 'player',
      from: hand,
      vel: aim.clone().multiplyScalar(26),
      damage: Math.round(26 * player.totalDamageMultiplier),
      splash: 2.4,
      size: 0.32,
      homing: target,
      life: 2.5,
    });
    // level 4: twin side bolts that curve in on nearby foes
    if (playerProgress.level >= 4)
      for (const sideAngle of [-0.28, 0.28]) {
        const sideTarget = player.findSoftTarget(
          aim
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), sideAngle * 2)
            .setY(0)
            .normalize(),
          22,
          0.7,
        );
        spawnProjectile({
          kind: 'bolt',
          owner: 'player',
          from: hand,
          vel: aim
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), sideAngle)
            .multiplyScalar(24),
          damage: Math.round(16 * player.totalDamageMultiplier),
          splash: 1.8,
          size: 0.24,
          homing: sideTarget ?? target,
          life: 2.2,
        });
      }
    flashLight(hand, FIRE[1], 8, 0.2);
  }
  if (attack.move === 'cast' && progress < 0.46 && rng() < 0.4)
    fx.fire(player.model.rig.handL.getWorldPosition(new THREE.Vector3()), 1, 0.05, 0.1);
}
