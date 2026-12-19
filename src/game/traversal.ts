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
  h: number; // ledge height above the feet when it started
  dur: number; // seconds
  fromWater: boolean;
}

export type MantleMode = 'ground' | 'air' | 'swim';
/** Why the last probe found no ledge (debugging from the console). */
export const mantleDebug = { why: '' };
const no = (why: string) => {
  mantleDebug.why = why;
  return null;
};

/** Ledge heights (top above the ground you stand on, metres). Lower than MIN is a step or a jump. */
export const MANTLE_MIN = 0.5,
  MANTLE_MAX = 1.7;
/** Out of the water: the top may stand at most this far above the surface. */
const WATER_MAX = 1.05;
const HALF_H = 0.5,
  RADIUS = 0.35;

const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
const room = new RAPIER.Capsule(HALF_H - 0.04, RADIUS - 0.03);
const IDENT = { x: 0, y: 0, z: 0, w: 1 };

function cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number) {
  ray.origin = { x: ox, y: oy, z: oz };
  ray.dir = { x: dx, y: dy, z: dz };
  return world.castRayAndGetNormal(
    ray,
    len,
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
  const hit = cast(x, y + 0.1, z, 0, -1, 0, 6);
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
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) return no('no direction');
  const fx = dx / len,
    fz = dz / len;
  // 1. the face
  const heights = mode === 'swim' ? [MARSH_WATER - feet.y - 0.15, MARSH_WATER - feet.y + 0.35] : [0.4, 0.85, 1.3];
  let face: { d: number; nx: number; nz: number } | null = null;
  for (const hy of heights) {
    const hit = cast(feet.x, feet.y + hy, feet.z, fx, 0, fz, RADIUS + 0.45);
    if (!hit) continue;
    const n = hit.normal;
    if (n.y > 0.5) continue; // a slope you could just walk up
    const nl = Math.hypot(n.x, n.z) || 1;
    if (-(n.x * fx + n.z * fz) / nl < 0.55) continue; // glancing along a wall, not into it
    if (!face || hit.timeOfImpact < face.d) face = { d: hit.timeOfImpact, nx: n.x / nl, nz: n.z / nl };
  }
  if (!face) return no('no face');
  // climb square to the face rather than along the stick
  const ix = -face.nx,
    iz = -face.nz;
  // 2. the top, a little way in from the edge
  const reach = mode === 'swim' ? MARSH_WATER + WATER_MAX - feet.y : MANTLE_MAX;
  const tx = feet.x + ix * (face.d + 0.42),
    tz = feet.z + iz * (face.d + 0.42);
  const startY = feet.y + reach + 0.35;
  const top = cast(tx, startY, tz, 0, -1, 0, reach + 0.35 - 0.1);
  if (!top || top.timeOfImpact < 0.02) return no(top ? 'too tall' : 'no top'); // inside something: a wall too tall to see over
  if (top.normal.y < 0.75) return no('top not flat'); // the top must be flat enough to stand on
  const ty = startY - top.timeOfImpact;
  const h = ty - feet.y;
  if (mode === 'swim') {
    if (ty - MARSH_WATER < -0.05 || ty - MARSH_WATER > WATER_MAX) return no('out of water reach');
  } else {
    // measured from the ground under you, so a jump doesn't let you reach a roof
    const base = mode === 'air' ? groundBelow(feet.x, feet.y, feet.z) : feet.y;
    if (ty - base < MANTLE_MIN || ty - base > MANTLE_MAX) return no(`height ${(ty - base).toFixed(2)}`);
    if (mode === 'air' && h < 0.2) return no('already above'); // already above it: just land
  }
  // nothing standing on the top, and room for the body there
  if (
    world.intersectionWithShape(
      { x: tx, y: ty + HALF_H + RADIUS + 0.06, z: tz },
      IDENT,
      room,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      self,
    )
  )
    return no('no room on top');
  // 3. head room on the way up
  const headTop = feet.y + HALF_H * 2 + RADIUS * 2;
  const need = ty + 1.8 - headTop;
  if (need > 0 && cast(feet.x, headTop - 0.05, feet.z, 0, 1, 0, need + 0.05)) return no('no head room');
  mantleDebug.why = 'ok';
  return {
    to: new THREE.Vector3(tx, ty, tz),
    dir: new THREE.Vector3(ix, 0, iz),
    h,
    dur: clamp(0.27 + 0.065 * Math.max(0, h), 0.3, 0.42),
    fromWater: mode === 'swim',
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);
/** Feet position at progress u of a mantle: up first (hands planted, body hauled), then over the edge. */
export function mantlePath(from: THREE.Vector3, to: THREE.Vector3, u: number, out: THREE.Vector3) {
  const up = 1 - (1 - Math.min(1, u / 0.62)) ** 2.2;
  const over = ease(clamp((u - 0.3) / 0.7, 0, 1));
  out.set(
    lerp(from.x, to.x, over),
    lerp(from.y, to.y + 0.04, up) + Math.sin(Math.PI * clamp((u - 0.45) / 0.55, 0, 1)) * 0.06,
    lerp(from.z, to.z, over),
  );
  if (u >= 1) out.copy(to);
  return out;
}

/** Breaststroke speed through the cycle (mean ~1): a surge off the pull, a bigger one off the kick, a glide. */
export function swimSurge(u: number) {
  const bump = (c: number, w: number) => {
    const d = ((u - c + 1.5) % 1) - 0.5;
    return Math.exp(-(d * d) / (2 * w * w));
  };
  return 0.62 + 0.45 * bump(0.25, 0.09) + 0.75 * bump(0.76, 0.1);
}
