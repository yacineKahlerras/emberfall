// A batched cylinder stretched between two points (ropes, poles, logs), and the vec3 shorthand used to pass them.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { UP } from './ground-frame';

/** A cylinder (rope, pole, log) from a to b. */
export function cylinderBetween(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  color: THREE.ColorRepresentation,
  segments = 5,
  endRadius = radius,
) {
  const length = start.distanceTo(end);
  const geometry = new THREE.CylinderGeometry(endRadius, radius, length, segments);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, end.clone().sub(start).normalize()));
  batch.add(geometry, color, start.clone().add(end).multiplyScalar(0.5));
}
export const vec3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
