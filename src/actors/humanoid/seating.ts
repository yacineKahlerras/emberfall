// Sitting: astride a horse (legs round the barrel, the root on the saddle) or on a bench (thighs forward,
// feet planted, or dangling for children).
import { clamp, lerp } from '../../core/math';
import { ANKLE_HEIGHT, RIDING_SEAT, SHIN_LENGTH, THIGH_LENGTH } from './proportions';
import type { AnimFrame } from './types';
import type { Humanoid } from './humanoid';

export function poseSeated(humanoid: Humanoid, frame: AnimFrame) {
  const state = frame.state;
  const rig = humanoid.rig;
  const body = rig.body;
  // riding: blend the legs into the seat (the root sits on the saddle)
  const seat = state.dead === undefined && state.roll === undefined ? (state.seated ?? 0) : 0;
  if (seat > 0) {
    body.position.set(body.position.x * (1 - seat), lerp(body.position.y, RIDING_SEAT.hip, seat), 0);
    body.rotation.set(0, 0, body.rotation.z * (1 - seat));
    rig.hips.rotation.set(0, rig.hips.rotation.y * (1 - seat), rig.hips.rotation.z * (1 - seat));
    const legs = [
      [rig.legR, rig.kneeR, rig.footR, -1],
      [rig.legL, rig.kneeL, rig.footL, 1],
    ] as const;
    for (const [leg, knee, foot, side] of legs) {
      leg.rotation.set(
        lerp(leg.rotation.x, RIDING_SEAT.thigh, seat),
        leg.rotation.y * (1 - seat),
        lerp(leg.rotation.z, side * RIDING_SEAT.spread, seat),
      );
      knee.rotation.x = lerp(knee.rotation.x, RIDING_SEAT.knee, seat);
      foot.rotation.x = lerp(foot.rotation.x, RIDING_SEAT.foot, seat);
    }
  }
  rig.kneeR.rotation.z = RIDING_SEAT.shinIn * seat;
  rig.kneeL.rotation.z = -RIDING_SEAT.shinIn * seat;
  frame.seatAmount = seat;
  // sitting on a bench: pelvis on the seat, thighs forward, shins down, feet flat (and swinging a little)
  const sitAmount = frame.sitAmount;
  if (sitAmount > 0) {
    const hipLocal = ((state.sitY ?? 0.56) + 0.1) / humanoid.scale;
    body.position.set(body.position.x * (1 - sitAmount), lerp(body.position.y, hipLocal, sitAmount), 0);
    body.rotation.set(0, 0, body.rotation.z * (1 - sitAmount));
    rig.hips.rotation.set(0, rig.hips.rotation.y * (1 - sitAmount), rig.hips.rotation.z * (1 - sitAmount));
    // shorter folk (children) dangle their feet; adults plant them
    const reach = hipLocal - ANKLE_HEIGHT - 0.01 - THIGH_LENGTH * Math.cos(1.25);
    const shin = Math.acos(clamp(reach / SHIN_LENGTH, -1, 1)); // shin angle from vertical needed to reach the ground
    const legs = [
      [rig.legR, rig.kneeR, rig.footR, -1],
      [rig.legL, rig.kneeL, rig.footL, 1],
    ] as const;
    for (const [leg, knee, foot, side] of legs) {
      const dangle = reach > SHIN_LENGTH ? Math.sin(humanoid.time * 2.2 + side) * 0.25 : 0;
      const shinAngle = (reach > SHIN_LENGTH ? 0.05 : -shin * 0.6) + dangle; // feet tuck back under when the seat is low
      leg.rotation.set(
        lerp(leg.rotation.x, -1.25, sitAmount),
        leg.rotation.y * (1 - sitAmount),
        lerp(leg.rotation.z, side * 0.08, sitAmount),
      );
      knee.rotation.x = lerp(knee.rotation.x, 1.25 + shinAngle, sitAmount);
      foot.rotation.x = lerp(foot.rotation.x, -shinAngle, sitAmount);
    }
  }
}
