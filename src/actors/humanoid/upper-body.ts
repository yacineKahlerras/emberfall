// The upper-body pose the body eases toward: arms swinging with the stride or the guard held up, then layered
// on top the shield block, talking gestures, sitting, a wave hello and a badly hurt hunch.
import { lerp } from '../../core/math';
import { IDLE_POSE, ZERO_POSE, type Pose } from './pose';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function buildUpperBodyTarget(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const style = humanoid.style;
  const strideSwing = frame.strideSwing,
    walkAmount = frame.walkAmount,
    runAmount = frame.runAmount;
  // --- Upper-body target pose ---
  const armSwing = lerp(0.42, 0.95, runAmount) * walkAmount * style.swing;
  const relaxed: Pose = {
    ...ZERO_POSE,
    rightShoulderX: -strideSwing * armSwing + 0.05 - runAmount * 0.15,
    rightShoulderZ: -0.12 - runAmount * 0.06,
    rightElbow: -0.2 - runAmount * 1.2 - Math.max(0, strideSwing) * 0.35 * walkAmount,
    rightWristPitch: 0.15,
    leftShoulderX: strideSwing * armSwing + 0.05 - runAmount * 0.15,
    leftShoulderZ: 0.12 + runAmount * 0.06,
    leftElbow: -0.2 - runAmount * 1.2 - Math.max(0, -strideSwing) * 0.35 * walkAmount,
    torsoYaw: strideSwing * (0.12 + runAmount * 0.08) * walkAmount,
    torsoPitch: 0.03 + runAmount * 0.17 + walkAmount * 0.04 + style.stoop + (state.sprint ?? 0) * 0.1,
    hipYaw: -strideSwing * (0.16 + runAmount * 0.06) * walkAmount,
    crouch: runAmount * 0.04,
  };
  const weapon = humanoid.look.sword;
  frame.isArmed = weapon === 'iron' || weapon === 'rusty' || weapon === 'staff';
  frame.hasBlade = weapon === 'iron' || weapon === 'rusty';
  if (frame.hasBlade && !state.combat) {
    // at ease: the blade carried low, tip angled to the ground, the sword arm swinging less
    relaxed.rightShoulderX = -strideSwing * armSwing * 0.45 + 0.02 - runAmount * 0.2;
    relaxed.rightElbow = -0.32 - runAmount * 1.1;
    relaxed.rightWristPitch = 0.55 - runAmount * 0.2;
    relaxed.rightShoulderZ = -0.18;
  }
  let target: Pose = relaxed;
  if (state.combat && frame.isArmed) {
    // walking: keep the guard; running: the sword arm pumps with the stride, blade forward and up
    target = {
      ...IDLE_POSE,
      rightShoulderX: lerp(
        IDLE_POSE.rightShoulderX - strideSwing * armSwing * 0.3,
        relaxed.rightShoulderX * 0.75 - 0.25,
        runAmount,
      ),
      rightShoulderY: lerp(IDLE_POSE.rightShoulderY, 0.1, runAmount),
      rightShoulderZ: lerp(IDLE_POSE.rightShoulderZ, -0.2, runAmount),
      rightElbow: lerp(IDLE_POSE.rightElbow, -1.3, runAmount),
      rightWristPitch: lerp(IDLE_POSE.rightWristPitch, 0.95, runAmount),
      leftShoulderX: relaxed.leftShoulderX,
      leftShoulderZ: relaxed.leftShoulderZ,
      leftElbow: relaxed.leftElbow,
      torsoYaw: lerp(IDLE_POSE.torsoYaw, relaxed.torsoYaw, walkAmount),
      hipYaw: lerp(IDLE_POSE.hipYaw, relaxed.hipYaw, walkAmount),
      torsoPitch: IDLE_POSE.torsoPitch + runAmount * 0.17 + (state.sprint ?? 0) * 0.1,
      crouch: lerp(IDLE_POSE.crouch * (1 - walkAmount * 0.6), relaxed.crouch, runAmount),
      stance: IDLE_POSE.stance * (1 - walkAmount),
    };
  }
  // shield raised: forearm across the chest, shoulder turned in
  const blockAmount = state.block ?? 0;
  if (blockAmount > 0) {
    const amount = blockAmount;
    target = {
      ...target,
      leftShoulderX: lerp(target.leftShoulderX, 0.0, amount),
      leftShoulderY: lerp(target.leftShoulderY, -1.15, amount),
      leftShoulderZ: lerp(target.leftShoulderZ, 1.4, amount),
      leftElbow: lerp(target.leftElbow, -1.6, amount),
      torsoYaw: lerp(target.torsoYaw, 0.3, amount),
      torsoPitch: lerp(target.torsoPitch, 0.12, amount),
      crouch: lerp(target.crouch, 0.13, amount),
      stance: lerp(target.stance, 1, amount * (1 - walkAmount)),
      rightShoulderX: lerp(target.rightShoulderX, -0.6, amount),
      rightShoulderZ: lerp(target.rightShoulderZ, -0.35, amount),
      rightElbow: lerp(target.rightElbow, -1.3, amount),
      rightWristPitch: lerp(target.rightWristPitch, 0.9, amount),
    };
  }
  let nod = state.nod ?? 0;
  if (state.talk) {
    const time = humanoid.time;
    // expressive conversation: both hands gesture, head nods
    target = {
      ...target,
      leftShoulderX: -0.7 + Math.sin(time * 2.6) * 0.3,
      leftShoulderY: -0.3,
      leftShoulderZ: 0.3,
      leftElbow: -1.1 + Math.sin(time * 3.1) * 0.25,
      torsoPitch: target.torsoPitch + Math.sin(time * 1.3) * 0.04,
      torsoYaw: Math.sin(time * 0.9) * 0.1,
    };
    if (!humanoid.sword)
      target = {
        ...target,
        rightShoulderX: -0.45 + Math.sin(time * 2.1 + 1.3) * 0.3,
        rightShoulderY: 0.25,
        rightShoulderZ: -0.3,
        rightElbow: -1.2 + Math.sin(time * 2.7) * 0.2,
      };
    nod += Math.sin(time * 4.2) * 0.06;
  }
  // sitting: hands resting on the thighs (talkers keep gesturing)
  const sitAmount = frame.sitAmount;
  if (sitAmount > 0) {
    const handsOnThighs = sitAmount * (state.talk ? 0.35 : 1);
    target = {
      ...target,
      rightShoulderX: lerp(target.rightShoulderX, -0.85, handsOnThighs),
      rightShoulderY: lerp(target.rightShoulderY, 0.2, handsOnThighs),
      rightShoulderZ: lerp(target.rightShoulderZ, -0.05, handsOnThighs),
      rightElbow: lerp(target.rightElbow, -0.75, handsOnThighs),
      leftShoulderX: lerp(target.leftShoulderX, -0.85, sitAmount),
      leftShoulderY: lerp(target.leftShoulderY, -0.2, sitAmount),
      leftShoulderZ: lerp(target.leftShoulderZ, 0.05, sitAmount),
      leftElbow: lerp(target.leftElbow, -0.75, sitAmount),
      torsoPitch: lerp(target.torsoPitch, 0.06 + style.stoop, sitAmount),
      hipYaw: target.hipYaw * (1 - sitAmount),
      crouch: target.crouch * (1 - sitAmount),
      stance: target.stance * (1 - sitAmount),
    };
  }
  // a wave hello: the free hand up, the forearm swaying
  const waveAmount = state.wave ?? 0;
  if (waveAmount > 0) {
    humanoid.waveTime += dt;
    const sway = Math.sin(humanoid.waveTime * 11);
    if (humanoid.sword)
      target = {
        ...target,
        leftShoulderX: lerp(target.leftShoulderX, -2.65, waveAmount),
        leftShoulderY: lerp(target.leftShoulderY, -0.1, waveAmount),
        leftShoulderZ: lerp(target.leftShoulderZ, 0.35 - sway * 0.22, waveAmount),
        leftElbow: lerp(target.leftElbow, -0.55 + sway * 0.3, waveAmount),
        torsoRoll: target.torsoRoll + 0.05 * waveAmount,
      };
    else
      target = {
        ...target,
        rightShoulderX: lerp(target.rightShoulderX, -2.65, waveAmount),
        rightShoulderY: lerp(target.rightShoulderY, 0.1, waveAmount),
        rightShoulderZ: lerp(target.rightShoulderZ, -0.35 + sway * 0.22, waveAmount),
        rightElbow: lerp(target.rightElbow, -0.55 + sway * 0.3, waveAmount),
        rightWristPitch: lerp(target.rightWristPitch, 0, waveAmount),
        torsoRoll: target.torsoRoll - 0.05 * waveAmount,
      };
  } else humanoid.waveTime = 0;
  // badly hurt: the free hand clutches the ribs, shoulders hunched
  const limp = frame.limp;
  if (limp > 0) {
    const clutch = limp * (1 - frame.actionWeight) * (1 - blockAmount) * (1 - waveAmount);
    target = {
      ...target,
      leftShoulderX: lerp(target.leftShoulderX, -0.5, clutch),
      leftShoulderY: lerp(target.leftShoulderY, -0.55, clutch),
      leftShoulderZ: lerp(target.leftShoulderZ, -0.12, clutch),
      leftElbow: lerp(target.leftElbow, -1.8, clutch),
      torsoPitch: target.torsoPitch + 0.13 * limp,
      torsoRoll: target.torsoRoll + 0.06 * limp,
      crouch: target.crouch + 0.02 * limp,
    };
    nod += 0.1 * limp * (1 - walkAmount * 0.5);
  }
  frame.blockAmount = blockAmount;
  frame.waveAmount = waveAmount;
  frame.nod = nod;
  frame.target = target;
}
