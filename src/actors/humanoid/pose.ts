// Poses: the upper-body and stance angles every animation blends, the rest and guard poses, easing curves,
// and sampling a keyframed pose at a point in time.
import { lerp } from '../../core/math';

/** Upper-body + stance pose used by idle and attack animations. Angles in radians. */
export interface Pose {
  rightShoulderX: number;
  rightShoulderY: number;
  rightShoulderZ: number; // right shoulder (Euler YXZ)
  rightElbow: number;
  rightWristPitch: number;
  rightWristTwist: number; // right elbow, wrist pitch, wrist twist
  leftShoulderX: number;
  leftShoulderY: number;
  leftShoulderZ: number;
  leftElbow: number; // left arm
  torsoYaw: number;
  torsoPitch: number;
  torsoRoll: number; // upper body yaw / pitch / roll
  hipYaw: number; // pelvis yaw (legs follow it)
  crouch: number; // metres the hips drop (negative = rise up / hop)
  stance: number; // 0..1 feet split into a fighting stance, left foot forward
}

/** Every angle zero: arms straight down, standing square. */
export const ZERO_POSE: Pose = {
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
/** Sword-ready guard: blade angled up and forward, knees soft, left foot leading. */
export const IDLE_POSE: Pose = {
  ...ZERO_POSE,
  rightShoulderX: -0.32,
  rightShoulderZ: -0.12,
  rightElbow: -1.15,
  rightWristPitch: 0.5,
  leftShoulderX: -0.15,
  leftShoulderZ: 0.22,
  leftElbow: -0.55,
  torsoYaw: 0.12,
  torsoPitch: 0.05,
  hipYaw: 0.25,
  crouch: 0.07,
  stance: 0.8,
};

/** Easing curve names: 'io' ease in and out (default), 'in' accelerate, 'out' decelerate, 'lin' linear. */
export type EaseName = 'io' | 'in' | 'out' | 'lin';
/** One keyframe: t is the normalized time 0..1, p the pose channels it sets, e the easing into it. */
export type PoseKeyframe = { time: number; pose: Partial<Pose>; ease?: EaseName };
export const EASINGS: Record<EaseName, (t: number) => number> = {
  io: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t, // accelerate into the strike
  out: (t) => 1 - (1 - t) ** 3, // decelerate through the follow-through
  lin: (t) => t,
};
/** The names of every pose channel, for looping over them. */
export const POSE_KEYS = Object.keys(ZERO_POSE) as (keyof Pose)[];

/** The pose at time t (0..1) through a list of keyframes, starting from base. */
export function samplePose(keys: PoseKeyframe[], t: number, base: Pose): Pose {
  // Fill each key from the previous one so partial keys work.
  let prev: Pose = { ...base, ...keys[0].pose };
  if (t <= keys[0].time) return prev;
  for (let i = 1; i < keys.length; i++) {
    const next: Pose = { ...prev, ...keys[i].pose };
    if (t <= keys[i].time) {
      const k = EASINGS[keys[i].ease ?? 'io']((t - keys[i - 1].time) / (keys[i].time - keys[i - 1].time));
      const out = { ...prev };
      for (const key of Object.keys(out) as (keyof Pose)[]) out[key] = lerp(prev[key], next[key], k);
      return out;
    }
    prev = next;
  }
  return prev;
}
