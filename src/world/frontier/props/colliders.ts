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
  const c = staticBox(x, y, z, hx, hy, hz, typeof rot === 'number' ? yawQuaternion(rot) : rot);
  camIgnore.add(c.handle);
  return c;
}
export function propCyl(x: number, y: number, z: number, hh: number, r: number) {
  const c = staticCylinder(x, y, z, hh, r);
  camIgnore.add(c.handle);
  return c;
}
