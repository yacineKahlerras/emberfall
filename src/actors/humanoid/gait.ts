// The walk and run cycle: how fast the body moves, the stride timing (so planted feet never slide),
// where each foot is in its step, the lean into turns, and which feet just planted.
import { angleDelta, clamp, damp, lerp } from '../../core/math';
import { ZERO_POSE } from './pose';
import type { AnimFrame, AnimState, FootPhase } from './types';
import type { Humanoid } from './humanoid';

/** The first step of an update: smoothed speed and the walk / run / sit amounts every later step reads. */
export function startAnimFrame(humanoid: Humanoid, state: AnimState, dt: number): AnimFrame {
  // during attacks the body lunges as one piece: don't break into a run cycle
  const actionWeight = state.action && state.actionWeight ? state.actionWeight : 0;
  const speed = (humanoid.smoothedSpeed = lerp(
    humanoid.smoothedSpeed,
    (state.speed / humanoid.scale) * (1 - actionWeight * 0.8),
    damp(10, dt),
  ));
  const walkAmount = clamp(speed / 0.7, 0, 1); // how much we're walking vs standing
  const runAmount = clamp((speed - 3.2) / 4, 0, 1);
  const limp = state.limp ?? 0;
  const sitAmount = state.dead === undefined && state.roll === undefined ? (state.sit ?? 0) : 0;
  // acceleration (smoothed speed): drives the start / stop lean and the cape's inertia
  humanoid.acceleration = lerp(
    humanoid.acceleration,
    (speed - humanoid.previousSpeed) / Math.max(dt, 1e-4),
    damp(14, dt),
  );
  humanoid.previousSpeed = speed;
  // out of breath after a run: deeper, faster breathing that slowly calms
  humanoid.exertion = clamp(humanoid.exertion + (runAmount > 0.5 ? dt * 0.09 : -dt * 0.045), 0, 1);
  return {
    state,
    actionWeight,
    speed,
    walkAmount,
    runAmount,
    limp,
    sitAmount,
    stanceFraction: 0, // set by updateGait
    feet: [], // set by updateGait
    strideSwing: 0, // set by updateGait
    hasBlade: false, // set by buildUpperBodyTarget
    isArmed: false, // set by buildUpperBodyTarget
    blockAmount: 0, // set by buildUpperBodyTarget
    waveAmount: 0, // set by buildUpperBodyTarget
    nod: 0, // set by buildUpperBodyTarget
    target: ZERO_POSE, // set by buildUpperBodyTarget
    breathe: 0, // set by poseArms
    hipVelocity: 0, // set by poseArms
    seatAmount: 0, // set by poseSeated
  };
}

/** Stride timing, each foot's place in the cycle, the turning lean, and the foot plants to report later. */
export function updateGait(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const speed = frame.speed,
    walkAmount = frame.walkAmount,
    runAmount = frame.runAmount;
  // --- Gait timing: stride length matches speed, so planted feet never slide ---
  // Runners don't take faster tiny steps: cadence stays ~3 steps/s and the extra
  // distance is covered in the air, so shorten ground contact instead.
  let cycleTime = lerp(0.74, 0.62, clamp((speed - 1.5) / 7.5, 0, 1)) / humanoid.style.cadence;
  let stanceFraction = lerp(0.58, 0.32, clamp((speed - 1.5) / 4, 0, 1)); // fraction of the cycle a foot is on the ground
  const maxReach = 0.4 + runAmount * 0.16;
  if ((speed * stanceFraction * cycleTime) / 2 > maxReach)
    stanceFraction = Math.max(0.2, (2 * maxReach) / (speed * cycleTime));
  let reach = (speed * stanceFraction * cycleTime) / 2; // half the distance a foot travels while planted
  if (reach > maxReach) {
    cycleTime *= maxReach / reach;
    reach = maxReach;
  }
  if (speed > 0.03) humanoid.gaitPhase = (humanoid.gaitPhase + dt / cycleTime) % 1;

  // turning lean
  const yawNow = humanoid.root.rotation.y;
  humanoid.turnRate = lerp(
    humanoid.turnRate,
    clamp(angleDelta(humanoid.previousYaw, yawNow) / Math.max(dt, 1e-4), -5, 5),
    damp(6, dt),
  );
  humanoid.previousYaw = yawNow;

  // feet along the gait cycle (index 0 = right, 1 = left half a cycle later)
  const feet = [0, 0.5].map((offset): FootPhase => {
    const cyclePos = (humanoid.gaitPhase + offset) % 1;
    if (cyclePos < stanceFraction) {
      const stanceProgress = cyclePos / stanceFraction;
      const toe = Math.max(0, (stanceProgress - 0.7) / 0.3) * 0.45 * walkAmount; // heel peels off at the end of the step
      return { z: reach * (1 - 2 * stanceProgress), lift: toe * 0.1, pitch: toe, planted: true };
    }
    const swingProgress = (cyclePos - stanceFraction) / (1 - stanceFraction);
    const eased = swingProgress * swingProgress * (3 - 2 * swingProgress);
    const liftHeight = (0.1 + runAmount * 0.32) * Math.min(1, speed / 0.9);
    // running: the heel kicks up early, then the knee drives forward
    const liftProgress = Math.pow(swingProgress, lerp(1, 0.65, runAmount));
    return {
      z: -reach + 2 * reach * eased,
      lift: Math.sin(Math.PI * liftProgress) * liftHeight,
      pitch: lerp(0.5 + runAmount * 0.4, -0.25, Math.min(1, swingProgress * 1.3)) * walkAmount,
      planted: false,
    };
  });
  const strideSwing = reach > 0.01 ? (feet[1].z - feet[0].z) / (2 * reach) : 0; // +1 when the left foot is forward
  // foot plants: queued, fired once the bones are posed
  const canStep =
    humanoid.stepHook &&
    state.grounded &&
    walkAmount > 0.35 &&
    state.roll === undefined &&
    state.dead === undefined &&
    (state.seated ?? 0) < 0.5 &&
    frame.sitAmount < 0.5;
  for (let i = 0; i < 2; i++) {
    humanoid.pendingStepWeights[i] =
      canStep && feet[i].planted && !humanoid.isFootPlanted[i] ? clamp(0.22 + speed * 0.085, 0.22, 1) : 0;
    humanoid.isFootPlanted[i] = feet[i].planted;
  }
  frame.stanceFraction = stanceFraction;
  frame.feet = feet;
  frame.strideSwing = strideSwing;
}
