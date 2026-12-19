// The swimming body: pitched forward in the water with breaststroke arms and a frog kick, or treading water.
import { clamp, damp, lerp } from '../../core/math';
import { EASINGS } from './pose';
import { REST_HIP_HEIGHT } from './proportions';
import { SWIM_ARM_KEYS, SWIM_LEG_KEYS } from './swim-keys';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

/** Interpolate a list of numeric keyframes at u (0..1) into out, eased in and out between keys. */
function sampleKeys<T extends { time: number }>(keys: T[], u: number, out: Record<string, number>) {
  let i = 1;
  while (i < keys.length - 1 && u > keys[i].time) i++;
  const from = keys[i - 1] as unknown as Record<string, number>,
    to = keys[i] as unknown as Record<string, number>;
  const blend = EASINGS.io(clamp((u - from.time) / (to.time - from.time), 0, 1));
  for (const key in from) if (key !== 'time') out[key] = lerp(from[key], to[key], blend);
  return out;
}
const swimArmScratch: Record<string, number> = {},
  swimLegScratch: Record<string, number> = {};

export function poseSwimming(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  // swimming: the body lies forward in the water, breaststroke arms and a frog kick (or treading on the spot)
  const swimWeight = state.dead === undefined && state.roll === undefined ? (state.swim ?? 0) : 0;
  if (swimWeight > 0) swimPose(humanoid, swimWeight, state.stroke ?? 0, state.swimMove ?? 0, dt);
}

/**
 * Blend the whole body toward the swimming pose by weight (after the land pose is built, so it overrides it).
 * stroke is the breaststroke phase 0..1; forward is 0 treading water .. 1 stroking forward.
 */
function swimPose(humanoid: Humanoid, weight: number, stroke: number, forward: number, dt: number) {
  const rig = humanoid.rig;
  const blend = (from: number, to: number) => lerp(from, to, weight);
  sampleKeys(SWIM_ARM_KEYS, stroke, swimArmScratch);
  sampleKeys(SWIM_LEG_KEYS, stroke, swimLegScratch);
  // treading water: forearms sculling side to side in front, an easy alternating eggbeater kick
  const treadTime = humanoid.time * 3.1;
  const tread = {
    shoulderX: -0.95 + Math.sin(treadTime) * 0.12,
    shoulderZ: -0.55 + Math.sin(treadTime) * 0.3,
    elbow: -0.95,
  };
  const arm = {
    shoulderX: lerp(tread.shoulderX, swimArmScratch.shoulderX, forward),
    shoulderZ: lerp(tread.shoulderZ, swimArmScratch.shoulderZ, forward),
    elbow: lerp(tread.elbow, swimArmScratch.elbow, forward),
  };
  // the chest lifts to breathe as the hands sweep in, and lies flat again in the glide
  const lift = Math.sin(clamp((stroke - 0.25) / 0.45, 0, 1) * Math.PI);
  const pitch = lerp(0.28, 0.86 - lift * 0.24, forward);
  humanoid.swimBob = lerp(humanoid.swimBob, (lift * 0.07 - 0.02) * forward, damp(8, dt));
  rig.body.position.set(
    blend(rig.body.position.x, 0),
    blend(rig.body.position.y, REST_HIP_HEIGHT + humanoid.swimBob),
    blend(rig.body.position.z, -0.15 * forward),
  );
  rig.body.rotation.set(
    blend(rig.body.rotation.x, pitch),
    rig.body.rotation.y * (1 - weight),
    rig.body.rotation.z * (1 - weight) + Math.sin(humanoid.time * 1.3) * 0.03 * weight,
  );
  rig.hips.rotation.set(
    blend(rig.hips.rotation.x, 0),
    rig.hips.rotation.y * (1 - weight),
    rig.hips.rotation.z * (1 - weight),
  );
  rig.torso.rotation.set(
    blend(rig.torso.rotation.x, 0.04 - lift * 0.08 * forward),
    rig.torso.rotation.y * (1 - weight),
    rig.torso.rotation.z * (1 - weight),
  );
  // head up, eyes on where you're going: undo the body's pitch
  rig.neck.rotation.x = blend(rig.neck.rotation.x, -pitch * 0.5);
  rig.head.rotation.x = blend(rig.head.rotation.x, -pitch * 0.45 + 0.05);
  rig.armR.rotation.set(
    blend(rig.armR.rotation.x, arm.shoulderX),
    blend(rig.armR.rotation.y, 0),
    blend(rig.armR.rotation.z, arm.shoulderZ),
  );
  rig.armL.rotation.set(
    blend(rig.armL.rotation.x, arm.shoulderX),
    blend(rig.armL.rotation.y, 0),
    blend(rig.armL.rotation.z, -arm.shoulderZ),
  );
  rig.elbowR.rotation.x = blend(rig.elbowR.rotation.x, arm.elbow);
  rig.elbowL.rotation.x = blend(rig.elbowL.rotation.x, arm.elbow);
  rig.handR.rotation.set(blend(rig.handR.rotation.x, 0.15), blend(rig.handR.rotation.y, 0), 0);
  const legs = [
    [rig.legR, rig.kneeR, rig.footR, -1, 0],
    [rig.legL, rig.kneeL, rig.footL, 1, Math.PI],
  ] as const;
  for (const [leg, knee, foot, side, phaseOffset] of legs) {
    const eggbeater = Math.sin(humanoid.time * 4.2 + phaseOffset);
    const hipPitch = lerp(-0.45 + eggbeater * 0.3, swimLegScratch.x, forward),
      hipSpread = lerp(0.22, swimLegScratch.z, forward),
      kneeBend = lerp(1.1 + eggbeater * 0.45, swimLegScratch.k, forward),
      footPitch = lerp(0.1, swimLegScratch.f, forward);
    leg.rotation.set(
      blend(leg.rotation.x, hipPitch),
      leg.rotation.y * (1 - weight),
      blend(leg.rotation.z, side * hipSpread),
    );
    knee.rotation.x = blend(knee.rotation.x, kneeBend);
    foot.rotation.x = blend(foot.rotation.x, footPitch);
  }
  humanoid.hipHeight = rig.body.position.y;
}
