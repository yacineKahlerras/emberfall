// Poses: the upper-body and stance angles every animation blends, the rest and guard poses, easing curves,
// and sampling a keyframed pose at a point in time.
import { lerp } from '../../core/math';

/** Upper-body + stance pose used by idle and attack animations. Angles in radians. */
export interface Pose {
  sx: number;
  sy: number;
  sz: number; // right shoulder (Euler YXZ)
  el: number;
  wr: number;
  wt: number; // right elbow, wrist pitch, wrist twist
  lx: number;
  ly: number;
  lz: number;
  lel: number; // left arm
  ty: number;
  tp: number;
  tr: number; // upper body yaw / pitch / roll
  hy: number; // pelvis yaw (legs follow it)
  crouch: number; // metres the hips drop (negative = rise up / hop)
  stance: number; // 0..1 feet split into a fighting stance, left foot forward
}

/** Every angle zero: arms straight down, standing square. */
export const ZERO_POSE: Pose = {
  sx: 0,
  sy: 0,
  sz: 0,
  el: 0,
  wr: 0,
  wt: 0,
  lx: 0,
  ly: 0,
  lz: 0,
  lel: 0,
  ty: 0,
  tp: 0,
  tr: 0,
  hy: 0,
  crouch: 0,
  stance: 0,
};
/** Sword-ready guard: blade angled up and forward, knees soft, left foot leading. */
export const IDLE_POSE: Pose = {
  ...ZERO_POSE,
  sx: -0.32,
  sz: -0.12,
  el: -1.15,
  wr: 0.5,
  lx: -0.15,
  lz: 0.22,
  lel: -0.55,
  ty: 0.12,
  tp: 0.05,
  hy: 0.25,
  crouch: 0.07,
  stance: 0.8,
};

/** Easing curve names: 'io' ease in and out (default), 'in' accelerate, 'out' decelerate, 'lin' linear. */
export type EaseName = 'io' | 'in' | 'out' | 'lin';
/** One keyframe: t is the normalized time 0..1, p the pose channels it sets, e the easing into it. */
export type PoseKeyframe = { t: number; p: Partial<Pose>; e?: EaseName };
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
  let prev: Pose = { ...base, ...keys[0].p };
  if (t <= keys[0].t) return prev;
  for (let i = 1; i < keys.length; i++) {
    const next: Pose = { ...prev, ...keys[i].p };
    if (t <= keys[i].t) {
      const k = EASINGS[keys[i].e ?? 'io']((t - keys[i - 1].t) / (keys[i].t - keys[i - 1].t));
      const out = { ...prev };
      for (const key of Object.keys(out) as (keyof Pose)[]) out[key] = lerp(prev[key], next[key], k);
      return out;
    }
    prev = next;
  }
  return prev;
}
