// Posing the hips, torso and head: the pelvis twisting with the stride, a steady gaze with glances and looks at
// people, blinking, lips moving while speaking, and nods.
import { clamp, damp, lerp } from '../../core/math';
import { MOUTH_HEIGHT } from './proportions';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function poseHeadAndTorso(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const rig = humanoid.rig;
  const pose = humanoid.currentPose;
  const style = humanoid.style;
  const walkAmount = frame.walkAmount;
  // pelvis: twist with the stride, drop on the swinging side
  const hipRoll = Math.sin(humanoid.gaitPhase * Math.PI * 4) * 0.04 * walkAmount * (1 - frame.runAmount * 0.5);
  rig.hips.rotation.set(0, pose.hipYaw, hipRoll);
  // head: steady gaze (counter the torso twist), glances, looking at people and things
  if (state.look !== undefined) humanoid.glanceYaw = clamp(state.look, -1.25, 1.25);
  else if ((humanoid.glanceTimer -= dt) < 0) {
    humanoid.glanceTimer = 2 + Math.random() * 4;
    humanoid.glanceYaw = state.combat || walkAmount > 0.5 ? 0 : (Math.random() - 0.5) * 1.0;
  }
  humanoid.headYaw = lerp(humanoid.headYaw, humanoid.glanceYaw, damp(4, dt));
  humanoid.headPitch = lerp(humanoid.headPitch, clamp(state.lookPitch ?? 0, -0.5, 0.45), damp(4, dt));
  // the chest turns a little with a big look, so the head isn't doing it all
  const chestLook = humanoid.headYaw * 0.22 * (1 - frame.actionWeight) * (1 - frame.blockAmount);
  rig.torso.rotation.set(
    pose.torsoPitch + frame.breathe + humanoid.startStopLean,
    pose.torsoYaw - pose.hipYaw + chestLook,
    pose.torsoRoll - hipRoll * 0.7,
  );

  // blinking (now and then a double blink)
  if ((humanoid.blinkTimer -= dt) < 0) humanoid.blinkTimer = Math.random() < 0.15 ? 0.3 : 2 + Math.random() * 4;
  rig.eyes.scale.y = humanoid.blinkTimer < 0.13 ? 0.12 : 1;
  // lips: syllable-like flapping in bursts with little pauses
  let mouthOpenTarget = 0;
  const speak = state.speak ?? 0;
  if (speak > 0) {
    humanoid.speakTime += dt;
    const burst = Math.sin(humanoid.speakTime * 2.7) + Math.sin(humanoid.speakTime * 1.1 + 2) * 0.6;
    mouthOpenTarget = burst > -0.5 ? speak * (0.35 + 0.65 * Math.abs(Math.sin(humanoid.speakTime * 9.5))) : 0;
    frame.nod += speak * Math.sin(humanoid.speakTime * 2.3) * 0.035;
  }
  humanoid.mouthOpen = lerp(humanoid.mouthOpen, mouthOpenTarget, damp(30, dt));
  rig.mouth.position.y = MOUTH_HEIGHT - humanoid.mouthOpen * 0.02;

  const nod = frame.nod;
  const [fidgetYaw, fidgetPitch, fidgetRoll] = humanoid.fidgetHeadOffsets;
  rig.neck.rotation.set(
    -pose.torsoPitch * 0.45 + nod * 0.5 + humanoid.headPitch * 0.4 - style.stoop * 0.5 + fidgetPitch * 0.4,
    (humanoid.headYaw + fidgetYaw) * 0.32 - pose.torsoYaw * 0.45 - chestLook * 0.5,
    fidgetRoll * 0.4,
  );
  rig.head.rotation.set(
    -pose.torsoPitch * 0.25 + nod + humanoid.headPitch * 0.6 - style.stoop * 0.3 + fidgetPitch * 0.6,
    (humanoid.headYaw + fidgetYaw) * 0.48,
    fidgetRoll * 0.6 - pose.torsoRoll * 0.5,
  );
}
