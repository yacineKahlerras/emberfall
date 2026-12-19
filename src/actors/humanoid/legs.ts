// Posing the hips and legs: falling over dead, tucked into a roll, or walking and running with feet planted
// on the ground by two-bone IK (the hips ride as high as the planted feet allow, which makes the natural bob).
import type * as THREE from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { ANKLE_HEIGHT, REST_HIP_HEIGHT, SHIN_LENGTH, THIGH_LENGTH } from './proportions';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function poseLegs(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const rig = humanoid.rig;
  // --- Legs & hips ---
  const body = rig.body;
  if (state.dead !== undefined) {
    const fall = Math.min(1, state.dead * 1.6);
    body.rotation.set((-Math.PI / 2) * (fall * fall), 0, 0);
    body.position.set(0, lerp(REST_HIP_HEIGHT, 0.22, fall), 0);
    rig.legR.rotation.set(lerp(rig.legR.rotation.x, 0.2, fall), 0, 0);
    rig.legL.rotation.set(lerp(rig.legL.rotation.x, -0.2, fall), 0, 0);
    rig.kneeR.rotation.x = rig.kneeL.rotation.x = lerp(rig.kneeR.rotation.x, 0.1, fall);
    rig.armR.rotation.set(-2.6 * fall, 0, -0.5);
    rig.armL.rotation.set(-2.4 * fall, 0, 0.5);
    humanoid.hipHeight = body.position.y;
  } else if (state.roll !== undefined) {
    const rollProgress = state.roll;
    body.rotation.set(rollProgress * Math.PI * 2, 0, 0);
    body.position.set(0, REST_HIP_HEIGHT - Math.sin(rollProgress * Math.PI) * 0.45, 0);
    for (const [leg, knee, foot] of [
      [rig.legR, rig.kneeR, rig.footR],
      [rig.legL, rig.kneeL, rig.footL],
    ] as const) {
      leg.rotation.set(-1.4, 0, 0);
      knee.rotation.x = 2.2;
      foot.rotation.x = 0.3;
    }
    rig.armR.rotation.set(-1.2, 0, 0);
    rig.armL.rotation.set(-1.2, 0, 0);
    rig.elbowR.rotation.x = rig.elbowL.rotation.x = -1.5;
    rig.torso.rotation.x = 0.6;
    humanoid.hipHeight = body.position.y;
  } else {
    poseWalkingLegs(humanoid, frame, dt);
  }
}

/** Standing, walking and running: feet from the gait cycle, hips as high as they allow, a lean into turns. */
function poseWalkingLegs(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const rig = humanoid.rig;
  const pose = humanoid.currentPose;
  const body = rig.body;
  const walkAmount = frame.walkAmount,
    runAmount = frame.runAmount,
    limp = frame.limp,
    feet = frame.feet,
    stanceFraction = frame.stanceFraction;
  const stance = pose.stance * (1 - walkAmount);
  const idleFootZ = [-0.03 - 0.17 * stance, 0.03 + 0.2 * stance];
  const sway = Math.sin(humanoid.time * 0.8) * 0.012 * (1 - walkAmount); // idle weight shift
  // hips sit as high as the planted feet allow: this creates the natural bob
  const maxLegLength = THIGH_LENGTH + SHIN_LENGTH - 0.012;
  let hip = REST_HIP_HEIGHT - 0.018 - Math.max(0, pose.crouch) - runAmount * 0.05;
  const footZ = [0, 0],
    footLift = [0, 0],
    footPitch = [0, 0];
  for (let i = 0; i < 2; i++) {
    footZ[i] = lerp(idleFootZ[i], feet[i].z, walkAmount);
    footLift[i] = feet[i].lift * walkAmount;
    footPitch[i] = feet[i].pitch;
    if (state.grounded && (feet[i].planted || walkAmount < 1)) {
      hip = Math.min(
        hip,
        Math.sqrt(Math.max(0, maxLegLength * maxLegLength - footZ[i] * footZ[i])) + ANKLE_HEIGHT + footLift[i],
      );
    }
  }
  hip += Math.max(0, -pose.crouch); // hop
  // a springier or heavier gait: some people dip further between steps
  if (humanoid.style.bounce > 1)
    hip -= (humanoid.style.bounce - 1) * 0.025 * (0.5 + 0.5 * Math.cos(humanoid.gaitPhase * Math.PI * 4)) * walkAmount;
  // limping: the body sags onto the good leg while the hurt (right) one is down
  if (limp > 0 && feet[0].planted) hip -= limp * 0.045 * walkAmount;
  // flight phase: both feet off the ground, the body floats up between strides
  const flightProgress = Math.max(0, ((humanoid.gaitPhase % 0.5) - stanceFraction) / (0.5 - stanceFraction));
  if (stanceFraction < 0.5) hip += runAmount * 0.07 * Math.sin(Math.PI * Math.min(1, flightProgress));
  humanoid.hipHeight = lerp(humanoid.hipHeight, hip, damp(state.land ? 30 : 22, dt));
  body.position.set(sway, humanoid.hipHeight, 0);
  const lean =
    clamp(-humanoid.turnRate * frame.speed * 0.025, -0.22, 0.22) +
    (limp > 0 ? limp * walkAmount * (feet[0].planted ? 0.07 : -0.02) : 0);
  body.rotation.set(0, 0, lean);

  const legs = [
    [rig.legR, rig.kneeR, rig.footR],
    [rig.legL, rig.kneeL, rig.footL],
  ] as const;
  for (let i = 0; i < 2; i++) {
    const [leg, knee, foot] = legs[i];
    if (!state.grounded) {
      // tucked jump pose
      const air = i === 0 ? [0.2, -0.55] : [-0.22, -0.68];
      solveLegIK(leg, knee, foot, air[0], air[1], 0.3);
    } else {
      // compensate for the pelvis twist so feet stay pointing along the path
      solveLegIK(leg, knee, foot, footZ[i], -humanoid.hipHeight + ANKLE_HEIGHT + footLift[i], footPitch[i]);
      leg.rotation.y = -pose.hipYaw * 0.8;
    }
  }
}

/** Two-bone leg IK in the walking plane: place the ankle at (z forward, y up) relative to the hip. */
function solveLegIK(leg: THREE.Bone, knee: THREE.Bone, foot: THREE.Bone, z: number, y: number, pitch: number) {
  const distance = clamp(Math.hypot(z, y), 0.2, THIGH_LENGTH + SHIN_LENGTH - 1e-4);
  const alpha = Math.atan2(z, -y);
  const beta = Math.acos(
    clamp(
      (THIGH_LENGTH * THIGH_LENGTH + distance * distance - SHIN_LENGTH * SHIN_LENGTH) / (2 * THIGH_LENGTH * distance),
      -1,
      1,
    ),
  );
  const bend =
    Math.PI -
    Math.acos(
      clamp(
        (THIGH_LENGTH * THIGH_LENGTH + SHIN_LENGTH * SHIN_LENGTH - distance * distance) /
          (2 * THIGH_LENGTH * SHIN_LENGTH),
        -1,
        1,
      ),
    );
  leg.rotation.set(-(alpha + beta), 0, 0);
  knee.rotation.x = bend;
  foot.rotation.x = pitch - leg.rotation.x - bend;
}
