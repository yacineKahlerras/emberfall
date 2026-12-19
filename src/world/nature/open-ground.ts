import {
  CAMP,
  CASTLE,
  CITY,
  LAKE,
  MARSH,
  KEEP_CLEAR,
  distanceToCastle,
  distanceToCity,
  distanceToLake,
  heightAt,
  roadDistance,
  edgeRadius,
} from '../layout';

/** Whether (x, z) is open countryside where wild plants may grow: away from roads, town, castle, lake, camp, marsh and the edge. */
export function isOpenGround(x: number, z: number) {
  return (
    roadDistance(x, z) > 6 &&
    distanceToCity(x, z) > CITY.r + 4 &&
    distanceToCastle(x, z) > CASTLE.half + 6 &&
    distanceToLake(x, z) > LAKE.r + 3 &&
    Math.hypot(x - CAMP.x, z - CAMP.z) > 14 &&
    Math.hypot(x, z) < edgeRadius(x, z) - 44 &&
    heightAt(x, z) < 14 &&
    Math.hypot(x - MARSH.x, z - MARSH.z) > MARSH.r * 0.8 &&
    KEEP_CLEAR().every((spot) => Math.hypot(x - spot.x, z - spot.z) > spot.r + 6)
  );
}
