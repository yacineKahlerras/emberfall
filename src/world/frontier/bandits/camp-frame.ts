// Where Redcap Hollow sits: its centre, palisade radius and gate direction, plus helpers for points around the camp.
import { BANDITS } from '../../layout';
import { yawToward } from '../props';

export const { x: CAMP_X, z: CAMP_Z } = BANDITS;
export const PALISADE_RADIUS = BANDITS.r - 4; // palisade radius
/** Gate faces the road to Millbrook (east-south-east). */
export const GATE_ANGLE = Math.atan2(150 - CAMP_Z, -142 - CAMP_X);
export const campPoint = (angle: number, radius: number): [number, number] => [
  CAMP_X + Math.cos(angle) * radius,
  CAMP_Z + Math.sin(angle) * radius,
];
export const yawToFire = (x: number, z: number) => yawToward(x, z, CAMP_X, CAMP_Z);
/** Half the gate opening in the palisade, as an angle around the camp centre. */
export const GATE_HALF_GAP_ANGLE = 3.3 / PALISADE_RADIUS;
