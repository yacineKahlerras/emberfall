/**
 * The landmarks' building toolkit: their own seeded random stream, small geometry helpers (tapered limbs,
 * lumpy rocks, leaf blobs), the shared stone batch, the per-frame animation list and spot reservation.
 */
import * as THREE from 'three';
import { Batcher, stoneMaterial } from '../../core/batch';
import { mulberry32 } from '../../core/math';
import { heightAt, ROADS } from '../layout';
import { isFree, reserve } from '../nature';

export const random = mulberry32(0xe4be2a1);
export const randomRange = (a: number, b: number) => a + random() * (b - a);
export const pickRandom = <T>(a: T[]) => a[Math.floor(random() * a.length)];
export const vec3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const UP = vec3(0, 1, 0);
const ZERO = vec3(0, 0, 0);
export const groundHeight = heightAt;

export let stoneBatch: Batcher;
export const landmarkAnimations: ((t: number) => void)[] = [];

/** Start the stone batch the big landmarks share (call before building them). */
export function beginStoneBatch() {
  stoneBatch = new Batcher(stoneMaterial);
}

// ---------------------------------------------------------------------------------------------
// Little geometry helpers
// ---------------------------------------------------------------------------------------------

/** A tapered cylinder from `from` to `to` (branch, pole, root). */
export function addTaperedCylinder(
  batcher: Batcher,
  from: THREE.Vector3,
  to: THREE.Vector3,
  radiusFrom: number,
  radiusTo: number,
  color: THREE.ColorRepresentation,
  sides = 6,
  glow = false,
) {
  const length = from.distanceTo(to);
  if (length < 1e-3) return;
  const geometry = new THREE.CylinderGeometry(radiusTo, radiusFrom, length, sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()));
  batcher.add(geometry, color, from.clone().add(to).multiplyScalar(0.5), undefined, undefined, glow);
}

/** Add a geometry already placed by a matrix. */
export function addTransformed(
  batcher: Batcher,
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  matrix: THREE.Matrix4,
  glow = false,
) {
  batcher.add(geometry.applyMatrix4(matrix), color, ZERO, undefined, undefined, glow);
}

/** Deterministic lumps keyed on vertex position, so shared corners move together. */
export function lump(geometry: THREE.BufferGeometry, amount: number, seed: number) {
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const noise = Math.sin(x * 4.1 + y * 7.3 + z * 5.7 + seed) * Math.cos(x * 2.3 - z * 3.1 + seed * 1.7);
    positions.setXYZ(i, x * (1 + noise * amount), y * (1 + noise * amount * 0.6), z * (1 + noise * amount));
  }
  return geometry;
}

export function addRock(
  batcher: Batcher,
  x: number,
  y: number,
  z: number,
  size: number,
  color: THREE.ColorRepresentation,
  squashY = 0.75,
) {
  const geometry = lump(new THREE.DodecahedronGeometry(size, 0), 0.16, random() * 50);
  batcher.add(geometry, color, { x, y, z }, [randomRange(-0.4, 0.4), random() * 6.28, randomRange(-0.4, 0.4)], {
    x: 1,
    y: squashY,
    z: randomRange(0.8, 1.1),
  });
}

/** A leafy lump for crowns and bushes. */
export function addLeafBlob(
  batcher: Batcher,
  x: number,
  y: number,
  z: number,
  radius: number,
  color: number,
  squashY = 0.7,
) {
  const geometry = lump(new THREE.IcosahedronGeometry(radius, 1), 0.12, random() * 50);
  batcher.add(geometry, color, { x, y, z }, [0, random() * 6.28, 0], { x: 1, y: squashY, z: 1 });
}

/** World point at road `roadIndex`, `fraction` along it, `sideOffset` metres off to its left (negative: right). */
export function pointOffRoad(roadIndex: number, fraction: number, sideOffset: number) {
  const [ax, az, bx, bz] = ROADS[roadIndex];
  const roadLength = Math.hypot(bx - ax, bz - az),
    dirX = (bx - ax) / roadLength,
    dirZ = (bz - az) / roadLength;
  return {
    x: ax + (bx - ax) * fraction - dirZ * sideOffset,
    z: az + (bz - az) * fraction + dirX * sideOffset,
    roadYaw: Math.atan2(dirX, dirZ),
  };
}

export function claimSpot(x: number, z: number, r: number, what: string) {
  if (import.meta.env.DEV && !isFree(x, z, r * 0.6))
    console.warn(`[landmarks] ${what} overlaps a reserved spot at`, x.toFixed(1), z.toFixed(1));
  reserve(x, z, r);
}
