// Whether a fire is safe to rest at: fires in enemy camps are theirs, and nobody may rest with foes about.
import { game } from '../state';
import { lockOn } from '../lockon';
import { interactables } from '../interact';
import { ENEMY_CAMP_RADIUS, SAFE_RADIUS } from './fire-data';
import { fires, type Fire } from './state';

let hasCheckedCamps = false;

/** Once every enemy has been placed, take the fires in their camps off the list. */
export function excludeEnemyCampsOnce() {
  if (!hasCheckedCamps && game.enemies.length) excludeEnemyCamps();
}

/** Fires an enemy band calls home are theirs (checked once, when every enemy has been placed). */
function excludeEnemyCamps() {
  hasCheckedCamps = true;
  for (const fire of fires) {
    if (
      game.enemies.some(
        (e) => !e.isBoss && Math.hypot(e.home.x - fire.pos.x, e.home.z - fire.pos.z) < ENEMY_CAMP_RADIUS,
      )
    ) {
      fire.it.enabled = false;
      const i = interactables.indexOf(fire.it);
      if (i >= 0) interactables.splice(i, 1);
    }
  }
}

/** A foe is fighting us, locked on, or awake near the fire. */
export function isThreatened(fire: Fire) {
  const playerPosition = game.player.position;
  if (lockOn.target) return true;
  return game.enemies.some(
    (e) =>
      e.alive &&
      ((e.engaged && e.position.distanceToSquared(playerPosition) < 45 * 45) ||
        (e.state !== 'dormant' && Math.hypot(e.position.x - fire.pos.x, e.position.z - fire.pos.z) < SAFE_RADIUS)),
  );
}
