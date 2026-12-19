// The rider's upper-body pose: reins in the left hand, sword carried, leaning into the gallop, or mid-cut.
import { lerp } from '../../core/math';
import { samplePose, SWINGS, type Pose } from '../humanoid';
import { mountedSlash, SLASH_DURATION } from './mounted-attack';
import { ride } from './ride-state';

const RIDE_POSE: Pose = {
  sx: -0.42,
  sy: 0.18,
  sz: -0.24,
  el: -1.3,
  wr: 0.5,
  wt: 0,
  lx: -0.62,
  ly: -0.3,
  lz: 0.1,
  lel: -1.0,
  ty: 0.05,
  tp: 0.1,
  tr: 0,
  hy: 0,
  crouch: 0,
  stance: 0,
};

/** Upper-body pose for the rider this frame: reins in the left hand, sword carried, leaning into the gallop. */
export function riderAction(): Pose {
  const gallop = ride.gallop;
  const basePose: Pose = {
    ...RIDE_POSE,
    tp: RIDE_POSE.tp + gallop * 0.32 + ride.torsoBounce,
    lx: RIDE_POSE.lx - gallop * 0.15,
    lel: RIDE_POSE.lel + gallop * 0.2,
    sx: RIDE_POSE.sx - gallop * 0.12,
  };
  if (!mountedSlash) return basePose;
  const progress = mountedSlash.elapsed / SLASH_DURATION;
  const cutPose = samplePose(SWINGS[mountedSlash.isBackhand ? 'slashL' : 'slashR'], progress, basePose);
  const blend = progress > 0.78 ? (1 - progress) / 0.22 : 1;
  const pose = { ...basePose };
  for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = lerp(basePose[key], cutPose[key], blend);
  pose.crouch = 0;
  pose.stance = 0;
  pose.hy = 0;
  return pose;
}
