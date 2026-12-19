// Hay bales: square ones tied with rope, and round ones lying on their side.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { HAY_COLOR, HAY_DARK, ROPE } from './palette';
import { groundHeight, localToWorld } from './ground-frame';
import { propBox } from './colliders';

export function hayBale(x: number, z: number, rot: number, baseY?: number, collide = true) {
  const y = (baseY ?? groundHeight(x, z) - 0.03) + 0.38;
  batch.box(1.25, 0.76, 0.8, pick([HAY_COLOR, 0xd2b45a, 0xdcc26c]), x, y, z, rot);
  const toWorld = localToWorld(x, z, rot);
  for (const lx of [-0.32, 0.32]) {
    const [px, pz] = toWorld(lx, 0);
    batch.box(0.05, 0.78, 0.82, ROPE, px, y, pz, rot);
  }
  // loose straws on top
  for (let i = 0; i < 3; i++) {
    const [px, pz] = toWorld(range(-0.5, 0.5), range(-0.3, 0.3));
    batch.add(new THREE.BoxGeometry(0.4, 0.02, 0.03), HAY_DARK, { x: px, y: y + 0.39, z: pz }, [0, rng() * 6, 0]);
  }
  if (collide) propBox(x, y, z, 0.63, 0.38, 0.4, rot);
  return y + 0.38;
}

export function roundBale(x: number, z: number, rot: number) {
  const y = groundHeight(x, z) + 0.68;
  const geometry = new THREE.CylinderGeometry(0.72, 0.72, 1.2, 12).rotateZ(Math.PI / 2);
  batch.add(geometry, HAY_COLOR, { x, y, z }, [0, rot, 0]);
  const toWorld = localToWorld(x, z, rot);
  for (const lx of [-0.61, 0.61]) {
    const [px, pz] = toWorld(lx, 0);
    batch.add(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 12).rotateZ(Math.PI / 2), HAY_DARK, { x: px, y, z: pz }, [
      0,
      rot,
      0,
    ]);
  }
  propBox(x, y, z, 0.62, 0.68, 0.7, rot);
}
