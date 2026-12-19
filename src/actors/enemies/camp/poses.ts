// Pose data for camp life: a relaxed base pose and the stretch animation.
import type { Pose } from '../../humanoid';
import type { PoseKeyframe } from '../../humanoid/pose';
/** A relaxed pose to build camp actions on (all channels; arms down, feet together). */
export const CAMP_REST_POSE: Pose = {
  rightShoulderX: 0,
  rightShoulderY: 0,
  rightShoulderZ: 0,
  rightElbow: 0,
  rightWristPitch: 0,
  rightWristTwist: 0,
  leftShoulderX: 0,
  leftShoulderY: 0,
  leftShoulderZ: 0,
  leftElbow: 0,
  torsoYaw: 0,
  torsoPitch: 0,
  torsoRoll: 0,
  hipYaw: 0,
  crouch: 0,
  stance: 0,
};
export const CAMP_STRETCH_TRACK: PoseKeyframe[] = [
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
      crouch: -0.04,
    },
  },
  {
    time: 0.65,
    pose: {
      rightShoulderX: -2.95,
      rightShoulderZ: 0.1,
      rightElbow: -0.35,
      leftShoulderX: -2.95,
      leftShoulderZ: -0.1,
      leftElbow: -0.35,
      torsoPitch: -0.26,
      torsoRoll: 0.08,
      crouch: -0.05,
    },
  },
  { time: 1, pose: {} },
];
