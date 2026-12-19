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
  distCastle,
  distLake,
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
 */
export function addSurface(region: Region) {
  regions.push(region);
  return () => {
    const i = regions.indexOf(region);
    if (i >= 0) regions.splice(i, 1);
  };
}

/**
 * Best guess of the surface at (x, z). Pass the foot height y when known: standing clearly above the terrain
 * means a raised deck (jetty, bridge, house floor), which is wood.
 */
export function surfaceAt(x: number, z: number, y?: number): Surface {
  for (let i = regions.length - 1; i >= 0; i--) {
    const g = regions[i];
    if (y !== undefined && ((g.y0 !== undefined && y < g.y0) || (g.y1 !== undefined && y > g.y1))) continue;
    if (g.r !== undefined ? Math.hypot(x - g.x!, z - g.z!) < g.r : x > g.x0! && x < g.x1! && z > g.z0! && z < g.z1!)
      return g.surface;
  }
  if (inCrypt(x, z)) return 'crypt';
  const h = heightAt(x, z);
  const near = (p: { x: number; z: number; r: number }, k = 1) => Math.hypot(x - p.x, z - p.z) < p.r * k;
  if (y !== undefined && y > h + 0.35) return near(CITY, 1.1) || distCastle(x, z) < CASTLE.half + 4 ? 'stone' : 'wood';
  // wading (the lake rule matches world/reactive.ts, which draws the splashes and rings)
  if (near(MARSH, 1.15) && !near(GRAVEYARD) && h < MARSH_WATER + 0.04) return 'water';
  if (distLake(x, z) < LAKE.r + 3 && h < MARSH_WATER - 0.02) return 'water';
  // built-up places
  if (near(CITY, 1.02)) return 'stone';
  if (distCastle(x, z) < CASTLE.half + 2) return 'stone';
  if (near(RUINS, 0.8) || near(STONES, 0.6)) return 'stone';
  if (roadDistance(x, z) < 2.6) return 'dirt';
  if (near(HAMLET, 0.7) || near(BANDITS, 0.75)) return 'dirt';
  return 'grass';
}

/** How deep the water stands at (x, z), in metres: 0 on dry land. The lake and the fen pools share one level. */
export function waterDepthAt(x: number, z: number) {
  if (inCrypt(x, z)) return 0;
  const inside = distLake(x, z) < LAKE.r + 3 || Math.hypot(x - MARSH.x, z - MARSH.z) < MARSH.r * 1.2;
  return inside ? Math.max(0, MARSH_WATER - heightAt(x, z)) : 0;
}
