// The knight's fishing pose: arms blended onto the rod hold, the cast wind-up and whip, cranking the reel,
// and the rod bending under the line's tension.
import { damp, lerp } from '../../core/math';
import { input } from '../../core/input';
import { game } from '../state';
import { session } from './state';
import { reelHandle, rodTipPivot } from './rod';

const playerRig = () => game.player.model.rig;
/** Blend the right arm (rod) and left hand onto a fishing pose after the body animation ran. */
function blendFishingPose(
  blend: number,
  shoulderX: number,
  shoulderY: number,
  shoulderZ: number,
  elbow: number,
  wrist: number,
  leftShoulderX: number,
  leftShoulderZ: number,
  leftElbow: number,
) {
  const rig = playerRig();
  rig.armR.rotation.set(
    lerp(rig.armR.rotation.x, shoulderX, blend),
    lerp(rig.armR.rotation.y, shoulderY, blend),
    lerp(rig.armR.rotation.z, shoulderZ, blend),
  );
  rig.elbowR.rotation.x = lerp(rig.elbowR.rotation.x, elbow, blend);
  rig.handR.rotation.set(
    lerp(rig.handR.rotation.x, wrist, blend),
    lerp(rig.handR.rotation.y, 0, blend),
    rig.handR.rotation.z * (1 - blend),
  );
  rig.armL.rotation.set(
    lerp(rig.armL.rotation.x, leftShoulderX, blend),
    lerp(rig.armL.rotation.y, 0, blend),
    lerp(rig.armL.rotation.z, leftShoulderZ, blend),
  );
  rig.elbowL.rotation.x = lerp(rig.elbowL.rotation.x, leftElbow, blend);
}

/** Pose the arms for the current phase and bend the rod. */
export function updateRodPose(dt: number, tension: number) {
  // --- pose: hold the rod out over the water; wind up and whip it forward to cast; crank the reel ---
  const want = session.phase === 'stow' ? 0 : 1;
  session.poseBlend += (want - session.poseBlend) * damp(10, dt);
  const time = game.time;
  // the rod lies along the hand's +Z: its pitch is roughly -(sx + el + wr) above level (0 = level, -1.57 = straight up)
  let shoulderX = -0.55,
    shoulderY = 0.05,
    shoulderZ = -0.05,
    elbow = -0.55,
    wrist = 0.32,
    leftElbow = -1.05;
  if (session.phase === 'cast' || session.phase === 'draw') {
    const progress = session.phase === 'draw' ? 0 : session.timeInPhase;
    const back = progress < 0.4 ? Math.sin((progress / 0.4) * Math.PI * 0.5) : Math.max(0, 1 - (progress - 0.4) / 0.14);
    const whip =
      progress < 0.4 ? 0 : progress < 0.54 ? (progress - 0.4) / 0.14 : Math.max(0, 1 - (progress - 0.54) / 0.5);
    shoulderX = lerp(shoulderX, -1.95, back) + whip * 0.25;
    elbow = lerp(elbow, -0.95, back) + whip * 0.15;
    wrist = lerp(wrist, 0.45, back) + whip * 0.3;
  } else if (session.phase === 'reel') {
    shoulderX = -0.75 - tension * 0.35 + Math.sin(time * 9) * 0.03 * session.surge;
    shoulderY = 0.05 + Math.sin(time * 2.3) * 0.12 * (1 - session.progress);
    elbow = -0.7 - tension * 0.25;
    wrist = 0.45 - tension * 0.1;
    leftElbow = -1.15 + (input.isDown('Mouse0') ? Math.sin(time * 18) * 0.18 : 0);
  } else if (session.phase === 'landed') {
    const blendAmount = Math.min(1, session.timeInPhase / 0.5);
    shoulderX = lerp(-0.75, -1.0, blendAmount);
    shoulderY = lerp(0.05, 0.8, blendAmount);
    elbow = -0.5;
    wrist = 0.45;
  } else {
    shoulderX += Math.sin(time * 1.3) * 0.02;
  }
  blendFishingPose(session.poseBlend, shoulderX, shoulderY, shoulderZ, elbow, wrist, -0.5, 0.28, leftElbow);
  reelHandle.rotation.x =
    session.phase === 'reel' && input.isDown('Mouse0') ? reelHandle.rotation.x + dt * 18 : reelHandle.rotation.x;
  // the rod bends with the line's tension (and a little whip on the cast)
  const wantBend =
    session.phase === 'reel'
      ? 0.15 + tension * 0.5 + session.surge * 0.15
      : session.phase === 'bite'
        ? 0.25
        : session.phase === 'landed'
          ? 0.3 * Math.max(0, 1 - session.timeInPhase)
          : 0.02;
  session.rodBend += (wantBend - session.rodBend) * damp(12, dt);
  rodTipPivot.rotation.x = session.rodBend;
}
