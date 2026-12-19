// A batched cylinder stretched between two points (ropes, poles, logs), and the vec3 shorthand used to pass them.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { UP } from './ground-frame';

/** A cylinder (rope, pole, log) from a to b. */
export function cylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  r: number,
  color: THREE.ColorRepresentation,
  seg = 5,
  rEnd = r,
) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(rEnd, r, len, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  batch.add(g, color, a.clone().add(b).multiplyScalar(0.5));
}
export const vec3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
