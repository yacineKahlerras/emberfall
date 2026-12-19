import { distToSegment, fbm, smoothstep } from '../core/math';

// Where everything sits on the map. North is -Z.
export const CITY = { x: 0, z: 55, r: 38 };
export const CASTLE = { x: 0, z: -122, half: 34 };
export const FOREST_W = { x: -100, z: -10, r: 58 };
export const FOREST_E = { x: 105, z: -70, r: 45 };
export const LAKE = { x: 92, z: 45, r: 26 };
export const FOREST_S = { x: -92, z: 122, r: 34 }; // Bramblewood, between town and the bandits
export const PINES_W = { x: -212, z: 46, r: 40 }; // the dark pines of the western moor
/** Places where buildings and set pieces stand: trees and rocks keep out. */
export const KEEP_CLEAR = (): { x: number; z: number; r: number }[] => [
  HAMLET,
  BANDITS,
  GRAVEYARD,
  CHAPEL,
  RUINS,
  STONES,
];
/** Small spots where props lie flat on the ground (a picnic blanket, a bedroll): the grass is baked out there. Filled before buildGrass(). */
export const GRASS_CLEAR: { x: number; z: number; r: number }[] = [];
export const CAMP = { x: 9, z: 6 }; // Captain Brann's camp on the north road
// The wider world (south, east and west of the old valley)
export const HAMLET = { x: 6, z: 188, r: 24 }; // Millbrook: a farming hamlet with a windmill
export const BANDITS = { x: -172, z: 142, r: 28 }; // Redcap Hollow: the bandits' stockade
export const MARSH = { x: 168, z: 150, r: 50 }; // Gloamfen: black pools and dead trees
export const GRAVEYARD = { x: 122, z: 178, r: 15 }; // Hollow Rest: barrow graves on the marsh edge
export const CHAPEL = { x: 182, z: 158, r: 12 }; // a drowned chapel in the heart of the fen
export const RUINS = { x: -236, z: -46, r: 20 }; // Old Watch: a ruined tower held by the dead
export const STONES = { x: 238, z: -8, r: 15 }; // the Ninefold Stones on the eastern heath
export const MARSH_WATER = -0.55;
export const WORLD_SIZE = 720;
/** Radius where the walkable land ends, by direction: the valley narrows to the north around the keep. */
export function edgeRadius(x: number, z: number) {
  const distanceFromCentre = Math.hypot(x, z) || 1;
  const northness = Math.max(0, -z / distanceFromCentre);
  return 318 - 128 * northness * northness;
}
export const BOUNDARY = 300; // legacy: the widest the walkable land gets
export const SPAWN = { x: 0, z: 68 };
/**
 * The Barrow of Hollow Rest (src/world/crypt.ts): a sealed crypt built north of the map, outside the
 * terrain mesh, reached through the graveyard mausoleum. Inside this rect the ground is its flat floor.
 */
export const CRYPT = { x0: -14, x1: 14, z0: -500, z1: -390, floor: 0 };
export const inCrypt = (x: number, z: number) => x > CRYPT.x0 && x < CRYPT.x1 && z > CRYPT.z0 && z < CRYPT.z1;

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
  [0, 90, 4, 166], // city south gate -> Millbrook
  [-12, 192, -142, 150], // Millbrook -> Redcap Hollow
  [24, 190, 108, 172], // Millbrook -> Hollow Rest and the fen
  [-55, 30, -150, -24], // west woods -> Old Watch
  [-150, -24, -214, -42],
  [60, 20, 150, 6], // lake -> the eastern heath
  [150, 6, 222, -4],
];

export function roadDistance(x: number, z: number) {
  let nearest = Infinity;
  for (const [ax, az, bx, bz] of ROADS) nearest = Math.min(nearest, distToSegment(x, z, ax, az, bx, bz));
  return nearest;
}

export const distanceToCity = (x: number, z: number) => Math.hypot(x - CITY.x, z - CITY.z);
export const distanceToCastle = (x: number, z: number) => Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z));
export const distanceToLake = (x: number, z: number) => Math.hypot(x - LAKE.x, z - LAKE.z);

