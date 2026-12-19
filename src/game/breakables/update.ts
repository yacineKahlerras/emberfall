// The per-frame update for breakables: place queued clusters once physics is ready, move the pieces,
// and bring smashed props back once the player is far away.
import { game } from '../state';
import { props, setPropPlaced } from './props';
import { updateShards } from './shards';
import { hasPendingClusters, resolveClusters } from './clusters';
import { RESPAWN_AFTER, RESPAWN_DIST } from './types';

// ---------- per frame ----------
let framesWaited = 0,
  respawnCheckTimer = 0;
export function updateBreakables(dt: number) {
  // wait two frames so the physics broad phase knows every static collider before placing clusters
  if (hasPendingClusters() && ++framesWaited > 2) resolveClusters();
  updateShards(dt);
  respawnCheckTimer -= dt;
  if (respawnCheckTimer > 0) return;
  respawnCheckTimer = 2;
  const playerPos = game.player.position;
  for (const prop of props) {
    if (!prop.broken) continue;
    prop.brokenTime += 2;
    if (
      prop.brokenTime > RESPAWN_AFTER &&
      (prop.x - playerPos.x) ** 2 + (prop.z - playerPos.z) ** 2 > RESPAWN_DIST ** 2
    ) {
      prop.broken = false;
      setPropPlaced(prop, true);
    }
  }
}
