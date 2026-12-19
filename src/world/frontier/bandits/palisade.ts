// The stockade of sharpened logs around the camp, with binding beams and colliders.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng, pick } from '../../../core/math';
import { WOOD_D, LOGS, yawAlong, groundHeight, yawQuaternion } from '../props';
import { pos, G, RP, gapHalf } from './camp-frame';

export function buildPalisade() {
  const start = G + gapHalf,
    end = G + Math.PI * 2 - gapHalf;
  const step = 0.5 / RP;
  for (let a = start; a <= end + 1e-6; a += step) {
    const [x, z] = pos(a + range(-0.003, 0.003), RP + range(-0.08, 0.08));
    const r = range(0.22, 0.28),
      h = range(4.4, 5.3);
    const base = groundHeight(x, z) - 0.6;
    const col = pick(LOGS);
    batch.add(new THREE.CylinderGeometry(r, r * 1.06, h, 6), col, { x, y: base + h / 2, z }, [
      range(-0.025, 0.025),
      rng() * 6,
      range(-0.025, 0.025),
    ]);
    batch.add(new THREE.ConeGeometry(r, 0.75, 6), 0x8a6a48, { x, y: base + h + 0.37, z }, [0, rng() * 6, 0]);
  }
  // binding beams inside and colliders, chord by chord
  const chords = Math.ceil(((end - start) * RP) / 3);
  for (let i = 0; i < chords; i++) {
    const a0 = start + ((end - start) * i) / chords,
      a1 = start + ((end - start) * (i + 1)) / chords;
    const [x0, z0] = pos(a0, RP),
      [x1, z1] = pos(a1, RP);
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2,
      len = Math.hypot(x1 - x0, z1 - z0);
    const r2 = yawAlong(x0, z0, x1, z1);
    const yb = groundHeight(mx, mz);
    const [ix, iz] = pos((a0 + a1) / 2, RP - 0.36);
    for (const hy of [1.2, 3.3]) batch.box(len + 0.1, 0.16, 0.14, WOOD_D, ix, yb + hy, iz, r2);
    staticBox(mx, yb + 2.2, mz, len / 2 + 0.05, 2.8, 0.38, yawQuaternion(r2));
  }
}
