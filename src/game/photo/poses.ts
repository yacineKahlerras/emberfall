// The knight's photo poses, as animation states for the Humanoid.
import { IDLE_POSE, SWINGS, samplePose, type AnimState, type Pose } from '../../actors/humanoid';
import type { PoseName } from './settings';

// ---------------------------------------------------------------- poses
export const VICTORY_POSE: Pose = {
  ...samplePose(SWINGS.rising, 0.62, IDLE_POSE),
  crouch: 0,
  stance: 0.35,
  torsoPitch: -0.12,
  torsoYaw: 0.1,
  hipYaw: 0.1,
  leftShoulderX: 0.15,
  leftShoulderY: 0,
  leftShoulderZ: 0.55,
  leftElbow: -1.7,
};
export function animStateForPose(pose: PoseName): AnimState {
  const base: AnimState = { speed: 0, grounded: true, combat: false, look: 0, lookPitch: 0 };
  if (pose === 'ready') return { ...base, combat: true };
  if (pose === 'wave') return { ...base, wave: 1 };
  if (pose === 'sit') return { ...base, sit: 1, sitY: 0.12 };
  if (pose === 'victory') return { ...base, combat: true, action: VICTORY_POSE, actionWeight: 1, lookPitch: -0.25 };
  return base;
}
