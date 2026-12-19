// Fixed places in town the routines walk between: house doors, the tavern, indoor floors, the fountain
// detour and the night watch's route.
import * as THREE from 'three';
import { CITY, heightAt } from '../../world/layout';
import { interiors } from '../../world/interiors';

// ---------- town anchors ----------
/** A point on the ground at (x, z). */
export const groundPoint = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);
/** A point on the ground at `angle` and `radius` from the town's centre (the fountain). */
export const plazaPoint = (angle: number, radius: number) =>
  groundPoint(CITY.x + Math.cos(angle) * radius, CITY.z + Math.sin(angle) * radius);
export interface Door {
  a: number;
  /** in the street before the house */ street: THREE.Vector3;
  front: THREE.Vector3;
  /** behind the door, inside the walls */ inside: THREE.Vector3;
}
let doors: Door[] | null = null;
/**
 * The inner ring of plaza houses (same angles as town.ts buildTown): their doors face the fountain.
 * The radius varies a little per house, so "inside" is deep enough to be behind every wall.
 */
export function townDoors() {
  if (doors) return doors;
  const gaps = [-Math.PI / 2, Math.PI / 2, Math.PI - 0.5, -0.3];
  const planters = [0.55, 2.6, 3.7, 5.3];
  const isNear = (a: number, b: number, width: number) =>
    Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < width;
  doors = [];
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * Math.PI * 2 + 0.1;
    if (
      gaps.some((gap) => isNear(angle, gap, 0.3)) ||
      i === 5 ||
      i === 2 ||
      planters.some((planter) => isNear(angle, planter, 0.12))
    )
      continue;
    doors.push({
      a: angle,
      street: plazaPoint(angle, 17.2),
      front: plazaPoint(angle, 21.0),
      inside: plazaPoint(angle, 24.4),
    });
  }
  return doors;
}
/** The door nearest a point (for picking a villager's home). */
export function nearestDoor(x: number, z: number, skip = -1) {
  const allDoors = townDoors();
  let bestIndex = 0,
    bestDistSq = Infinity;
  allDoors.forEach((door, i) => {
    if (i === skip) return;
    const distSq = (door.front.x - x) ** 2 + (door.front.z - z) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestIndex = i;
    }
  });
  return bestIndex;
}

/** Ember & Anvil: the path in, and standing spots round the rug for an evening crowd. */
export function tavernAnchors() {
  const tavern = interiors.find((i) => i.name === 'The Ember & Anvil');
  if (!tavern) return null;
  const cosRot = Math.cos(tavern.rot),
    sinRot = Math.sin(tavern.rot);
  /** Tavern-local (lx, lz) to a world point just above its floor. */
  const toWorld = (lx: number, lz: number) => {
    const x = tavern.x + lx * cosRot + lz * sinRot,
      z = tavern.z - lx * sinRot + lz * cosRot;
    return new THREE.Vector3(x, heightAt(x, z) + 0.12, z);
  };
  const out = toWorld(0, tavern.hd + 1.7);
  out.y -= 0.12;
  const center = toWorld(-0.15, 0.45);
  const spots = [
    [-0.95, 0.75],
    [0.6, 1.05],
    [0.45, -0.25],
    [-0.85, -0.2],
  ].map(([x, z]) => toWorld(x, z));
  return {
    street: plazaPoint(Math.atan2(tavern.z - CITY.z, tavern.x - CITY.x), 17.2),
    out,
    door: toWorld(0, tavern.hd - 0.7),
    mid: toWorld(0.1, 2.4),
    center,
    spots,
    hw: tavern.hw,
    hd: tavern.hd,
    it: tavern,
  };
}

/** Indoor floors sit a little above the terrain. */
export function floorAt(x: number, z: number) {
  let y = heightAt(x, z);
  for (const interior of interiors) {
    const dx = x - interior.x,
      dz = z - interior.z,
      cosRot = Math.cos(interior.rot),
      sinRot = Math.sin(interior.rot);
    const localX = dx * cosRot - dz * sinRot,
      localZ = dx * sinRot + dz * cosRot;
    if (Math.abs(localX) < interior.hw - 0.1 && Math.abs(localZ) < interior.hd - 0.1) {
      y += 0.12;
      break;
    }
  }
  return y;
}

/** Route around the fountain basin when a straight walk would cross it. */
export function detour(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3[]) {
  const ax = a.x - CITY.x,
    az = a.z - CITY.z,
    bx = b.x - CITY.x,
    bz = b.z - CITY.z;
  const dx = bx - ax,
    dz = bz - az,
    lengthSq = dx * dx + dz * dz;
  // the point of the walk closest to the fountain
  const closestT = lengthSq > 1e-6 ? Math.max(0, Math.min(1, -(ax * dx + az * dz) / lengthSq)) : 0;
  const closestX = ax + dx * closestT,
    closestZ = az + dz * closestT,
    closestDist = Math.hypot(closestX, closestZ);
  if (closestDist > 6) return;
  let normalX = closestX,
    normalZ = closestZ;
  if (closestDist < 0.3) {
    normalX = -dz;
    normalZ = dx;
  }
  const normalLength = Math.hypot(normalX, normalZ) || 1;
  // two points round the rim, so the walk curves rather than kinks
  const rimAngle = Math.atan2(normalZ / normalLength, normalX / normalLength);
  const angleA = Math.atan2(az, ax),
    angleB = Math.atan2(bz, bx);
  const mid1 = rimAngle + Math.atan2(Math.sin(angleA - rimAngle), Math.cos(angleA - rimAngle)) * 0.45;
  const mid2 = rimAngle + Math.atan2(Math.sin(angleB - rimAngle), Math.cos(angleB - rimAngle)) * 0.45;
  out.push(plazaPoint(mid1, 7.2), plazaPoint(mid2, 7.2));
}

/** The night watch: round the plaza ring and up the north street. */
export function watchRoute() {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) points.push(plazaPoint(-Math.PI / 2 + 0.35 + (i / 10) * Math.PI * 2, 17));
  points.push(plazaPoint(-Math.PI / 2, 18), plazaPoint(-Math.PI / 2, 31), plazaPoint(-Math.PI / 2 + 0.06, 19));
  return points;
}
