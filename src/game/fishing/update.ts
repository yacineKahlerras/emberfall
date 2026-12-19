// The per-frame fishing update: ripples and the catch card, then (while the rod is out) interruptions,
// facing the water, the phase step, the pose, and the line and bobber.
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { damp, angleDelta } from '../../core/math';
import { cameraState } from '../camera';
import { game } from '../state';
import { session, type FishingPhase } from './state';
import { updateRipples } from './ripples';
import { tickCatchCard } from './hud';
import { stopFishing } from './session';
import { stepPhase } from './phases';
import { updateRodPose } from './pose';
import { updateLineAndBobber } from './bobber-motion';

export function updateFishing(dt: number) {
  tickCatchCard(dt);
  updateRipples(dt);
  if (session.phase === 'off') return;
  session.timeInPhase += dt;
  if (stopIfDisturbed()) return;
  const clicked = input.pressed('Mouse0') || input.pressed('KeyF');
  const ePress = input.pressed('KeyE') && !(session.phase === 'draw' && session.timeInPhase < 0.1);

  faceTheWater(dt);

  // phase logic
  const tension = stepPhase(dt, clicked, ePress);
  if ((session.phase as FishingPhase) === 'off') return;

  updateRodPose(dt, tension);
  updateLineAndBobber(dt, tension);
}

/** Anything that breaks the calm puts the rod away. Returns true when this frame's update should stop here. */
function stopIfDisturbed(): boolean {
  const player = game.player;
  // anything that breaks the calm puts the rod away: a blow, walking off, a conversation, death
  const hasMoved = Math.hypot(input.moveAxis.x, input.moveAxis.y) > 0.3 || input.pressed('Space');
  const wasHurt = player.hp < session.lastHp - 0.01;
  session.lastHp = player.hp;
  if (!player.alive || game.mode === 'dead') {
    stopFishing(true);
    return true;
  }
  if (session.phase !== 'stow') {
    if (game.mode !== 'play' && game.mode !== 'menu') {
      stopFishing(true);
      return true;
    }
    if (wasHurt || hasMoved || player.position.distanceToSquared(session.startPosition) > 2.5) {
      if (session.phase === 'reel') sfx.snap();
      stopFishing(wasHurt || player.position.distanceToSquared(session.startPosition) > 2.5);
      if ((session.phase as FishingPhase) === 'off') return true;
    }
  }
  return false;
}

/** Stand facing the water, the camera settling into a wide, low framing. */
function faceTheWater(dt: number) {
  const player = game.player;
  // stand facing the water
  if (session.phase !== 'stow') {
    player.yaw += angleDelta(player.yaw, session.facingYaw) * damp(8, dt);
    player.model.root.rotation.y = player.yaw;
    // camera: a wider, lower framing out over the water, from just over the right shoulder
    const settle = session.phase === 'draw' || session.phase === 'cast' ? 3 : 1.1;
    cameraState.yaw += angleDelta(cameraState.yaw, session.facingYaw - 0.62) * damp(settle, dt);
    cameraState.pitch += (0.14 - cameraState.pitch) * damp(settle, dt);
    cameraState.zoom += (6.8 - cameraState.zoom) * damp(2, dt);
  }
}
