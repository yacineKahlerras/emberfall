// Leap Slam (ability 2) and the plunging air attack: both fly and then land in a ground slam.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { fx, feel, shockwave, FIRE } from '../../game/fx';
import { playerStrike } from '../../game/combat';
import { progress } from '../../game/progress';
import { MOVES } from './moves';
import type { PlayerFrame } from './types';
import type { Player } from './player';

/** In the air during a leap: keep the launch velocity, no steering. */
export function keepLeapMomentum(player: Player, frame: PlayerFrame) {
  frame.targetVelocity = player.velocity.clone();
  frame.acceleration = 0;
}

/** Plunge attack lands: finish the overhead swing with a slam. */
export function landPlungeAttack(player: Player) {
  // plunge attack lands
  if (player.isPlunging && player.isGrounded) {
    player.isPlunging = false;
    player.attackState = {
      move: 'overhead',
      time: MOVES.overhead.duration * 0.53,
      hitIndex: 1,
      isNextQueued: false,
      hasWhooshed: true,
      spinStart: 0,
    };
    groundSlam(player, 3.8, 22, false);
  }
}

/** Leap slam: slam on touching down, then recover for a moment. */
export function updateLeapSlam(player: Player, dt: number) {
  // leap slam
  if (player.leapState) {
    const leap = player.leapState;
    leap.time += dt;
    if (leap.landedAt < 0 && player.isGrounded && leap.time > 0.25) {
      leap.landedAt = leap.time;
      player.velocity.set(0, 0, 0);
      groundSlam(player, progress.level >= 10 ? 7 : 5.5, progress.level >= 10 ? 46 : 34, true);
    }
    if (leap.landedAt >= 0 && leap.time - leap.landedAt > 0.42) player.leapState = null;
  }
}

/** Landing impact for leap and plunge attacks. */
function groundSlam(player: Player, radius: number, damage: number, isFiery: boolean) {
  const at = player.position.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 1.2, 0, Math.cos(player.yaw) * 1.2));
  shockwave(at, radius * 1.3, isFiery ? FIRE[1].clone() : undefined);
  fx.debris(at, new THREE.Color(0x6a5a48), 18, 8, 0.25);
  fx.dust(at, 18);
  if (isFiery) {
    fx.explosion(at, radius * 0.6);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      fx.fire(
        at.clone().add(new THREE.Vector3(Math.cos(angle) * radius * 0.7, 0.2, Math.sin(angle) * radius * 0.7)),
        4,
        0.3,
        0.3,
      );
    }
  }
  feel.addShake(isFiery ? 0.8 : 0.5);
  sfx.slam();
  const hits = playerStrike(
    player.position,
    player.yaw,
    { damage, reach: radius, arc: Math.PI, knock: 13, heavy: true },
    player.totalDamageMultiplier,
  );
  if (hits) {
    player.comboHits += hits;
    player.comboHitsTimer = 2.2;
  }
}
