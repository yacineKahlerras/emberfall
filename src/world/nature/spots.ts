import * as THREE from 'three';

/** Where things stand in the world: reserved footprints (so nothing overlaps), leafy crowns and tree trunks. */

/** Spots taken by trees/rocks/buildings so things don't overlap. */
const occupied: { x: number; z: number; r: number }[] = [];
export function reserve(x: number, z: number, r: number) {
  occupied.push({ x, z, r });
}
export function isFree(x: number, z: number, r: number) {
  for (const spot of occupied) if (Math.hypot(spot.x - x, spot.z - z) < spot.r + r) return false;
  return true;
}

/** Leafy crowns (broadleaf trees): where leaves fall from. */
export const canopySpots: { x: number; z: number; r: number }[] = [];

/** Tree trunk positions (for critters that scurry up to them). */
export const treeSpots: THREE.Vector3[] = [];
