// Moving on foot: walking and sprint speed, the quick pivot when reversing, which way the knight faces,
// and easing the velocity toward the target (or letting the horse steer).
import { input } from '../../core/input';
import { angleDelta, damp, lerp } from '../../core/math';
import { fx } from '../../game/fx';
import { emitStep } from '../humanoid';
import { rideSteer } from '../horse';
import { RUN_SPEED, WALK_SPEED, scratchPoint } from './constants';
import type { PlayerFrame } from './types';
import type { Player } from './player';

/** Sprinting, the target speed (slowed by blocking, charging, drinking, a hard landing) and the quick pivot. */
export function updateGroundSpeed(player: Player, frame: PlayerFrame, dt: number) {
  // --- Horizontal movement ---
  const wish = frame.wishDirection;
  frame.isRunHeld = input.sprintHeld(); // hold or toggle (pause menu)
  player.isSprinting =
    !frame.isRiding &&
    !player.isSwimming &&
    !player.mantleState &&
    frame.isRunHeld &&
    wish.lengthSq() > 0 &&
    !player.attackState &&
    !player.rollState &&
    !player.leapState &&
    player.isGrounded &&
    player.blockAmount === 0 &&
    player.attackHeldTime < 0;
  const slowFactor = player.slowTimer > 0 ? 0.45 : 1;
  let speed = (player.isSprinting ? RUN_SPEED : WALK_SPEED) * slowFactor;
  if (player.blockAmount > 0) speed = WALK_SPEED * 0.45;
  if (player.attackHeldTime >= 0 && player.charge > 0) speed = WALK_SPEED * 0.35;
  if (player.drinkState) speed = WALK_SPEED * 0.3;
  // a hard landing takes a beat to recover from
  if (player.landingSquash > 0.3) speed *= 1 - (player.landingSquash - 0.3) * 0.6;
  frame.targetVelocity = wish.clone().multiplyScalar(speed * (player.isSprinting ? 1 : frame.moveAmount));
  // ease into a run and ease out of it, rather than snapping to speed
  const currentSpeed = Math.hypot(player.velocity.x, player.velocity.z);
  frame.acceleration = player.isGrounded ? (speed > currentSpeed + 0.5 ? (player.isSprinting ? 6.5 : 9) : 11) : 3;
  // quick turn-around: reversing at speed plants a foot and pivots instead of drawing a wide arc
  player.pivotTimer = Math.max(0, player.pivotTimer - dt);
  if (
    frame.canFight &&
    player.isGrounded &&
    !frame.isBusy &&
    player.blockAmount === 0 &&
    currentSpeed > 4.5 &&
    wish.lengthSq() > 0 &&
    player.pivotTimer <= 0 &&
    (wish.x * player.velocity.x + wish.z * player.velocity.z) / currentSpeed < -0.55
  ) {
    player.pivotTimer = 0.26;
    player.velocity.multiplyScalar(0.25);
    player.yaw = Math.atan2(wish.x, wish.z);
    scratchPoint.set(player.position.x, player.position.y + 0.02, player.position.z);
    fx.dust(scratchPoint, currentSpeed > 7 ? 5 : 3);
    emitStep(scratchPoint, 0.8, 'player');
  }
}

/** Facing: toward input while moving; while blocking or charging, square up to the camera / target. */
export function updateFacing(player: Player, frame: PlayerFrame, dt: number) {
  const wish = frame.wishDirection;
  if (!player.attackState && !player.rollState && !player.leapState && frame.canActOnFoot) {
    if (player.drinkState) {
      if (wish.lengthSq() > 0) player.yaw += angleDelta(player.yaw, Math.atan2(wish.x, wish.z)) * damp(5, dt);
    } else if (player.blockAmount > 0 || player.charge > 0) {
      const target = player.findSoftTarget(frame.cameraForward, 8, 1.2);
      const faceDirection = target ? target.position.clone().sub(player.position).setY(0) : frame.cameraForward;
      player.yaw += angleDelta(player.yaw, Math.atan2(faceDirection.x, faceDirection.z)) * damp(10, dt);
    } else if (wish.lengthSq() > 0) {
      player.yaw += angleDelta(player.yaw, Math.atan2(wish.x, wish.z)) * damp(player.isSwimming ? 5 : 14, dt);
    }
  }
}

/** Ease the horizontal velocity toward the target (sluggish while reeling from a blow; the horse steers when mounted). */
export function applySteering(player: Player, frame: PlayerFrame, dt: number) {
  if (player.hurtAmount > 0.6 && !player.isSwimming) frame.acceleration = 2;
  // mounted, the horse sets the velocity
  if (frame.isRiding) rideSteer(dt, frame.wishDirection, frame.isRunHeld, player);
  else if (frame.acceleration > 0) {
    player.velocity.x = lerp(player.velocity.x, frame.targetVelocity.x, damp(frame.acceleration, dt));
    player.velocity.z = lerp(player.velocity.z, frame.targetVelocity.z, damp(frame.acceleration, dt));
  }
}
