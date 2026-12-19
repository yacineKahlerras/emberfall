// Secondary motion: the cape and the helmet plume swing on springs, pushed by speed, starts and stops, turns
// and the wind.
import { clamp } from '../../core/math';
import { wind, windGust } from './wind';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function updateCapeAndPlume(humanoid: Humanoid, frame: AnimFrame, dt: number) {
  const state = frame.state;
  const speed = frame.speed,
    runAmount = frame.runAmount;
  // --- Secondary motion: cape and plume on springs, pushed by speed, starts and stops, turns and the wind ---
  const now = performance.now() * 0.001;
  const gust = windGust(now);
  const yaw = humanoid.root.rotation.y,
    sinYaw = Math.sin(yaw),
    cosYaw = Math.cos(yaw);
  const windFwd = (wind.x * sinYaw + wind.z * cosYaw) * gust; // wind along the facing (+ blows at the back)
  const windSide = (wind.x * cosYaw - wind.z * sinYaw) * gust; // toward the model's +X (left)
  const moveAmount = Math.min(1, speed / 5);
  if (humanoid.cape) {
    const cape = humanoid.cape;
    const flutter =
      Math.sin(humanoid.time * 9) * 0.05 * (0.3 + moveAmount) + Math.sin(humanoid.time * 13.7 + 1) * 0.035 * gust;
    const want =
      0.08 +
      moveAmount * 0.35 +
      runAmount * 0.35 +
      flutter +
      (state.grounded ? 0 : 0.6 - 0.75 * (state.swim ?? 0)) -
      Math.min(0, humanoid.currentPose.torsoPitch) * 0.5 +
      frame.seatAmount * 0.45 +
      clamp(humanoid.acceleration * 0.018, -0.15, 0.3) +
      Math.max(0, -windFwd) * 0.22 -
      Math.max(0, windFwd) * 0.05;
    humanoid.capeLiftVelocity += ((want - cape.rotation.x) * 70 - humanoid.capeLiftVelocity * 8) * dt;
    cape.rotation.x = clamp(cape.rotation.x + humanoid.capeLiftVelocity * dt, -0.05, 1.5);
    const sideWant = clamp(humanoid.turnRate * speed * 0.02 + windSide * 0.12, -0.35, 0.35);
    humanoid.capeSideSwingVelocity +=
      ((sideWant - humanoid.capeSideSwing) * 50 - humanoid.capeSideSwingVelocity * 6) * dt;
    humanoid.capeSideSwing += humanoid.capeSideSwingVelocity * dt;
    cape.rotation.z = humanoid.capeSideSwing;
  }
  if (humanoid.look.plume !== undefined) {
    // crest: trails back with speed, bobs with the stride, leans out on turns and in the wind
    const want =
      -moveAmount * 0.18 - runAmount * 0.12 - clamp(humanoid.acceleration * 0.012, -0.12, 0.2) + windFwd * 0.06;
    humanoid.plumePitchVelocity +=
      ((want - humanoid.plumePitch) * 120 - humanoid.plumePitchVelocity * 7 + clamp(frame.hipVelocity, -3, 3) * 4) * dt;
    humanoid.plumePitch = clamp(humanoid.plumePitch + humanoid.plumePitchVelocity * dt, -0.45, 0.25);
    const sideWant = clamp(humanoid.turnRate * speed * 0.012 - windSide * 0.05, -0.25, 0.25);
    humanoid.plumeRollVelocity += ((sideWant - humanoid.plumeRoll) * 110 - humanoid.plumeRollVelocity * 7) * dt;
    humanoid.plumeRoll += humanoid.plumeRollVelocity * dt;
    humanoid.rig.plume.rotation.set(
      humanoid.plumePitch + Math.sin(humanoid.time * 11) * 0.012 * gust,
      0,
      humanoid.plumeRoll,
    );
  }
}
