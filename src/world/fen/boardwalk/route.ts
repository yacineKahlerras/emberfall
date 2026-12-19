/** Where the boardwalks run (their waypoints), how wide they are, and the keep-out strip along them. */

import { distToSegment } from '../../../core/math';
import { CHAPEL_STEPS_FOOT } from '../chapel';
import { addKeepOut } from '../common';

/** A waypoint (x, z). */
export type WalkPoint = [number, number];

/** From Hollow Rest's back gate to the foot of the chapel steps. */
export const MAIN_WALK: WalkPoint[] = [
  [135.4, 176],
  [143.5, 172.8],
  [151.2, 168.1],
  [158.3, 163.7],
  [163.2, 160.1],
  [CHAPEL_STEPS_FOOT.x, CHAPEL_STEPS_FOOT.z],
];
/** The spur that wanders north and gives out. */
export const SPUR_WALK: WalkPoint[] = [
  [150.9, 167.0],
  [149.4, 161.5],
  [146.6, 154.6],
  [143.4, 149.6],
];
export const WALK_WIDTH = 2.0;

const distanceToRoute = (points: WalkPoint[], x: number, z: number) => {
  let distance = Infinity;
  for (let i = 0; i + 1 < points.length; i++)
    distance = Math.min(distance, distToSegment(x, z, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]));
  return distance;
};
export function registerWalkKeepOut() {
  addKeepOut(
    (x, z, pad) =>
      distanceToRoute(MAIN_WALK, x, z) < WALK_WIDTH / 2 + 0.4 + pad ||
      distanceToRoute(SPUR_WALK, x, z) < WALK_WIDTH / 2 + 0.4 + pad,
  );
}