/** Terrain height. Towns, roads and the castle are flattened; mountains ring the edge. */
export function heightAt(x: number, z: number) {
  if (inCrypt(x, z)) return CRYPT.floor;
  let height = fbm(x * 0.011 + 3.1, z * 0.011 - 1.7) * 9 + fbm(x * 0.06, z * 0.06, 2) * 0.5;
  const flatness = Math.min(
    smoothstep(CITY.r, CITY.r + 20, distanceToCity(x, z)),
    smoothstep(CASTLE.half + 4, CASTLE.half + 24, distanceToCastle(x, z)),
    smoothstep(3, 14, roadDistance(x, z)),
    smoothstep(6, 18, Math.hypot(x - CAMP.x, z - CAMP.z)),
  );
  // flatten the hamlet, the stockade, the ruins and the stone circle
  height *= Math.min(
    smoothstep(HAMLET.r, HAMLET.r + 18, Math.hypot(x - HAMLET.x, z - HAMLET.z)),
    smoothstep(BANDITS.r - 4, BANDITS.r + 14, Math.hypot(x - BANDITS.x, z - BANDITS.z)) * 0.8 + 0.2,
    smoothstep(RUINS.r, RUINS.r + 14, Math.hypot(x - RUINS.x, z - RUINS.z)) * 0.7 + 0.3,
    smoothstep(GRAVEYARD.r, GRAVEYARD.r + 10, Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z)),
  );
  height *= flatness;
  // rolling heath to the east, raised moor around the old watch
  height +=
    smoothstep(150, 230, x) *
    fbm(x * 0.02 - 4, z * 0.02 + 2) *
    6 *
    smoothstep(STONES.r, STONES.r + 30, Math.hypot(x - STONES.x, z - STONES.z));
  // Gloamfen: low, waterlogged ground broken into shallow black pools (the graveyard stays dry)
  const marshDistance = Math.hypot(x - MARSH.x, z - MARSH.z);
  const fenAmount =
    (1 - smoothstep(MARSH.r * 0.55, MARSH.r * 1.15, marshDistance)) *
    smoothstep(GRAVEYARD.r, GRAVEYARD.r + 8, Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z));
  if (fenAmount > 0) {
    const pools = fbm(x * 0.045 + 21, z * 0.045 - 8, 3);
    const chapelClearance = smoothstep(CHAPEL.r, CHAPEL.r + 8, Math.hypot(x - CHAPEL.x, z - CHAPEL.z));
    height =
      height * (1 - fenAmount) +
      fenAmount * (MARSH_WATER + 0.25 - smoothstep(-0.1, 0.35, pools) * 0.75 * chapelClearance);
  }
  const distanceFromCentre = Math.hypot(x, z);
  const edge = edgeRadius(x, z);
  // mountains ring the map, but open into a valley around the castle
  height +=
    smoothstep(edge - 62, edge, distanceFromCentre) *
    (30 + fbm(x * 0.03, z * 0.03) * 22) *
    smoothstep(CASTLE.half + 6, CASTLE.half + 34, distanceToCastle(x, z));
  // behind the keep the cliffs rise straight up, so its back wall stands against rock, not in it
  height +=
    smoothstep(CASTLE.z - CASTLE.half - 8, CASTLE.z - CASTLE.half - 40, z) * smoothstep(60, 20, Math.abs(x)) * 20;
  return lakeShore(x, z, height);
}

/**
 * Mirrormere's basin. Inside a slightly wavy shoreline the ground follows a designed profile: a sandy beach,
 * a wide wadeable shelf (1.1-1.5 m deep) and a deep bowl in the middle. Around it the land is lifted to sit
 * just above the waterline, so the low ground south and west of the lake no longer drops below the water,
 * then eases back into the natural terrain over a few dozen metres.
 */
