// Idle fidget animations (look around, roll the shoulders, stretch, check the blade, shift weight). Pure data.
import type { Pose } from './pose';

/** Idle fidget keys: partial poses over the base pose, plus head yaw / pitch / roll. */
export type FidgetKeyframe = {
  time: number;
  pose: Partial<Pose>;
  headYaw?: number;
  headPitch?: number;
  headRoll?: number;
};
export const FIDGETS: Record<'look' | 'shoulders' | 'stretch' | 'sword' | 'shift', FidgetKeyframe[]> = {
  // a slow look around, the shoulders following the head
  look: [
    { time: 0, pose: {} },
    { time: 0.16, pose: { torsoYaw: 0.14 }, headYaw: 0.9, headPitch: 0.04 },
    { time: 0.4, pose: { torsoYaw: 0.16 }, headYaw: 0.95, headPitch: -0.06 },
    { time: 0.6, pose: { torsoYaw: -0.14 }, headYaw: -0.85, headPitch: 0 },
    { time: 0.84, pose: { torsoYaw: -0.15 }, headYaw: -0.9, headPitch: 0.08 },
    { time: 1, pose: {} },
  ],
  // shrug and roll the shoulders, a crick of the neck
  shoulders: [
    { time: 0, pose: {} },
    {
      time: 0.22,
      pose: {
        crouch: -0.03,
        rightShoulderZ: -0.32,
        leftShoulderZ: 0.42,
        torsoPitch: -0.07,
        rightShoulderX: 0.1,
        leftShoulderX: 0.1,
      },
      headRoll: 0.22,
      headPitch: -0.05,
    },
    {
      time: 0.45,
      pose: {
        crouch: 0.012,
        rightShoulderZ: -0.06,
        leftShoulderZ: 0.08,
        torsoPitch: 0.07,
        rightShoulderX: -0.15,
        leftShoulderX: -0.15,
      },
      headRoll: -0.28,
      headPitch: 0.12,
    },
    {
      time: 0.68,
      pose: { crouch: -0.02, rightShoulderZ: -0.26, leftShoulderZ: 0.36, torsoPitch: -0.03 },
      headRoll: 0.12,
    },
    { time: 1, pose: {} },
  ],
  // arms up over the head, back arched, up on the toes
  stretch: [
    { time: 0, pose: {} },
    {
      time: 0.3,
      pose: {
        rightShoulderX: -2.85,
        rightShoulderY: 0.1,
        rightShoulderZ: 0.18,
        rightElbow: -0.55,
        rightWristPitch: 0.3,
        leftShoulderX: -2.85,
        leftShoulderY: -0.1,
        leftShoulderZ: -0.18,
        leftElbow: -0.55,
        torsoPitch: -0.2,
        torsoYaw: 0,
        hipYaw: 0,
        crouch: -0.045,
        stance: 0.25,
      },
      headPitch: -0.35,
    },
    {
      time: 0.62,
      pose: {
        rightShoulderX: -2.95,
        rightShoulderZ: 0.1,
        rightElbow: -0.35,
        leftShoulderX: -2.95,
        leftShoulderZ: -0.1,
        leftElbow: -0.35,
        torsoPitch: -0.24,
        torsoYaw: 0,
        hipYaw: 0,
        crouch: -0.05,
        stance: 0.25,
      },
      headPitch: -0.42,
      headRoll: 0.1,
    },
    { time: 1, pose: {} },
  ],
  // lift the blade to eye level, turn it to catch the light, check the edge
  sword: [
    { time: 0, pose: {} },
    {
      time: 0.24,
      pose: {
        rightShoulderX: -1.0,
        rightShoulderY: 0.55,
        rightShoulderZ: -0.05,
        rightElbow: -1.95,
        rightWristPitch: 1.55,
        rightWristTwist: 0,
        torsoYaw: 0.05,
        torsoPitch: 0.02,
      },
      headYaw: -0.3,
      headPitch: -0.12,
    },
    {
      time: 0.5,
      pose: {
        rightShoulderX: -1.05,
        rightShoulderY: 0.6,
        rightElbow: -1.95,
        rightWristPitch: 1.5,
        rightWristTwist: 1.1,
      },
      headYaw: -0.32,
      headPitch: -0.18,
      headRoll: 0.12,
    },
    {
      time: 0.72,
      pose: {
        rightShoulderX: -1.0,
        rightShoulderY: 0.55,
        rightElbow: -1.9,
        rightWristPitch: 1.6,
        rightWristTwist: -0.6,
      },
      headYaw: -0.28,
      headPitch: -0.1,
    },
    { time: 1, pose: {} },
  ],
  // shift the weight, swap the lead foot
  shift: [
    { time: 0, pose: {} },
    { time: 0.3, pose: { hipYaw: -0.15, torsoYaw: -0.12, torsoRoll: 0.05, crouch: 0.02 }, headRoll: -0.08 },
    { time: 0.75, pose: { hipYaw: -0.18, torsoYaw: -0.1, torsoRoll: 0.06, crouch: 0.015 }, headYaw: 0.3 },
    { time: 1, pose: {} },
  ],
};
/** How long each fidget lasts, in seconds (varied a little each time). */
export const FIDGET_DURATIONS = { look: 3.6, shoulders: 2.4, stretch: 3.2, sword: 3.4, shift: 3.0 };
