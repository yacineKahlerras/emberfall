import { distToSegment, fbm, smoothstep } from '../core/math';

// Where everything sits on the map. North is -Z.
export const CITY = { x: 0, z: 55, r: 38 };
export const CASTLE = { x: 0, z: -122, half: 34 };
export const FOREST_W = { x: -100, z: -10, r: 58 };
export const FOREST_E = { x: 105, z: -70, r: 45 };
export const LAKE = { x: 92, z: 45, r: 26 };
export const CAMP = { x: 9, z: 6 }; // Captain Brann's camp on the north road
export const WORLD_SIZE = 400;
export const BOUNDARY = 172;
export const SPAWN = { x: 0, z: 68 };

/** Places in the wilds that need open ground: boss arenas, camps, shrines. Trees keep clear of them. */
export const POI = {
  treant: { x: FOREST_W.x - 16, z: FOREST_W.z - 20, r: 17 },
  woodcutter: { x: FOREST_W.x + 40, z: FOREST_W.z + 24, r: 8 },
  herbalist: { x: FOREST_W.x + 6, z: FOREST_W.z + 30, r: 8 },
  glade: { x: FOREST_W.x - 30, z: FOREST_W.z + 16, r: 7 },
  wolfDen: { x: FOREST_W.x + 14, z: FOREST_W.z - 34, r: 9 },
  brood: { x: FOREST_E.x + 2, z: FOREST_E.z - 6, r: 16 },
  hunter: { x: FOREST_E.x - 36, z: FOREST_E.z + 22, r: 8 },
  thornShrine: { x: FOREST_E.x + 24, z: FOREST_E.z + 20, r: 6 },
};
export const POIS = Object.values(POI);

export const ROADS: [number, number, number, number][] = [
  [0, 40, 0, -86], // city -> castle gate
  [-14, 52, -55, 30], // city -> west woods
  [14, 45, 60, 20], // city -> lake
];

export function roadDistance(x: number, z: number) {
  let d = Infinity;
  for (const [ax, az, bx, bz] of ROADS) d = Math.min(d, distToSegment(x, z, ax, az, bx, bz));
  return d;
}

export const distCity = (x: number, z: number) => Math.hypot(x - CITY.x, z - CITY.z);
export const distCastle = (x: number, z: number) => Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z));
export const distLake = (x: number, z: number) => Math.hypot(x - LAKE.x, z - LAKE.z);

/** Terrain height. Towns, roads and the castle are flattened; mountains ring the edge. */
export function heightAt(x: number, z: number) {
  let h = fbm(x * 0.011 + 3.1, z * 0.011 - 1.7) * 9 + fbm(x * 0.06, z * 0.06, 2) * 0.5;
  const flat = Math.min(
    smoothstep(CITY.r, CITY.r + 20, distCity(x, z)),
    smoothstep(CASTLE.half + 4, CASTLE.half + 24, distCastle(x, z)),
    smoothstep(3, 14, roadDistance(x, z)),
    smoothstep(6, 18, Math.hypot(x - CAMP.x, z - CAMP.z)),
  );
  h *= flat;
  const r = Math.hypot(x, z);
  // mountains ring the map, but open into a valley around the castle
  h += smoothstep(135, 190, r) * (30 + fbm(x * 0.03, z * 0.03) * 22) * smoothstep(CASTLE.half + 6, CASTLE.half + 34, distCastle(x, z));
  h -= (1 - smoothstep(LAKE.r * 0.35, LAKE.r, distLake(x, z))) * 3.4;
  return h;
}

export type Zone = 'city' | 'castle' | 'forestW' | 'forestE' | 'lake' | 'fields';
export const ZONE_NAMES: Record<Zone, [string, string]> = {
  city: ['Emberfall', 'A town at the edge of the wilds'],
  castle: ['Ravenhold Keep', 'Its stones remember the war'],
  forestW: ['The Whispering Woods', 'Something glows between the trees'],
  forestE: ['Thornwood', 'Few travelers return the same'],
  lake: ['Mirrormere', 'Still water, still as glass'],
  fields: ['The Amber Fields', ''],
};

export function zoneAt(x: number, z: number): Zone {
  if (distCity(x, z) < CITY.r + 6) return 'city';
  if (distCastle(x, z) < CASTLE.half + 8) return 'castle';
  if (Math.hypot(x - FOREST_W.x, z - FOREST_W.z) < FOREST_W.r) return 'forestW';
  if (Math.hypot(x - FOREST_E.x, z - FOREST_E.z) < FOREST_E.r) return 'forestE';
  if (distLake(x, z) < LAKE.r + 6) return 'lake';
  return 'fields';
}
