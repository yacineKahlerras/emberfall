// Body measurements shared by the animation steps: leg bone lengths, rest hip height, mouth height, riding seat.

/** Height of the mouth bone above the head bone (metres). */
export const MOUTH_HEIGHT = 0.11;

/** Riding seat: pelvis just above the saddle, thighs forward and out round the barrel, heels down. */
export const RIDING_SEAT = { hip: 0.09, thigh: -0.82, spread: 0.7, knee: 1.4, shinIn: 0.6, foot: -0.5 };

/** Thigh and shin bone lengths, ankle height above the sole, and the hip height when standing (metres). */
export const THIGH_LENGTH = 0.42,
  SHIN_LENGTH = 0.4,
  ANKLE_HEIGHT = 0.081,
  REST_HIP_HEIGHT = 0.9;
