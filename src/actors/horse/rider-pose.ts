// The rider's upper-body pose: reins in the left hand, sword carried, leaning into the gallop, or mid-cut.
import { lerp } from '../../core/math';
import { samplePose, SWINGS, type Pose } from '../humanoid';
import { mountedSlash, SLASH_DURATION } from './mounted-attack';
import { ride } from './ride-state';

const RIDE_POSE: Pose = {
  rightShoulderX: -0.42,
  rightShoulderY: 0.18,
  rightShoulderZ: -0.24,
  rightElbow: -1.3,
  rightWristPitch: 0.5,
  rightWristTwist: 0,
  leftShoulderX: -0.62,
  leftShoulderY: -0.3,
  leftShoulderZ: 0.1,
  leftElbow: -1.0,
  torsoYaw: 0.05,
  torsoPitch: 0.1,
  torsoRoll: 0,
  hipYaw: 0,
  crouch: 0,
  stance: 0,
};

/** Upper-body pose for the rider this frame: reins in the left hand, sword carried, leaning into the gallop. */
export function riderAction(): Pose {
  const gallop = ride.gallopBlend;
  const basePose: Pose = {
    ...RIDE_POSE,
    torsoPitch: RIDE_POSE.torsoPitch + gallop * 0.32 + ride.torsoBounce,
    leftShoulderX: RIDE_POSE.leftShoulderX - gallop * 0.15,
    leftElbow: RIDE_POSE.leftElbow + gallop * 0.2,
    rightShoulderX: RIDE_POSE.rightShoulderX - gallop * 0.12,
  };
  if (!mountedSlash) return basePose;
  const progress = mountedSlash.elapsed / SLASH_DURATION;
  const cutPose = samplePose(SWINGS[mountedSlash.isBackhand ? 'slashL' : 'slashR'], progress, basePose);
  const blend = progress > 0.78 ? (1 - progress) / 0.22 : 1;
  const pose = { ...basePose };
  for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = lerp(basePose[key], cutPose[key], blend);
  pose.crouch = 0;
  pose.stance = 0;
  pose.hipYaw = 0;
  return pose;
}
