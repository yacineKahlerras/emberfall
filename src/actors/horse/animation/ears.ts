// Ears: pricked toward the player, flicking at rest, one back to the rider, laid back at the gallop.
import { angleDelta, clamp, damp, lerp } from '../../../core/math';
import { game } from '../../../game/state';
import type { Horse } from '../horse';
import { ride } from '../ride-state';

export function animateEars(horse: Horse, dt: number, gallopWeight: number, shake: number) {
  const player = game.player;
  // ears: pricked, flicking about at rest, laid back at the gallop
  for (let i = 0; i < 2; i++) {
    if ((horse.earFlickTimers[i] -= dt) < 0) {
      horse.earFlickTimers[i] = 1.5 + Math.random() * 4;
      horse.earFlickAmounts[i] = 1;
    }
    horse.earFlickAmounts[i] = Math.max(0, horse.earFlickAmounts[i] - dt * 2.2);
    const ear = horse.ears[i],
      side = i === 0 ? 1 : -1;
    // ears swivel toward the player when near (and one turns back to listen to a rider)
    let wantYaw = 0;
    if (ride.isRiding) wantYaw = i === 0 ? (Math.sin(horse.animTime * 0.4) > 0.2 ? 1.2 : 0.1) : 0.15;
    else {
      const distToPlayer = horse.position.distanceTo(player.position);
      if (distToPlayer < 14)
        wantYaw =
          clamp(
            angleDelta(
              horse.yaw,
              Math.atan2(player.position.x - horse.position.x, player.position.z - horse.position.z),
            ) -
              horse.lookYaw * 0.8,
            -1.4,
            1.4,
          ) * (i === 0 ? 1 : 0.8);
    }
    horse.earYaw[i] = lerp(horse.earYaw[i], wantYaw, damp(5, dt));
    ear.rotation.x = -1.0 + gallopWeight * 0.55 + horse.earFlickAmounts[i] * 0.6 + Math.abs(horse.earYaw[i]) * 0.15;
    ear.rotation.y = horse.earYaw[i];
    ear.rotation.z = -side * (0.18 + horse.earFlickAmounts[i] * 0.5) + shake * 0.3;
  }
}
