// Colliders for small props: they stop walking but let the camera pass through.
import * as THREE from 'three';
import { staticBox, staticCylinder, cameraIgnoredColliders } from '../../../core/physics';
import { yawQuaternion } from './ground-frame';

/** A collider that stops walking but lets the camera pass (small props). */
export function propBox(
  x: number,
  y: number,
  z: number,
  hx: number,
  hy: number,
  hz: number,
  rot: THREE.Quaternion | number = 0,
) {
  const collider = staticBox(x, y, z, hx, hy, hz, typeof rot === 'number' ? yawQuaternion(rot) : rot);
  cameraIgnoredColliders.add(collider.handle);
  return collider;
}
export function propCylinder(x: number, y: number, z: number, halfHeight: number, radius: number) {
  const collider = staticCylinder(x, y, z, halfHeight, radius);
  cameraIgnoredColliders.add(collider.handle);
  return collider;
}
