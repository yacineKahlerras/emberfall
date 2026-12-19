// A chicken coop on legs with a ramp, and a few chickens pecking in front of it.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick, localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_DARK, WOOD_LIGHT, groundHeight, propBox } from '../props';
import { yardPoint, yawToYard } from './frame';

function chickenCoop(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  const toWorld = localToWorld(x, z, rot);
  for (const [lx, lz] of [
    [-0.8, -0.6],
    [0.8, -0.6],
    [-0.8, 0.6],
    [0.8, 0.6],
  ]) {
    const [px, pz] = toWorld(lx, lz);
    batch.box(0.1, 0.7, 0.1, WOOD_DARK, px, y + 0.35, pz, rot);
  }
  batch.box(1.8, 0.9, 1.4, 0x9a7048, x, y + 1.1, z, rot);
  batch.roof(2.1, 1.7, 0.6, 0x6e4a3a, x, y + 1.55, z, rot + Math.PI / 2);
  const [doorX, doorZ] = toWorld(0, 0.71);
  batch.box(0.35, 0.4, 0.04, 0x2a1e16, doorX, y + 1.0, doorZ, rot);
  // ramp
  const [rampX, rampZ] = toWorld(0, 1.15);
  batch.add(new THREE.BoxGeometry(0.35, 0.05, 1.1), WOOD_LIGHT, { x: rampX, y: y + 0.4, z: rampZ }, [0.75, rot, 0]);
  // a few chickens pecking about
  for (let i = 0; i < 4; i++) {
    const [chickenX, chickenZ] = toWorld(range(-2, 2), range(1.6, 3.2));
    const chickenY = groundHeight(chickenX, chickenZ);
    const chickenYaw = rng() * 6;
    const color = pick([0xf4efe6, 0xc8783a, 0xf4efe6]);
    batch.add(
      new THREE.IcosahedronGeometry(0.16, 0),
      color,
      { x: chickenX, y: chickenY + 0.22, z: chickenZ },
      [0, chickenYaw, 0],
      {
        x: 0.8,
        y: 0.85,
        z: 1.2,
      },
    );
    const chickenToWorld = localToWorld(chickenX, chickenZ, chickenYaw);
    const [headX, headZ] = chickenToWorld(0, 0.16);
    batch.add(new THREE.IcosahedronGeometry(0.08, 0), color, { x: headX, y: chickenY + 0.38, z: headZ });
    const [beakX, beakZ] = chickenToWorld(0, 0.24);
    batch.cone(0.03, 0.07, 4, 0xe0a030, beakX, chickenY + 0.37, beakZ);
    batch.box(0.04, 0.06, 0.05, 0xd03a2a, headX, chickenY + 0.47, headZ, chickenYaw);
    for (const legOffset of [-0.05, 0.05]) {
      const [lx, lz] = chickenToWorld(legOffset, 0);
      batch.box(0.02, 0.12, 0.02, 0xe0a030, lx, chickenY + 0.06, lz);
    }
  }
  propBox(x, y + 0.8, z, 0.95, 0.8, 0.75, rot);
  reserve(x, z, 2);
}

export function placeChickenCoop() {
  const [coopX, coopZ] = yardPoint(-172, 21.5);
  chickenCoop(coopX, coopZ, yawToYard(coopX, coopZ));
}
