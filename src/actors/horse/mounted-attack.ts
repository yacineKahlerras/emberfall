// The mounted sword cut: starting it, its hit, and the blade trail.
import { sfx } from '../../core/audio';
import { input } from '../../core/input';
import { playerStrike } from '../../game/combat';
import { SwordTrail } from '../../game/fx';
import { game } from '../../game/state';
import { horse } from './instance';
import { mountState, ride } from './ride-state';
import { tempVector, tempVector2 } from './scratch';

export let mountedSlash: { elapsed: number; hasHit: boolean; isBackhand: boolean; hasWhooshed: boolean } | null = null;
export const SLASH_DURATION = 0.52;
const swordTrail = new SwordTrail();
let trailTimeLeft = 0;

export function updateMountedAttack(dt: number) {
  const activeHorse = horse!,
    player = game.player;
  const canSlash =
    ride.isRiding && !mountState.transition && ride.seatedBlend >= 1 && game.mode === 'play' && player.alive;
  if (canSlash && !mountedSlash && (input.pressed('Mouse0') || input.pressed('KeyF'))) {
    // cut toward the side the nearest foe is on (backhand across to the left)
    let isBackhand = false,
      nearestDist = 7;
    for (const e of game.enemies) {
      if (!e.canBeHit()) continue;
      const dx = e.position.x - activeHorse.position.x,
        dz = e.position.z - activeHorse.position.z,
        dist = Math.hypot(dx, dz);
      if (dist < nearestDist) {
        nearestDist = dist;
        isBackhand = dx * Math.cos(activeHorse.yaw) - dz * Math.sin(activeHorse.yaw) > 0;
      }
    }
    mountedSlash = { elapsed: 0, hasHit: false, isBackhand: isBackhand, hasWhooshed: false };
  }
  let isTrailActive = false;
  if (mountedSlash) {
    mountedSlash.elapsed += dt;
    const progress = mountedSlash.elapsed / SLASH_DURATION;
    if (!mountedSlash.hasWhooshed && progress > 0.26) {
      mountedSlash.hasWhooshed = true;
      sfx.swoosh(1.05);
    }
    if (!mountedSlash.hasHit && progress >= 0.42) {
      mountedSlash.hasHit = true;
      const isFast = activeHorse.groundSpeed > 9;
      const hits = playerStrike(
        activeHorse.position,
        activeHorse.yaw + (mountedSlash.isBackhand ? 0.75 : -0.75),
        {
          damage: Math.round(15 + activeHorse.groundSpeed * 0.9),
          reach: 3.4,
          arc: 1.15,
          knock: 6 + activeHorse.groundSpeed * 0.4,
          heavy: isFast,
        },
        player.totalDamageMultiplier,
      );
      if (hits) sfx.hit(isFast);
    }
    isTrailActive = progress > 0.2 && progress < 0.62;
    if (progress >= 1 || !ride.isRiding) mountedSlash = null;
  }
  if (ride.seatedBlend > 0 || mountedSlash) trailTimeLeft = 0.3;
  if ((trailTimeLeft -= dt) <= 0) return;
  player.model.root.updateMatrixWorld(true);
  swordTrail.update(
    dt,
    player.model.bladeBase.getWorldPosition(tempVector),
    player.model.bladeTip.getWorldPosition(tempVector2),
    isTrailActive,
  );
}
