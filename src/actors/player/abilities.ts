// Starting the three abilities on the number keys: Ember Bolt (1 / R), Leap Slam (2 / X) and Flame Nova (3 / V).
// What each does once started lives in ember-bolt.ts, ground-slam.ts and nova.ts.
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { fx } from '../../game/fx';
import { ABILITIES } from './moves';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function startAbilities(player: Player, frame: PlayerFrame) {
  // --- Abilities ---
  if (frame.canFight && !frame.isBusy && player.blockAmount === 0) {
    const aim = frame.aimDirection;
    if ((input.pressed('Digit1') || input.pressed('KeyR')) && player.cooldowns[0] <= 0) {
      player.cooldowns[0] = ABILITIES[0].cd * player.cooldownMultiplier;
      player.startMove('cast', aim);
    } else if ((input.pressed('Digit2') || input.pressed('KeyX')) && player.cooldowns[1] <= 0 && player.isGrounded) {
      player.cooldowns[1] = ABILITIES[1].cd * player.cooldownMultiplier;
      const target = player.findSoftTarget(aim, 13, 0.9);
      const destination = target ? target.position.clone() : player.position.clone().addScaledVector(aim, 7);
      const flat = destination.clone().sub(player.position).setY(0);
      if (flat.length() > 0.1) player.yaw = Math.atan2(flat.x, flat.z);
      player.leapState = { time: 0, landedAt: -1, target: destination };
      player.verticalVelocity = 12;
      player.isGrounded = false;
      player.velocity.copy(flat.divideScalar(0.86));
      sfx.swoosh(0.5);
      fx.dust(player.position, 12);
    } else if ((input.pressed('Digit3') || input.pressed('KeyV')) && player.cooldowns[2] <= 0) {
      player.cooldowns[2] = ABILITIES[2].cd * player.cooldownMultiplier;
      player.startMove('nova', aim);
    }
  }
}
