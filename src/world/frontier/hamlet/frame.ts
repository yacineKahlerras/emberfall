// Where Millbrook sits, and helpers for points around its yard.
import { HAMLET } from '../../layout';
import { yawToward } from '../props';

export const { x: cx, z: cz } = HAMLET;
const DEG = Math.PI / 180;

/** Hamlet yard position at an angle (degrees, 0 = +X / east, 90 = +Z / south) and radius. */
export const at = (deg: number, r: number): [number, number] => [
  HAMLET.x + Math.cos(deg * DEG) * r,
  HAMLET.z + Math.sin(deg * DEG) * r,
];
/** Yaw that faces a point toward the centre of the yard. */
export const yard = (x: number, z: number) => yawToward(x, z, cx, cz);
