// Colliders for small props: they stop walking but let the camera pass through.
import * as THREE from 'three';
import { staticBox, staticCylinder, camIgnore } from '../../../core/physics';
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
  camIgnore.add(collider.handle);
  return collider;
}
export function propCyl(x: number, y: number, z: number, halfHeight: number, radius: number) {
  const collider = staticCylinder(x, y, z, halfHeight, radius);
  camIgnore.add(collider.handle);
  return collider;
}
