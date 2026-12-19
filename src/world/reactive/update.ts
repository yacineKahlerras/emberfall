import { bowWave } from '../../core/audio';
import { game } from '../../game/state';
import { updateBreakables } from '../../game/breakables';
import { horse, isMounted } from '../../actors/horse';
import { distanceToLake, LAKE, MARSH } from '../layout';
import { flushDecals } from './decals';
import { isInWaterArea } from './surfaces';
import { tracks, trackingState, trackMover } from './tracks';
import { clamp01 } from './shared';

/** The per-frame driver: tracks the player, horse and nearby walkers, sets the bow-wave sound, uploads decals. */

const lastSwimPosition = { x: 0, z: 0 };
let forgetTimer = 0;

/** Call once per frame while playing (also runs the breakables). */
export function updateReactive(dt: number) {
  trackingState.frameNumber++;
  updateBreakables(dt);
  trackingState.bowWaveLoudness = 0;
  const player = game.player;
  const playerPosition = player.position;
  if (!isMounted()) trackMover(player, playerPosition, 0, dt, player.yaw);
  if (horse && (horse.position.x - playerPosition.x) ** 2 + (horse.position.z - playerPosition.z) ** 2 < 60 * 60)
    trackMover(horse, horse.position, 1, dt, horse.yaw);
  // everyone else only splashes, and only near you
  const isNearWater =
    isInWaterArea(playerPosition.x, playerPosition.z) ||
    distanceToLake(playerPosition.x, playerPosition.z) < LAKE.r + 40 ||
    (playerPosition.x - MARSH.x) ** 2 + (playerPosition.z - MARSH.z) ** 2 < (MARSH.r + 40) ** 2;
  if (isNearWater) {
    for (const npc of game.npcs)
      if (npc.position.distanceToSquared(playerPosition) < 900) trackMover(npc, npc.position, 2, dt);
    for (const enemy of game.enemies)
      if (enemy.alive && enemy.position.distanceToSquared(playerPosition) < 900)
        trackMover(enemy, enemy.position, 2, dt, undefined, true);
  }
  // a swimmer pushes a bow wave too (the wading track bows out once the water is over the head)
  if (player.isSwimming) {
    const swimSpeed =
      dt > 0 ? Math.hypot(playerPosition.x - lastSwimPosition.x, playerPosition.z - lastSwimPosition.z) / dt : 0;
    trackingState.bowWaveLoudness = Math.max(trackingState.bowWaveLoudness, clamp01((swimSpeed - 0.6) / 3.4) * 0.6);
  }
  lastSwimPosition.x = playerPosition.x;
  lastSwimPosition.z = playerPosition.z;
  bowWave(trackingState.bowWaveLoudness);
  flushDecals();
  // forget walkers not seen for a while (dead, far away)
  if ((forgetTimer -= dt) <= 0) {
    forgetTimer = 5;
    for (const [key, track] of tracks) if (trackingState.frameNumber - track.lastSeenFrame > 120) tracks.delete(key);
  }
}
