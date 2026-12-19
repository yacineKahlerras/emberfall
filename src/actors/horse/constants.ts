// Fixed numbers for Bramble: name, gait speeds, body proportions, home spot and the gait footfall order.

export const HORSE_NAME = 'Bramble';
export const WALK_SPEED = 2.6,
  TROT_SPEED = 8.5,
  GALLOP_SPEED = 15;
export const BARREL_REST_HEIGHT = 1.2; // barrel centre above the ground at rest
export const FETLOCK_HEIGHT = 0.19; // fetlock joint above the ground when the hoof is planted
export const PASTERN_PLANTED_ANGLE = 0.6; // pastern slope (radians forward of vertical) while the hoof is planted
export const HEAD_REST_PITCH = 1.18;
export const HORSE_HOME = { x: 16.5, z: 13, yaw: -2.4 }; // by Brann's camp, clear of the tent and fire

/** Phase at which each leg touches down, per gait. Order: LF, RF, LH, RH. */
export const GAIT_PHASE_OFFSETS = {
  walk: [0.25, 0.75, 0, 0.5], // lateral four-beat: LH, LF, RH, RF
  trot: [0.5, 1.0, 0, 0.5], // diagonal pairs
  gallop: [0.38, 1.5, 0, 0.12], // transverse, right lead: LH, RH, LF, RF, then suspension
};
