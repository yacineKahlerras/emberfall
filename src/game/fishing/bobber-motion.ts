// Where the bobber (or the landed fish) is each frame, and the line drawn to it from the rod tip.
import { clamp, lerp } from '../../core/math';
import { game } from '../state';
import { WATER_LEVEL, session, rodTipPosition, anchorPoint, bobberPosition, scratchPoint, sidewaysDir } from './state';
import { rodTip } from './rod';
import { bobber, fishingLine, drawLine } from './line';
import { spawnRipple } from './ripples';
import { fishHolder } from './fish-model';

/** Move the bobber, line and fish for the current phase. */
export function updateLineAndBobber(dt: number, tension: number) {
  const player = game.player;
  const time = game.time;
  // --- rod tip, bobber, line ---
  player.model.root.updateMatrixWorld(true);
  rodTip.getWorldPosition(rodTipPosition);
  if (session.phase === 'cast' || session.phase === 'draw') {
    const progress = session.phase === 'draw' ? 0 : clamp((session.timeInPhase - 0.5) / 0.6, 0, 1);
    if (progress <= 0) bobberPosition.copy(rodTipPosition).y -= 0.6;
    else {
      anchorPoint.copy(rodTipPosition);
      bobberPosition.lerpVectors(anchorPoint, session.hookPosition, progress);
      bobberPosition.y = lerp(anchorPoint.y, WATER_LEVEL, progress) + Math.sin(progress * Math.PI) * 2.2;
    }
    bobber.position.copy(bobberPosition);
    drawLine(bobberPosition, progress > 0 ? 0.25 + progress * 0.4 : 0);
  } else if (session.phase === 'wait' || session.phase === 'bite') {
    session.bobberPlunge = Math.max(0, session.bobberPlunge - dt * (session.phase === 'bite' ? 0.4 : 1.8));
    const dip =
      session.bobberPlunge * (session.phase === 'bite' ? 0.16 + Math.sin(session.timeInPhase * 30) * 0.03 : 0.07);
    bobberPosition.copy(session.hookPosition);
    bobberPosition.y = WATER_LEVEL + 0.015 + Math.sin(time * 2.2) * 0.012 + Math.sin(time * 3.7 + 1) * 0.006 - dip;
    if (session.phase === 'bite') {
      bobberPosition.x += Math.sin(session.timeInPhase * 23) * 0.04;
      bobberPosition.z += Math.cos(session.timeInPhase * 19) * 0.04;
    }
    bobber.position.copy(bobberPosition);
    bobber.rotation.set(
      Math.sin(time * 1.7) * 0.12 + (session.phase === 'bite' ? 0.5 : 0),
      0,
      Math.sin(time * 2.3) * 0.12,
    );
    drawLine(bobberPosition, 0.6);
    if ((session.splashTimer -= dt) <= 0) {
      session.splashTimer = 1.6 + Math.random();
      if (session.phase === 'wait') spawnRipple(bobberPosition.x, bobberPosition.z, 0.55, 1.8, 0.35);
    }
  } else if (session.phase === 'reel') {
    // the fish comes in on a zig-zag, fighting side to side, the float dragged under
    sidewaysDir.set(session.spot!.dir.z, 0, -session.spot!.dir.x);
    anchorPoint.copy(player.position).addScaledVector(session.spot!.dir, 1.6);
    bobberPosition.lerpVectors(session.hookPosition, anchorPoint, session.progress * 0.85);
    bobberPosition.addScaledVector(
      sidewaysDir,
      Math.sin(session.timeInPhase * 1.9) * 1.4 * (1 - session.progress) +
        Math.sin(session.timeInPhase * 5.1) * 0.25 * session.surge,
    );
    bobberPosition.y = WATER_LEVEL - 0.06 - session.surge * 0.08;
    bobber.position.copy(bobberPosition);
    drawLine(bobberPosition, 0.15 * (1 - tension));
  } else if (session.phase === 'landed') {
    // swing the catch up out of the water to dangle in front of the knight
    // it leaves the water where it was reeled to and swings up to dangle under the rod tip
    const blendAmount = Math.min(1, session.timeInPhase / 0.7);
    anchorPoint.copy(rodTipPosition);
    anchorPoint.y -= 0.85;
    scratchPoint.copy(session.hookPosition).lerp(anchorPoint, 0.8).setY(WATER_LEVEL);
    bobberPosition.lerpVectors(scratchPoint, anchorPoint, blendAmount * blendAmount * (3 - 2 * blendAmount));
    bobberPosition.y += Math.sin(blendAmount * Math.PI) * 0.6;
    fishHolder.visible = true;
    bobber.visible = false;
    fishHolder.position.copy(bobberPosition);
    const flap = Math.max(0, 1 - session.timeInPhase / 2.4);
    fishHolder.rotation.set(
      Math.sin(session.timeInPhase * 7) * 0.25 * flap,
      session.facingYaw - 0.9 + Math.sin(session.timeInPhase * 2.2) * 0.6,
      Math.sin(session.timeInPhase * 11) * 0.35 * flap,
    );
    drawLine(bobberPosition, 0);
  } else if (session.phase === 'ready') {
    // a short length of line with the float swinging under the tip
    fishHolder.visible = session.timeInPhase < 0.35 && fishHolder.visible; // into the creel
    bobberPosition.copy(rodTipPosition);
    bobberPosition.y -= 0.9;
    bobberPosition.x += Math.sin(time * 1.4) * 0.05;
    if (fishHolder.visible) {
      fishHolder.position.copy(bobberPosition);
      fishHolder.scale.multiplyScalar(1 - dt * 8);
    } else bobber.visible = session.timeInPhase > 0.7; // after a snapped line, a fresh float is tied on
    bobber.position.copy(bobberPosition);
    bobber.position.y -= 0.06;
    fishingLine.visible = fishHolder.visible || session.timeInPhase > 0.7;
    drawLine(bobberPosition, 0);
  }
}
