// The dodge roll (Q / Ctrl / C): starting one, and its burst of speed while it lasts.
import * as THREE from 'three';
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { fx } from '../../game/fx';
import { MOVES } from './moves';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function startDodgeRoll(player: Player, frame: PlayerFrame) {
  // --- Dodge roll ---
  const wantsRoll = frame.canFight && (input.pressed('KeyQ') || input.pressed('ControlLeft') || input.pressed('KeyC'));
  if (
    wantsRoll &&
    !player.rollState &&
    !player.leapState &&
    player.isGrounded &&
    (!player.attackState || player.attackState.time > MOVES[player.attackState.move].duration * 0.35)
  ) {
    const wish = frame.wishDirection;
    const direction = wish.lengthSq() ? wish.clone() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    player.rollState = { progress: 0, direction };
    player.attackState = null;
    player.drinkState = null;
    player.charge = 0;
    player.attackHeldTime = -1;
    player.yaw = Math.atan2(direction.x, direction.z);
    player.invulnerableTime = 0.4;
    sfx.roll();
  }
}

/** While rolling: fast along the roll direction, slowing toward the end. */
export function updateRoll(player: Player, frame: PlayerFrame, dt: number) {
  const roll = player.rollState!;
  roll.progress += dt / 0.55;
  frame.targetVelocity = roll.direction.clone().multiplyScalar(11 * (1 - roll.progress * roll.progress * 0.5));
  frame.acceleration = 30;
  if (roll.progress >= 1) {
    player.rollState = null;
    fx.dust(player.position, 5);
  }
}
