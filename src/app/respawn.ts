// Death and respawn: after the player falls, show the death card, fade out, and wake them at the nearest found shrine.
import { ui } from '../game/ui';
import { game } from '../game/state';
import { snapCamera, cameraState } from '../game/camera';
import { shrines } from '../game/interact';
import { inCrypt } from '../world/crypt';
import { mausoleumDoor } from '../world/fen/graveyard';

let timeSinceDeath = 0;

// death → fade → respawn in town
export function updateDeathAndRespawn(realDt: number) {
  if (game.mode === 'dead') {
    timeSinceDeath += realDt;
    if (timeSinceDeath > 1.2) ui.death(true);
    if (timeSinceDeath > 3.6) ui.fade(true);
    if (timeSinceDeath > 4.4) {
      respawnAtNearestShrine();
      ui.death(false);
      ui.fade(false);
      timeSinceDeath = 0;
    }
  }
}

function respawnAtNearestShrine() {
  const fellAt = game.player.position.clone();
  // the barrow lies far off the map: measure from its door instead
  if (inCrypt(fellAt.x, fellAt.z)) fellAt.copy(mausoleumDoor.pos);
  game.player.respawn();
  // wake at the nearest shrine you have found (or in town)
  let bestDistance = game.player.position.distanceTo(fellAt);
  for (const shrine of shrines) {
    const distance = shrine.pos.distanceTo(fellAt);
    if (shrine.found && distance < bestDistance) {
      bestDistance = distance;
      game.player.teleport(shrine.pos.x + 2.5, shrine.pos.z + 2.5, Math.PI);
    }
  }
  cameraState.yaw = game.player.yaw;
  snapCamera();
}
