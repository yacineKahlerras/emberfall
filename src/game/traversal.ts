import * as THREE from 'three';
import { RAPIER, world, isScenery } from '../core/physics';
import { clamp, lerp } from '../core/math';
import { heightAt, MARSH_WATER } from '../world/layout';

/**
 * Traversal helpers for the player: finding a ledge to mantle onto, the path of the haul up, and the
 * breaststroke's speed surge. Only world geometry counts as a ledge (isScenery: the static body that holds
 * terrain, walls, rocks and props), never people, monsters or the horse.
 */

export interface MantlePlan {
  to: THREE.Vector3; // where the feet end up, on top
  dir: THREE.Vector3; // flat unit direction into the ledge
  ledgeHeight: number; // ledge height above the feet when it started
  duration: number; // seconds
  fromWater: boolean;
}

export type MantleMode = 'ground' | 'air' | 'swim';
/** Why the last probe found no ledge (debugging from the console). */
export const mantleDebug = { why: '' };
const rejectMantle = (why: string) => {
  mantleDebug.why = why;
  return null;
};

/** Ledge heights (top above the ground you stand on, metres). Lower than MIN is a step or a jump. */
export const MANTLE_MIN = 0.5,
  MANTLE_MAX = 1.7;
/** Out of the water: the top may stand at most this far above the surface. */
const MAX_TOP_ABOVE_WATER = 1.05;
const CAPSULE_HALF_HEIGHT = 0.5,
  CAPSULE_RADIUS = 0.35;

const probeRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
const roomShape = new RAPIER.Capsule(CAPSULE_HALF_HEIGHT - 0.04, CAPSULE_RADIUS - 0.03);
const IDENTITY_ROTATION = { x: 0, y: 0, z: 0, w: 1 };

function castProbe(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number) {
  probeRay.origin = { x: ox, y: oy, z: oz };
  probeRay.dir = { x: dx, y: dy, z: dz };
  return world.castRayAndGetNormal(
    probeRay,
    maxDist,
    true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    undefined,
    undefined,
    isScenery,
  );
}

/** Ground straight below (feet at y), from the physics world, or the terrain if nothing is hit. */
function groundBelow(x: number, y: number, z: number) {
  const hit = castProbe(x, y + 0.1, z, 0, -1, 0, 6);
  return hit ? y + 0.1 - hit.timeOfImpact : heightAt(x, z);
}

/**
 * Is there a ledge to haul up onto straight ahead? feet: the player's feet; wish: the flat direction of travel.
 * 1. A steep face (not a walkable slope) right in front, at knee or chest height.
 * 2. A flat, standable top just behind that face, between MANTLE_MIN and MANTLE_MAX above the ground
 *    (from the water: no more than ~1 m out of it), and nothing solid on it already.
 * 3. Head room above you for the climb.
 */
