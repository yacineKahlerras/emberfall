// What is underfoot at a point of the world, for footstep sounds.
import type { Surface } from './audio/dsp';
import {
  CASTLE,
  CITY,
  HAMLET,
  LAKE,
  MARSH,
  MARSH_WATER,
  RUINS,
  STONES,
  BANDITS,
  GRAVEYARD,
  heightAt,
  inCrypt,
  roadDistance,
  distanceToCastle,
  distanceToLake,
} from '../world/layout';

export type { Surface };

interface Region {
  surface: Surface;
  x?: number;
  z?: number;
  r?: number;
  x0?: number;
  x1?: number;
  z0?: number;
  z1?: number;
  y0?: number;
  y1?: number;
}
const regions: Region[] = [];

/**
 * Register an area with its own surface (jetties, bridges, plank floors, a stone plaza...). Circles take
 * {x, z, r}, boxes take {x0, x1, z0, z1}; optional y0/y1 limit it to a height band (a bridge deck but not the
 * stream under it). Later registrations win. Returns a function that removes it.
 * @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports.
 */
export function addSurface(region: Region) {
  regions.push(region);
  return () => {
    const index = regions.indexOf(region);
    if (index >= 0) regions.splice(index, 1);
  };
}

/**
 * Best guess of the surface at (x, z). Pass the foot height y when known: standing clearly above the terrain
 * means a raised deck (jetty, bridge, house floor), which is wood.
 */
export function surfaceAt(x: number, z: number, y?: number): Surface {
  for (let i = regions.length - 1; i >= 0; i--) {
    const region = regions[i];
    if (y !== undefined && ((region.y0 !== undefined && y < region.y0) || (region.y1 !== undefined && y > region.y1)))
      continue;
    if (
      region.r !== undefined
        ? Math.hypot(x - region.x!, z - region.z!) < region.r
        : x > region.x0! && x < region.x1! && z > region.z0! && z < region.z1!
    )
      return region.surface;
  }
  if (inCrypt(x, z)) return 'crypt';
  const groundHeight = heightAt(x, z);
  const isNear = (place: { x: number; z: number; r: number }, radiusScale = 1) =>
    Math.hypot(x - place.x, z - place.z) < place.r * radiusScale;
  if (y !== undefined && y > groundHeight + 0.35)
    return isNear(CITY, 1.1) || distanceToCastle(x, z) < CASTLE.half + 4 ? 'stone' : 'wood';
  // wading (the lake rule matches world/reactive.ts, which draws the splashes and rings)
  if (isNear(MARSH, 1.15) && !isNear(GRAVEYARD) && groundHeight < MARSH_WATER + 0.04) return 'water';
  if (distanceToLake(x, z) < LAKE.r + 3 && groundHeight < MARSH_WATER - 0.02) return 'water';
  // built-up places
  if (isNear(CITY, 1.02)) return 'stone';
  if (distanceToCastle(x, z) < CASTLE.half + 2) return 'stone';
  if (isNear(RUINS, 0.8) || isNear(STONES, 0.6)) return 'stone';
  if (roadDistance(x, z) < 2.6) return 'dirt';
  if (isNear(HAMLET, 0.7) || isNear(BANDITS, 0.75)) return 'dirt';
  return 'grass';
}

/** How deep the water stands at (x, z), in metres: 0 on dry land. The lake and the fen pools share one level. */
export function waterDepthAt(x: number, z: number) {
  if (inCrypt(x, z)) return 0;
  const inside = distanceToLake(x, z) < LAKE.r + 3 || Math.hypot(x - MARSH.x, z - MARSH.z) < MARSH.r * 1.2;
  return inside ? Math.max(0, MARSH_WATER - heightAt(x, z)) : 0;
}
