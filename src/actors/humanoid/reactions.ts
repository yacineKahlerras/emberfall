// Layering reactions over the upper-body pose: an attack or action pose, a hurt flinch, and the knees
// soaking up a landing.
import { lerp } from '../../core/math';
import { POSE_KEYS } from './pose';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function applyActionAndFlinch(humanoid: Humanoid, frame: AnimFrame) {
  const state = frame.state;
  let target = frame.target;
  // --- Action overrides ---
  if (state.action && state.actionWeight) {
    const weight = state.actionWeight;
    const blended = { ...target };
    for (const key of POSE_KEYS) blended[key] = lerp(target[key], state.action[key], weight);
    target = blended;
  }
  if (state.hurt) {
    const hurt = state.hurt;
    if (state.hurtDir === undefined) {
      target = {
        ...target,
        torsoPitch: target.torsoPitch - 0.45 * hurt,
        torsoYaw: target.torsoYaw + 0.25 * hurt,
        crouch: target.crouch + 0.06 * hurt,
        leftShoulderZ: target.leftShoulderZ + 0.4 * hurt,
        rightShoulderZ: target.rightShoulderZ - 0.4 * hurt,
      };
      frame.nod -= 0.3 * hurt;
    } else {
      // flinch away from where the blow came from: rock back from the front, pitch forward from behind,
      // twist and roll away from a side hit; the arms fly out for balance
      const fromFront = Math.cos(state.hurtDir),
        fromSide = Math.sin(state.hurtDir);
      target = {
        ...target,
        torsoPitch: target.torsoPitch - (fromFront > 0 ? 0.5 : 0.32) * fromFront * hurt,
        torsoYaw: target.torsoYaw + 0.4 * fromSide * hurt,
        torsoRoll: target.torsoRoll + 0.28 * fromSide * hurt,
        crouch: target.crouch + 0.08 * hurt,
        leftShoulderZ: target.leftShoulderZ + 0.45 * hurt,
        rightShoulderZ: target.rightShoulderZ - 0.45 * hurt,
        leftShoulderX: target.leftShoulderX + 0.25 * hurt,
        rightShoulderX: target.rightShoulderX + 0.2 * hurt,
      };
      frame.nod -= 0.3 * fromFront * hurt;
      humanoid.fidgetHeadOffsets[2] += 0.25 * fromSide * hurt;
    }
  }
  if (state.land) target.crouch += 0.26 * state.land; // the knees soak up the landing (target is always a fresh object here)
  frame.target = target;
}
