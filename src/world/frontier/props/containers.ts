// Storage props: barrels, crates and sacks.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick, localToWorld } from '../../../core/math';
import { IRON_COLOR, ROPE } from './palette';
import { groundHeight } from './ground-frame';
import { propBox, propCylinder } from './colliders';

// ---------- Small props ----------
const barrelGeometry = new THREE.LatheGeometry(
  [
    new THREE.Vector2(0, -0.5),
    new THREE.Vector2(0.35, -0.5),
    new THREE.Vector2(0.41, -0.22),
    new THREE.Vector2(0.43, 0),
    new THREE.Vector2(0.41, 0.22),
    new THREE.Vector2(0.35, 0.5),
    new THREE.Vector2(0, 0.5),
  ],
  10,
);
export function barrel(x: number, z: number, scale = 1, baseY?: number, collide = true) {
  const y = (baseY ?? groundHeight(x, z) - 0.03) + 0.5 * scale;
  const yaw = rng() * 6;
  batch.add(barrelGeometry, pick([0x7a5233, 0x6e4a2e, 0x84593a]), { x, y, z }, [0, yaw, 0], {
    x: scale,
    y: scale,
    z: scale,
  });
  for (const hoopY of [-0.3, 0.3])
    batch.cyl(0.405 * scale, 0.405 * scale, 0.07 * scale, 10, IRON_COLOR, x, y + hoopY * scale, z);
  batch.cyl(0.33 * scale, 0.33 * scale, 0.03 * scale, 10, 0x8a6442, x, y + 0.5 * scale, z);
  if (collide) propCylinder(x, y, z, 0.5 * scale, 0.42 * scale);
}

export function crate(
  x: number,
  z: number,
  rot: number,
  size = 0.8,
  baseY?: number,
  collide = true,
  color = pick([0xa07a48, 0x9a7044, 0x8a6038, 0xb08450]),
) {
  const y = (baseY ?? groundHeight(x, z) - 0.02) + size / 2;
  batch.box(size, size, size, color, x, y, z, rot);
  const dark = new THREE.Color(color).multiplyScalar(0.62);
  for (const bandY of [-0.42, 0.42])
    batch.box(size + 0.03, size * 0.12, size + 0.03, dark, x, y + bandY * size, z, rot);
  // diagonal brace on two faces
  const toWorld = localToWorld(x, z, rot);
  for (const side of [1, -1]) {
    const [px, pz] = toWorld(0, side * (size / 2 + 0.012));
    batch.add(new THREE.BoxGeometry(size * 1.2, size * 0.1, 0.02), dark, { x: px, y, z: pz }, [0, rot, side * 0.78]);
  }
  if (collide) propBox(x, y, z, size / 2, size / 2, size / 2, rot);
  return y + size / 2;
}

export function sack(x: number, z: number, rot: number, scale = 1, baseY?: number) {
  const y = (baseY ?? groundHeight(x, z)) + 0.3 * scale;
  batch.add(
    new THREE.IcosahedronGeometry(0.34, 1),
    pick([0xc8b08a, 0xbca37c, 0xd2bc94]),
    { x, y, z },
    [range(-0.15, 0.15), rot, range(-0.15, 0.15)],
    { x: scale, y: scale * 0.95, z: scale * 0.85 },
  );
  batch.cyl(0.08 * scale, 0.12 * scale, 0.14 * scale, 6, 0xb09a74, x, y + 0.33 * scale, z);
  batch.cyl(0.09 * scale, 0.09 * scale, 0.04 * scale, 6, ROPE, x, y + 0.28 * scale, z);
}
