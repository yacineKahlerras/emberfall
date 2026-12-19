// Starting and ending a fishing session: take out the rod at a spot, put it away again.
import { scene } from '../../core/engine';
import { sfx } from '../../core/audio';
import { cameraState } from '../camera';
import { game } from '../state';
import { ui } from '../ui';
import { session, spots, type Spot } from './state';
import { rod } from './rod';
import { fishGroup, bobber, fishingLine } from './line';
import { ripples } from './ripples';
import { fishHolder } from './fish-model';
import { fishHud, showReel, hudText } from './hud';

function isEnemyEngagedNearby() {
  const p = game.player.position;
  for (const e of game.enemies) if (e.engaged && e.position.distanceToSquared(p) < 32 * 32) return true;
  return false;
}

export function beginFishing(spot: Spot) {
  const player = game.player;
  if (session.phase !== 'off' || !player.alive || player.attacking || player.drinking) return;
  if (isEnemyEngagedNearby()) {
    ui.toast('Not with enemies about');
    return;
  }
  session.spot = spot;
  session.phase = 'draw';
  session.timeInPhase = 0;
  session.startPosition.copy(player.position);
  session.facingYaw = Math.atan2(spot.dir.x, spot.dir.z);
  session.lastHp = player.hp;
  session.cameraZoomBefore = cameraState.zoom;
  session.isFirstCast = true;
  player.isHandsBusy = true;
  for (const s of spots) s.interactable.enabled = false;
  player.model.rig.handR.add(rod);
  rod.visible = true;
  if (player.model.sword) player.model.sword.visible = false;
  if (player.model.shield) player.model.shield.visible = false;
  scene.add(fishGroup);
  fishHolder.visible = false;
  bobber.visible = false;
  fishingLine.visible = false;
  fishHud.classList.remove('hidden');
  showReel(false);
  hudText('Fishing', '');
  sfx.swoosh(0.7);
}

/** Put the rod away and give the knight his sword back (instantly when `now`). */
export function stopFishing(now = false) {
  if (session.phase === 'off') return;
  if (now) endFishing();
  else {
    session.phase = 'stow';
    session.timeInPhase = 0;
    bobber.visible = fishingLine.visible = fishHolder.visible = false;
    fishHud.classList.add('hidden');
  }
}
export function endFishing() {
  const player = game.player;
  session.phase = 'off';
  player.isHandsBusy = false;
  rod.visible = false;
  rod.removeFromParent();
  if (player.model.sword) player.model.sword.visible = true;
  if (player.model.shield) player.model.shield.visible = true;
  fishGroup.removeFromParent();
  for (const r of ripples) r.mesh.visible = false;
  fishHud.classList.add('hidden');
  for (const s of spots) s.interactable.enabled = true;
  cameraState.zoom = session.cameraZoomBefore || cameraState.zoom;
}

/** True while the knight has his rod out (other systems may want to stay quiet). */
export const isFishing = () => session.phase !== 'off';
