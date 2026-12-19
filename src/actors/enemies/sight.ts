// Line of sight: can an enemy see a point through walls, rocks, hills and trees?
import * as THREE from 'three';
import { RAPIER, isScenery, world } from '../../core/physics';

const sightRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

/** True if nothing solid (walls, rocks, hills, trees) blocks the view between two points. */
export function lineOfSight(from: THREE.Vector3, to: THREE.Vector3) {
  const direction = to.clone().sub(from);
  const length = direction.length();
  if (length < 0.5) return true;
  direction.divideScalar(length);
  sightRay.origin = { x: from.x, y: from.y, z: from.z };
  sightRay.dir = { x: direction.x, y: direction.y, z: direction.z };
  const hit = world.castRay(sightRay, length - 0.4, true, undefined, undefined, undefined, undefined, isScenery);
  return !hit;
}