export function findMantle(
  feet: THREE.Vector3,
  wish: THREE.Vector3,
  mode: MantleMode,
  self: RAPIER.Collider,
): MantlePlan | null {
  const dx = wish.x,
    dz = wish.z;
  const wishLen = Math.hypot(dx, dz);
  if (wishLen < 1e-3) return rejectMantle('no direction');
  const forwardX = dx / wishLen,
    forwardZ = dz / wishLen;
  // 1. the face
  const heights = mode === 'swim' ? [MARSH_WATER - feet.y - 0.15, MARSH_WATER - feet.y + 0.35] : [0.4, 0.85, 1.3];
  let face: { dist: number; nx: number; nz: number } | null = null;
  for (const probeHeight of heights) {
    const hit = castProbe(feet.x, feet.y + probeHeight, feet.z, forwardX, 0, forwardZ, CAPSULE_RADIUS + 0.45);
    if (!hit) continue;
    const normal = hit.normal;
    if (normal.y > 0.5) continue; // a slope you could just walk up
    const flatNormalLen = Math.hypot(normal.x, normal.z) || 1;
    if (-(normal.x * forwardX + normal.z * forwardZ) / flatNormalLen < 0.55) continue; // glancing along a wall, not into it
    if (!face || hit.timeOfImpact < face.dist)
      face = { dist: hit.timeOfImpact, nx: normal.x / flatNormalLen, nz: normal.z / flatNormalLen };
  }
  if (!face) return rejectMantle('no face');
  // climb square to the face rather than along the stick
  const intoX = -face.nx,
    intoZ = -face.nz;
  // 2. the top, a little way in from the edge
  const reach = mode === 'swim' ? MARSH_WATER + MAX_TOP_ABOVE_WATER - feet.y : MANTLE_MAX;
  const topX = feet.x + intoX * (face.dist + 0.42),
    topZ = feet.z + intoZ * (face.dist + 0.42);
  const startY = feet.y + reach + 0.35;
  const topHit = castProbe(topX, startY, topZ, 0, -1, 0, reach + 0.35 - 0.1);
  if (!topHit || topHit.timeOfImpact < 0.02) return rejectMantle(topHit ? 'too tall' : 'no top'); // inside something: a wall too tall to see over
  if (topHit.normal.y < 0.75) return rejectMantle('top not flat'); // the top must be flat enough to stand on
  const topY = startY - topHit.timeOfImpact;
  const ledgeHeight = topY - feet.y;
  if (mode === 'swim') {
    if (topY - MARSH_WATER < -0.05 || topY - MARSH_WATER > MAX_TOP_ABOVE_WATER)
      return rejectMantle('out of water reach');
  } else {
    // measured from the ground under you, so a jump doesn't let you reach a roof
    const baseY = mode === 'air' ? groundBelow(feet.x, feet.y, feet.z) : feet.y;
    if (topY - baseY < MANTLE_MIN || topY - baseY > MANTLE_MAX)
      return rejectMantle(`height ${(topY - baseY).toFixed(2)}`);
    if (mode === 'air' && ledgeHeight < 0.2) return rejectMantle('already above'); // already above it: just land
  }
  // nothing standing on the top, and room for the body there
  if (
    world.intersectionWithShape(
      { x: topX, y: topY + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS + 0.06, z: topZ },
      IDENTITY_ROTATION,
      roomShape,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      self,
    )
  )
    return rejectMantle('no room on top');
  // 3. head room on the way up
  const headTopY = feet.y + CAPSULE_HALF_HEIGHT * 2 + CAPSULE_RADIUS * 2;
  const headroomNeeded = topY + 1.8 - headTopY;
  if (headroomNeeded > 0 && castProbe(feet.x, headTopY - 0.05, feet.z, 0, 1, 0, headroomNeeded + 0.05))
    return rejectMantle('no head room');
  mantleDebug.why = 'ok';
  return {
    to: new THREE.Vector3(topX, topY, topZ),
    dir: new THREE.Vector3(intoX, 0, intoZ),
    ledgeHeight: ledgeHeight,
    duration: clamp(0.27 + 0.065 * Math.max(0, ledgeHeight), 0.3, 0.42),
    fromWater: mode === 'swim',
  };
}

const easeInOut = (t: number) => t * t * (3 - 2 * t);
/** Feet position at progress u of a mantle: up first (hands planted, body hauled), then over the edge. */
export function mantlePath(from: THREE.Vector3, to: THREE.Vector3, u: number, out: THREE.Vector3) {
  const riseProgress = 1 - (1 - Math.min(1, u / 0.62)) ** 2.2;
  const overProgress = easeInOut(clamp((u - 0.3) / 0.7, 0, 1));
  out.set(
    lerp(from.x, to.x, overProgress),
    lerp(from.y, to.y + 0.04, riseProgress) + Math.sin(Math.PI * clamp((u - 0.45) / 0.55, 0, 1)) * 0.06,
    lerp(from.z, to.z, overProgress),
  );
  if (u >= 1) out.copy(to);
  return out;
}

/** Breaststroke speed through the cycle (mean ~1): a surge off the pull, a bigger one off the kick, a glide. */
export function swimSurge(u: number) {
  const pulse = (centre: number, width: number) => {
    const offset = ((u - centre + 1.5) % 1) - 0.5;
    return Math.exp(-(offset * offset) / (2 * width * width));
  };
  return 0.62 + 0.45 * pulse(0.25, 0.09) + 0.75 * pulse(0.76, 0.1);
}
