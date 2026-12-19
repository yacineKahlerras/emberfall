// A chicken coop on legs with a ramp, and a few chickens pecking in front of it.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { WOOD_D, WOOD_L, local, groundHeight, propBox } from '../props';
import { at, yard } from './frame';

function chickenCoop(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  const P = local(x, z, rot);
  for (const [lx, lz] of [
    [-0.8, -0.6],
    [0.8, -0.6],
    [-0.8, 0.6],
    [0.8, 0.6],
  ]) {
    const [px, pz] = P(lx, lz);
    batch.box(0.1, 0.7, 0.1, WOOD_D, px, y + 0.35, pz, rot);
  }
  batch.box(1.8, 0.9, 1.4, 0x9a7048, x, y + 1.1, z, rot);
  batch.roof(2.1, 1.7, 0.6, 0x6e4a3a, x, y + 1.55, z, rot + Math.PI / 2);
  const [dx, dz] = P(0, 0.71);
  batch.box(0.35, 0.4, 0.04, 0x2a1e16, dx, y + 1.0, dz, rot);
  // ramp
  const [rx, rz] = P(0, 1.15);
  batch.add(new THREE.BoxGeometry(0.35, 0.05, 1.1), WOOD_L, { x: rx, y: y + 0.4, z: rz }, [0.75, rot, 0]);
  // a few chickens pecking about
  for (let i = 0; i < 4; i++) {
    const [cx, cz] = P(range(-2, 2), range(1.6, 3.2));
    const cy = groundHeight(cx, cz);
    const ry = rng() * 6;
    const col = pick([0xf4efe6, 0xc8783a, 0xf4efe6]);
    batch.add(new THREE.IcosahedronGeometry(0.16, 0), col, { x: cx, y: cy + 0.22, z: cz }, [0, ry, 0], {
      x: 0.8,
      y: 0.85,
      z: 1.2,
    });
    const Q = local(cx, cz, ry);
    const [hx, hz] = Q(0, 0.16);
    batch.add(new THREE.IcosahedronGeometry(0.08, 0), col, { x: hx, y: cy + 0.38, z: hz });
    const [kx, kz] = Q(0, 0.24);
    batch.cone(0.03, 0.07, 4, 0xe0a030, kx, cy + 0.37, kz);
    batch.box(0.04, 0.06, 0.05, 0xd03a2a, hx, cy + 0.47, hz, ry);
    for (const s of [-0.05, 0.05]) {
      const [lx, lz] = Q(s, 0);
      batch.box(0.02, 0.12, 0.02, 0xe0a030, lx, cy + 0.06, lz);
    }
  }
  propBox(x, y + 0.8, z, 0.95, 0.8, 0.75, rot);
  reserve(x, z, 2);
}

export function placeChickenCoop() {
  const [cpx, cpz] = at(-172, 21.5);
  chickenCoop(cpx, cpz, yard(cpx, cpz));
}
