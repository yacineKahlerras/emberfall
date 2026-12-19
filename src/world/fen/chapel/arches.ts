/** Wall frames and pointed (gothic) arch outlines, shared by the walls, windows and doorway. */

import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { FLOOR_Y, WALL_THICKNESS } from './layout';

// ---------- pointed arches ----------
/** Closed outline of a pointed (gothic) opening: width w, sill height, spring line, arc radius r >= w/2. */
export function archOutline(
  path: THREE.Path,
  centerX: number,
  width: number,
  sill: number,
  spring: number,
  radius: number,
) {
  const archHeight = Math.sqrt(radius * radius - (radius - width / 2) ** 2);
  const arcEnd = Math.atan2(archHeight, radius - width / 2);
  path.moveTo(centerX - width / 2, sill);
  path.lineTo(centerX + width / 2, sill);
  path.lineTo(centerX + width / 2, spring);
  path.absarc(centerX + width / 2 - radius, spring, radius, 0, arcEnd, false);
  path.absarc(centerX - width / 2 + radius, spring, radius, Math.PI - arcEnd, Math.PI, false);
  path.lineTo(centerX - width / 2, sill);
  return spring + archHeight;
}

/** A wall-thick slab from a flat outline, centred on its plane. */
export function extrudeWall(shape: THREE.Shape) {
  return new THREE.ExtrudeGeometry(shape, { depth: WALL_THICKNESS, bevelEnabled: false, curveSegments: 10 }).translate(
    0,
    0,
    -WALL_THICKNESS / 2,
  );
}

/** A wall's own frame: origin at (x, z) on the floor, local x along the wall, turned by `rot`. */
export interface Frame {
  x: number;
  z: number;
  rot: number;
}
/** World (x, z) of a point `localX` along the wall (and `localZ` out of it). */
export const frameToWorld = (frame: Frame, localX: number, localZ = 0) =>
  localToWorld(frame.x, frame.z, frame.rot)(localX, localZ);
/** World (x, y, z) of a point `localX` along the wall, `y` above the floor. */
export const framePoint = (frame: Frame, localX: number, y: number): [number, number, number] => {
  const [x, z] = frameToWorld(frame, localX);
  return [x, FLOOR_Y + y, z];
};
