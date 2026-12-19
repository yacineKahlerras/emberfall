// Easing the body toward the target pose, then posing the arms: breathing, the start / stop lean, the carried
// blade bouncing with the hips, and the shield turning to face forward when blocking.
import { clamp, damp, lerp } from '../../core/math';
import { POSE_KEYS } from './pose';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function poseArms(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const rig = humanoid.rig;
  const target = frame.target;
  const actionWeight = frame.actionWeight,
    blockAmount = frame.blockAmount;
  // --- Smooth toward the target ---
  const pose = humanoid.currentPose;
  const follow = state.action && state.actionWeight ? damp(32, dt) : state.land ? damp(26, dt) : damp(12, dt);
  for (const key of POSE_KEYS) pose[key] = lerp(pose[key], target[key], follow);

  // start / stop lean: the chest leans into a start, and on stopping momentum carries it forward
  // past upright before it settles back (an underdamped spring)
  const isGrounded = state.grounded && state.roll === undefined && state.dead === undefined;
  const leanWant = isGrounded
    ? clamp(humanoid.acceleration > 0 ? humanoid.acceleration * 0.016 : -humanoid.acceleration * 0.024, 0, 0.2) *
      (1 - actionWeight) *
      (1 - frame.sitAmount)
    : 0;
  humanoid.startStopLeanVelocity +=
    ((leanWant - humanoid.startStopLean) * 95 - humanoid.startStopLeanVelocity * 10) * dt;
  humanoid.startStopLean += humanoid.startStopLeanVelocity * dt;

  humanoid.breathPhase += dt * (2.1 + humanoid.exertion * 3.2 + frame.limp * 1.2);
  const breathe = Math.sin(humanoid.breathPhase) * (0.018 + humanoid.exertion * 0.03 + frame.limp * 0.015);
  rig.armR.rotation.set(pose.rightShoulderX, pose.rightShoulderY, pose.rightShoulderZ - breathe * 0.4);
  rig.elbowR.rotation.x = pose.rightElbow;
  // a staff is held upright at rest, and swung like a weapon in actions
  const staffBias = humanoid.look.sword === 'staff' ? -1.3 * (1 - actionWeight) : 0;
  rig.handR.rotation.set(pose.rightWristPitch + staffBias, pose.rightWristTwist, 0);
  // the hips' bob makes a carried blade and shield bounce a little and settle
  const hipVelocity = (humanoid.hipHeight - humanoid.previousHipHeight) / Math.max(dt, 1e-4);
  humanoid.previousHipHeight = humanoid.hipHeight;
  humanoid.carrySwayVelocity +=
    (-humanoid.carrySway * 160 - humanoid.carrySwayVelocity * 9 - clamp(hipVelocity, -3, 3) * 2.2) * dt;
  humanoid.carrySway = clamp(humanoid.carrySway + humanoid.carrySwayVelocity * dt, -0.2, 0.2);
  if (frame.hasBlade && humanoid.sword && !humanoid.isSwordStowed)
    humanoid.sword.rotation.x = humanoid.carrySway * (1 - actionWeight) * (1 - blockAmount);
  if (humanoid.shield && humanoid.shieldHolder) {
    humanoid.shieldBlockBlend = lerp(humanoid.shieldBlockBlend, blockAmount, damp(16, dt));
    // carried flat against the forearm, point down; turned to face forward when blocking
    humanoid.shield.rotation.y = lerp(-Math.PI / 2, 0, humanoid.shieldBlockBlend);
    humanoid.shield.rotation.z = humanoid.carrySway * 0.5 * (1 - humanoid.shieldBlockBlend);
    humanoid.shieldHolder.rotation.z = (Math.PI / 2) * (1 - humanoid.shieldBlockBlend);
  }
  rig.armL.rotation.set(pose.leftShoulderX + breathe * 0.5, pose.leftShoulderY, pose.leftShoulderZ + breathe * 0.4);
  rig.elbowL.rotation.x = pose.leftElbow;
  rig.handL.rotation.set(0.2, 0, 0);
  frame.breathe = breathe;
  frame.hipVelocity = hipVelocity;
}
