// Idle fidgets: after standing still a while, do something small and human (look around, stretch, check the blade).
import { clamp, lerp } from '../../core/math';
import { EASINGS, POSE_KEYS, type Pose } from './pose';
import { FIDGETS, FIDGET_DURATIONS, type FidgetKeyframe } from './fidget-poses';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function updateFidgets(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  // --- Idle fidgets: after standing still a while, do something small and human ---
  const canFidget =
    !!state.fidget &&
    frame.walkAmount < 0.05 &&
    !frame.actionWeight &&
    !state.talk &&
    !frame.blockAmount &&
    !state.hurt &&
    !frame.waveAmount &&
    state.grounded &&
    state.dead === undefined &&
    state.roll === undefined;
  humanoid.fidgetHeadOffsets[0] = humanoid.fidgetHeadOffsets[1] = humanoid.fidgetHeadOffsets[2] = 0;
  if (!canFidget) {
    humanoid.activeFidget = null;
    humanoid.fidgetTimer = Math.max(humanoid.fidgetTimer, 4 + Math.random() * 3);
  } else if (humanoid.activeFidget) {
    humanoid.activeFidget.time += dt;
    const progress = humanoid.activeFidget.time / humanoid.activeFidget.duration;
    if (progress >= 1) {
      humanoid.activeFidget = null;
      humanoid.fidgetTimer = 5 + Math.random() * 7;
    } else frame.target = sampleFidget(humanoid, humanoid.activeFidget.keys, progress, frame.target);
  } else if ((humanoid.fidgetTimer -= dt) <= 0) pickFidget(humanoid);
}

/** Pick and play an idle fidget (look around, roll shoulders, stretch, check the blade, shift weight). */
function pickFidget(humanoid: Humanoid) {
  const isArmed = humanoid.look.sword === 'iron' || humanoid.look.sword === 'rusty';
  const names = (
    ['look', 'shoulders', 'stretch', 'shift', ...(isArmed ? ['sword', 'sword'] : [])] as (keyof typeof FIDGETS)[]
  ).filter((name) => name !== humanoid.lastFidgetName);
  const name = names[Math.floor(Math.random() * names.length)];
  humanoid.lastFidgetName = name;
  humanoid.activeFidget = {
    keys: FIDGETS[name],
    time: 0,
    duration: FIDGET_DURATIONS[name] * (0.9 + Math.random() * 0.25),
  };
}

/** Fidget pose at progress (0..1) over the base pose (missing channels = base); head offsets into fidgetHeadOffsets. */
function sampleFidget(humanoid: Humanoid, keys: FidgetKeyframe[], progress: number, base: Pose): Pose {
  let i = 1;
  while (i < keys.length - 1 && progress > keys[i].time) i++;
  const from = keys[i - 1],
    to = keys[i];
  const blend = EASINGS.io(clamp((progress - from.time) / (to.time - from.time), 0, 1));
  const out = { ...base };
  for (const key of POSE_KEYS) out[key] = lerp(from.pose[key] ?? base[key], to.pose[key] ?? base[key], blend);
  humanoid.fidgetHeadOffsets[0] = lerp(from.headYaw ?? 0, to.headYaw ?? 0, blend);
  humanoid.fidgetHeadOffsets[1] = lerp(from.headPitch ?? 0, to.headPitch ?? 0, blend);
  humanoid.fidgetHeadOffsets[2] = lerp(from.headRoll ?? 0, to.headRoll ?? 0, blend);
  return out;
}
