// Where an Emberling may hide: dry, gentle ground away from roads, towns, the lake, camps and landmarks.
import {
  CITY,
  CASTLE,
  LAKE,
  CAMP,
  KEEP_CLEAR,
  MARSH_WATER,
  heightAt,
  roadDistance,
  edgeRadius,
  distanceToCity,
  distanceToCastle,
  distanceToLake,
} from '../../world/layout';
import { isFree } from '../../world/nature';

export function isGoodSecretSpot(x: number, z: number) {
  const height = heightAt(x, z);
  if (height < MARSH_WATER + 0.45 || height > 16) return false;
  if (Math.hypot(x, z) > edgeRadius(x, z) - 42) return false;
  if (
    roadDistance(x, z) < 5 ||
    distanceToCity(x, z) < CITY.r + 8 ||
    distanceToCastle(x, z) < CASTLE.half + 8 ||
    distanceToLake(x, z) < LAKE.r + 5
  )
    return false;
  if (Math.hypot(x - CAMP.x, z - CAMP.z) < 16) return false;
  if (!KEEP_CLEAR().every((spot) => Math.hypot(x - spot.x, z - spot.z) > spot.r + 8)) return false;
  const slope =
    Math.abs(heightAt(x + 1.5, z) - heightAt(x - 1.5, z)) + Math.abs(heightAt(x, z + 1.5) - heightAt(x, z - 1.5));
  return slope < 1.1 && isFree(x, z, 3);
}
