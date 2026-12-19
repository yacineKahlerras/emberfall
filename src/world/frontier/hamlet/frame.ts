// Where Millbrook sits, and helpers for points around its yard.
import { HAMLET } from '../../layout';
import { yawToward } from '../props';

export const { x: YARD_X, z: YARD_Z } = HAMLET;
const DEG_TO_RAD = Math.PI / 180;

/** Hamlet yard position at an angle (degrees, 0 = +X / east, 90 = +Z / south) and radius. */
export const yardPoint = (deg: number, distance: number): [number, number] => [
  HAMLET.x + Math.cos(deg * DEG_TO_RAD) * distance,
  HAMLET.z + Math.sin(deg * DEG_TO_RAD) * distance,
];
/** Yaw that faces a point toward the centre of the yard. */
export const yawToYard = (x: number, z: number) => yawToward(x, z, YARD_X, YARD_Z);
