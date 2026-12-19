// Line of sight: can an enemy see a point through walls, rocks, hills and trees?
import { RAPIER, isScenery, world } from '../../core/physics';
import * as THREE from 'three';

export const sightRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
/** True if nothing solid (walls, rocks, hills, trees) blocks the view between two points. */
export function lineOfSight(a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = d.length();
  if (len < 0.5) return true;
  d.divideScalar(len);
  sightRay.origin = { x: a.x, y: a.y, z: a.z };
  sightRay.dir = { x: d.x, y: d.y, z: d.z };
  const hit = world.castRay(sightRay, len - 0.4, true, undefined, undefined, undefined, undefined, isScenery);
  return !hit;
}
