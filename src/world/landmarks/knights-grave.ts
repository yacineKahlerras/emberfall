/** Wayside vignette: a knight's cairn on the moor hill. */
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { staticBall } from '../../core/physics';
import { lowestGroundUnder, WOOD_DARK } from '../frontier/props';
import { placeCache, giveCoins } from './caches';
import { claimSpot, pickRandom, randomRange, addRock, addTaperedCylinder, vec3 } from './kit';
import { scatterFlowers, addHelmet, addRoundShield, addSmallSword } from './props';

/** On the moor hill: a knight's cairn, a sword for a headstone, the helm left on the pommel. */
export function buildKnightsGrave() {
  const x = -142,
    z = -42;
  claimSpot(x, z, 4, "knight's grave");
  const y = lowestGroundUnder(x, z, 1.4);
  for (let k = 0; k < 14; k++) {
    const layer = k < 8 ? 0 : k < 12 ? 1 : 2;
    const a = (k / (layer === 0 ? 8 : 4)) * Math.PI * 2 + layer;
    const r = [1.05, 0.6, 0.15][layer];
    addRock(
      batch,
      x + Math.cos(a) * r,
      y + 0.2 + layer * 0.35,
      z + Math.sin(a) * r * 1.4,
      randomRange(0.32, 0.45),
      pickRandom([0x8b877c, 0x7d786e, 0x938d82]),
    );
  }
  staticBall(x, y - 0.6, z, 1.6);
  // the sword planted at the head, the helm hung on it
  addSmallSword(vec3(x, y + 0.6, z - 1.2), 0, 0.04, 1.15);
  addHelmet(x, y + 2.0, z - 1.16, 0.3, 0.12, 0);
  addRoundShield(x + 1.1, z - 0.9, y + 0.5, -0.8, 0.35, 0x3a4a6a, 0.45);
  // a pennant on a spear beside it, tattered
  addTaperedCylinder(
    batch,
    vec3(x - 1.3, y - 0.2, z - 1.0),
    vec3(x - 1.35, y + 2.8, z - 1.0),
    0.03,
    0.025,
    WOOD_DARK,
    5,
  );
  batch.add(new THREE.ConeGeometry(0.05, 0.22, 4), 0x8a9094, { x: x - 1.35, y: y + 2.9, z: z - 1.0 });
  for (let i = 0; i < 3; i++)
    batch.add(
      new THREE.BoxGeometry(0.22, randomRange(0.5, 0.75), 0.02),
      pickRandom([0x3a4a6a, 0x445272]),
      { x: x - 1.22 + i * 0.2, y: y + 2.35 - i * 0.04, z: z - 1.0 },
      [0, 0, randomRange(-0.1, 0.1)],
    );
  scatterFlowers(x, z + 0.5, 16, 1.8, [0xffffff, 0xf2e7a0, 0xb48ad8]);
  placeCache(x + 0.2, y + 0.6, z + 1.4, 'Pay your respects', giveCoins(15, 0, 2));
}
