// Captain Brann's camp on the north road: tent, campfire, log bench, weapon rack and banner.
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { staticCylinder } from '../../core/physics';
import { reserve } from '../nature';
import { CAMP } from '../layout';
import { addFlame } from './flames';

// ---------- Captain's camp on the north road ----------
export function buildCamp() {
  const { x, z } = CAMP;
  // tent
  batch.roof(4, 3.6, 2.4, 0x7a6a4f, x + 3, 0, z - 1, 0.3);
  staticCylinder(x + 3, 1, z - 1, 1, 1.7);
  // campfire ring
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    batch.add(new THREE.DodecahedronGeometry(0.25, 0), 0x77736c, {
      x: x + Math.cos(angle) * 0.8,
      y: 0.1,
      z: z + 3 + Math.sin(angle) * 0.8,
    });
  }
  batch.box(1.2, 0.15, 0.15, 0x4a3426, x, 0.12, z + 3, 0.6);
  batch.box(1.2, 0.15, 0.15, 0x4a3426, x, 0.15, z + 3, -0.6);
  addFlame(x, 0.15, z + 3, true, 1.8);
  // log benches
  batch.box(2, 0.35, 0.45, 0x6b4a32, x - 2.2, 0.2, z + 3, Math.PI / 2);
  // weapon rack and banner
  batch.box(0.1, 2.8, 0.1, 0x5a3d2b, x - 2, 1.4, z - 2);
  batch.box(0.9, 1.4, 0.05, 0x8e1f2b, x - 1.5, 2.0, z - 2);
  reserve(x, z, 6);
}
