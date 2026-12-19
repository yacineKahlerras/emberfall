// Storage props: barrels, crates and sacks.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { IRON, ROPE } from './palette';
import { groundHeight, local } from './ground-frame';
import { propBox, propCyl } from './colliders';

// ---------- Small props ----------
const barrelGeo = new THREE.LatheGeometry(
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
export function barrel(x: number, z: number, s = 1, y0?: number, collide = true) {
  const y = (y0 ?? groundHeight(x, z) - 0.03) + 0.5 * s;
  const ry = rng() * 6;
  batch.add(barrelGeo, pick([0x7a5233, 0x6e4a2e, 0x84593a]), { x, y, z }, [0, ry, 0], { x: s, y: s, z: s });
  for (const hy of [-0.3, 0.3]) batch.cyl(0.405 * s, 0.405 * s, 0.07 * s, 10, IRON, x, y + hy * s, z);
  batch.cyl(0.33 * s, 0.33 * s, 0.03 * s, 10, 0x8a6442, x, y + 0.5 * s, z);
  if (collide) propCyl(x, y, z, 0.5 * s, 0.42 * s);
}

export function crate(
  x: number,
  z: number,
  rot: number,
  s = 0.8,
  y0?: number,
  collide = true,
  color = pick([0xa07a48, 0x9a7044, 0x8a6038, 0xb08450]),
) {
  const y = (y0 ?? groundHeight(x, z) - 0.02) + s / 2;
  batch.box(s, s, s, color, x, y, z, rot);
  const dark = new THREE.Color(color).multiplyScalar(0.62);
  for (const hy of [-0.42, 0.42]) batch.box(s + 0.03, s * 0.12, s + 0.03, dark, x, y + hy * s, z, rot);
  // diagonal brace on two faces
  const P = local(x, z, rot);
  for (const side of [1, -1]) {
    const [px, pz] = P(0, side * (s / 2 + 0.012));
    batch.add(new THREE.BoxGeometry(s * 1.2, s * 0.1, 0.02), dark, { x: px, y, z: pz }, [0, rot, side * 0.78]);
  }
  if (collide) propBox(x, y, z, s / 2, s / 2, s / 2, rot);
  return y + s / 2;
}

export function sack(x: number, z: number, rot: number, s = 1, y0?: number) {
  const y = (y0 ?? groundHeight(x, z)) + 0.3 * s;
  batch.add(
    new THREE.IcosahedronGeometry(0.34, 1),
    pick([0xc8b08a, 0xbca37c, 0xd2bc94]),
    { x, y, z },
    [range(-0.15, 0.15), rot, range(-0.15, 0.15)],
    { x: s, y: s * 0.95, z: s * 0.85 },
  );
  batch.cyl(0.08 * s, 0.12 * s, 0.14 * s, 6, 0xb09a74, x, y + 0.33 * s, z);
  batch.cyl(0.09 * s, 0.09 * s, 0.04 * s, 6, ROPE, x, y + 0.28 * s, z);
}
