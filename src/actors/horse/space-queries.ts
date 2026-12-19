// Physics probes for placing the horse and rider: floor height below a point, room to stand.
import { isScenery, RAPIER, world } from '../../core/physics';

/** Ray from (x, y, z) straight down onto scenery: the floor height, or null. */
export function floorAt(x: number, y: number, z: number, reach = 4) {
  const hit = world.castRay(
    new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }),
    reach,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    isScenery,
  );
  return hit ? y - hit.timeOfImpact : null;
}

/** Is there room for a standing character (feet at y)? */
export function hasStandingRoomAt(x: number, y: number, z: number, exclude?: RAPIER.Collider) {
  const shape = new RAPIER.Capsule(0.42, 0.34);
  return !world.intersectionWithShape(
    { x, y: y + 0.97, z },
    { x: 0, y: 0, z: 0, w: 1 },
    shape,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    exclude,
  );
}
