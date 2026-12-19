// The blacksmith's forge on the east side of the plaza: stone forge with glowing coals, anvil, chimney.
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { addFlame } from '../structures';
import { CITY } from '../layout';
import { smokeSpots } from './markers';
import { TIMBER, STONE_DARK } from './palette';

// blacksmith forge (east): stone forge with glowing coals, anvil, chimney
export function buildForge() {
  const { x: cx, z: cz } = CITY;
  const fx = cx + 18,
    fz = cz - 4;
  batch.solidBox(3, 2.2, 2.4, 0x6e655c, fx + 1.5, 1.1, fz);
  batch.box(1.4, 0.9, 0.1, hdrColor(0xff6a1a, 3.2), fx + 1.5, 0.9, fz - 1.22, 0, true);
  batch.box(1.2, 3, 1.2, STONE_DARK, fx + 2.2, 3.4, fz + 0.4);
  smokeSpots.push(new THREE.Vector3(fx + 2.2, 5, fz + 0.4));
  batch.box(0.9, 0.35, 0.4, 0x3a3a3f, fx - 1.2, 0.85, fz + 1);
  batch.box(0.4, 0.7, 0.3, 0x4a3426, fx - 1.2, 0.35, fz + 1);
  batch.roof(5, 4, 1.4, 0x6e4a3a, fx + 0.4, 3.0, fz, Math.PI / 2);
  for (const [px, pz] of [
    [-1.6, -1.8],
    [-1.6, 1.8],
  ])
    batch.box(0.2, 3, 0.2, TIMBER, fx + px, 1.5, fz + pz);
  addFlame(fx + 1.5, 2.2, fz, true, 1.4);
}
