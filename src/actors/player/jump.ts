// Jumping (Space) and the vertical pull each frame: gravity on land, a floating spring at the surface when swimming.
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { fx } from '../../game/fx';
import { MARSH_WATER } from '../../world/layout';
import { GRAVITY, JUMP_SPEED, SWIM_FLOAT_DEPTH } from './constants';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function updateJumpAndGravity(player: Player, frame: PlayerFrame, dt: number) {
  // --- Jump & gravity ---
  if (
    frame.canActOnFoot &&
    !player.isSwimming &&
    input.pressed('Space') &&
    player.isGrounded &&
    !player.attackState &&
    !player.rollState &&
    !player.leapState
  ) {
    player.verticalVelocity = JUMP_SPEED;
    player.isGrounded = false;
    sfx.jump();
    fx.dust(player.position, 6);
  }
  if (player.isSwimming) {
    // float: a damped spring to the surface (a dive in plunges deep, then bobs back up), a gentle swell
    const bob = Math.sin(performance.now() * 0.0021) * 0.035;
    player.verticalVelocity +=
      ((MARSH_WATER - SWIM_FLOAT_DEPTH + bob - player.position.y) * 26 - player.verticalVelocity * 9) * dt;
  } else player.verticalVelocity -= GRAVITY * dt;
}
