// A hoof touching down: a hoofbeat sound and a puff of dust.
import { clamp } from '../../../core/math';
import { fx } from '../../../game/fx';
import { game } from '../../../game/state';
import { emitStep } from '../../humanoid';
import type { Horse } from '../horse';
import { ride } from '../ride-state';
import { tempVector2 } from '../scratch';
import { HorseLeg } from '../types';

export function hoofFall(horse: Horse, leg: HorseLeg, footZ: number, groundY: number, speed: number) {
  const sinYaw = Math.sin(horse.yaw),
    cosYaw = Math.cos(horse.yaw),
    x = leg.pivot.position.x,
    z = footZ + 0.07;
  const hoofPos = tempVector2.set(
    horse.position.x + sinYaw * z + cosYaw * x,
    horse.position.y + groundY,
    horse.position.z + cosYaw * z - sinYaw * x,
  );
  const distToPlayer = hoofPos.distanceTo(game.player.position);
  const unusedLoudness = ride.isRiding ? 1 : clamp(1 - distToPlayer / 32, 0, 1);
  if (ride.isRiding || distToPlayer < 20) emitStep(hoofPos, 0.45 + 0.55 * clamp(speed / 12, 0, 1), 'horse');
  if (speed > 9 && !leg.isFront) fx.dust(hoofPos, speed > 12 ? 2 : 1);
  else if (speed > 6 && Math.random() < 0.25) fx.dust(hoofPos, 1);
}