function lakeShore(x: number, z: number, naturalHeight: number) {
  const lakeDistance = distanceToLake(x, z);
  if (lakeDistance > LAKE.r + 58) return naturalHeight;
  const waterLevel = MARSH_WATER;
  const shoreDistance = lakeDistance - (LAKE.r + fbm(x * 0.06 + 40, z * 0.06 - 12, 2) * 3); // signed distance to the shoreline
  // the lake bed, relative to the water
  let bedHeight = -1.45 + 0.35 * smoothstep(-10, -3, shoreDistance); // the shelf: deeper towards the middle
  bedHeight += smoothstep(-3, 1, shoreDistance) * 1.35; // the beach rising out of the water
  bedHeight -= 3.2 * (1 - smoothstep(-17, -9, shoreDistance)); // the deep bowl
  bedHeight += fbm(x * 0.15 + 7, z * 0.15, 2) * 0.3 * (1 - smoothstep(-2, 0, shoreDistance)); // ripples and sandbars
  // the land around it: never below a gentle bank just above the water, fading back to the natural ground
  const bankHeight = waterLevel + 0.3 + 0.05 * Math.max(0, shoreDistance);
  const SOFTNESS = 1.2; // soft max, so the bank meets higher ground without a crease
  const softBank =
    Math.max(naturalHeight, bankHeight) +
    Math.max(0, SOFTNESS - Math.abs(naturalHeight - bankHeight)) ** 2 / (4 * SOFTNESS);
  const landHeight = softBank + (naturalHeight - softBank) * smoothstep(LAKE.r + 12, LAKE.r + 55, lakeDistance);
  return waterLevel + bedHeight + (landHeight - (waterLevel + bedHeight)) * smoothstep(-1, 2.5, shoreDistance);
}

export type Zone =
  | 'city'
  | 'castle'
  | 'forestW'
  | 'forestE'
  | 'lake'
  | 'fields'
  | 'hamlet'
  | 'bandits'
  | 'marsh'
  | 'graveyard'
  | 'ruins'
  | 'stones';
export const ZONE_NAMES: Record<Zone, [string, string]> = {
  city: ['Emberfall', 'A town at the edge of the wilds'],
  castle: ['Ravenhold Keep', 'Its stones remember the war'],
  forestW: ['The Whispering Woods', 'Something glows between the trees'],
  forestE: ['Thornwood', 'Few travelers return the same'],
  lake: ['Mirrormere', 'Still water, still as glass'],
  fields: ['The Amber Fields', ''],
  hamlet: ['Millbrook', 'Bread, beer and a creaking windmill'],
  bandits: ['Redcap Hollow', 'Mind your purse'],
  marsh: ['Gloamfen', 'The water whispers your name'],
  graveyard: ['Hollow Rest', 'Here the dead do not stay buried'],
  ruins: ['The Old Watch', 'A tower that fell, a garrison that did not'],
  stones: ['The Ninefold Stones', 'Older than the kingdom'],
};

export function zoneAt(x: number, z: number): Zone {
  if (inCrypt(x, z)) return 'graveyard'; // the barrow lies under Hollow Rest
  if (distanceToCity(x, z) < CITY.r + 6) return 'city';
  if (distanceToCastle(x, z) < CASTLE.half + 8) return 'castle';
  if (Math.hypot(x - FOREST_W.x, z - FOREST_W.z) < FOREST_W.r) return 'forestW';
  if (Math.hypot(x - FOREST_E.x, z - FOREST_E.z) < FOREST_E.r) return 'forestE';
  if (distanceToLake(x, z) < LAKE.r + 6) return 'lake';
  const isNear = (place: { x: number; z: number; r: number }, padding = 6) =>
    Math.hypot(x - place.x, z - place.z) < place.r + padding;
  if (isNear(HAMLET, 10)) return 'hamlet';
  if (isNear(BANDITS, 8)) return 'bandits';
  if (isNear(GRAVEYARD, 4)) return 'graveyard';
  if (isNear(MARSH, 0)) return 'marsh';
  if (isNear(RUINS, 10)) return 'ruins';
  if (isNear(STONES, 10)) return 'stones';
  return 'fields';
}
