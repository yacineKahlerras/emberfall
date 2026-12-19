// Smaller body gear: the Ember Charm, the Warden's fur mantle, Emberling lanterns, and the level crest and circlet.
import * as THREE from 'three';
import type { PartList } from '../forge';
import type { GearState, GearBoneName, GearMaterialKind } from './types';
import { GOLD_COLOR, LANTERN_GLOW, countTiersReached } from './constants';

/** The Ember Charm on the tabard and the Warden's fur mantle, when bought. */
export function addCharmAndMantle(state: GearState, torsoParts: PartList<GearMaterialKind>) {
  if (state.charm) {
    // the Ember Charm set in the sun on the tabard
    torsoParts.add(
      'gem',
      new THREE.OctahedronGeometry(0.032, 0),
      0xffffff,
      [0, 0.3, 0.198],
      [0, 0, Math.PI / 4],
      [1, 1, 0.5],
    );
  }
  if (state.cloak) {
    // the Warden's fur mantle round the back of the shoulders
    for (let i = 0; i < 11; i++) {
      const angle = -1.45 + (i / 10) * 2.9;
      torsoParts.add(
        'matte',
        new THREE.SphereGeometry(0.062, 8, 6),
        i % 2 ? 0x4a3526 : 0x6b5038,
        [Math.sin(angle) * 0.205, 0.585 + Math.cos(angle) * 0.012, -Math.cos(angle) * 0.15 - 0.015],
        [0, angle, 0.2 * Math.sin(angle)],
        [1.25, 0.68, 0.95],
      );
    }
  }
}

/** Up to two caged Emberling lanterns on the belt (one per ten Emberlings found). */
export function addLanterns(state: GearState, torsoParts: PartList<GearMaterialKind>) {
  const lanterns = Math.min(2, Math.floor(state.emberlingCount / 10));
  for (let i = 0; i < lanterns; i++) {
    // a little caged Emberling hanging from the belt
    const x = i === 0 ? 0.135 : -0.135;
    torsoParts.add('metal', new THREE.TorusGeometry(0.011, 0.003, 4, 10), GOLD_COLOR, [x, 0.005, 0.165]);
    torsoParts.add('metal', new THREE.TorusGeometry(0.025, 0.0035, 4, 12), GOLD_COLOR, [x, -0.04, 0.165], [0, 0, 0]);
    torsoParts.add(
      'metal',
      new THREE.TorusGeometry(0.025, 0.0035, 4, 12),
      GOLD_COLOR,
      [x, -0.04, 0.165],
      [0, Math.PI / 2, 0],
    );
    torsoParts.add('metal', new THREE.ConeGeometry(0.014, 0.018, 6), GOLD_COLOR, [x, -0.07, 0.165], [Math.PI, 0, 0]);
    torsoParts.add('glow', new THREE.IcosahedronGeometry(0.017, 0), LANTERN_GLOW, [x, -0.04, 0.165]);
  }
}

/** Level 10: a fuller crest; level 15: a gold circlet on the helm. */
export function addCrestAndCirclet(state: GearState, partsOnBone: (b: GearBoneName) => PartList<GearMaterialKind>) {
  const crestTier = countTiersReached(state.level, [10, 15]);
  if (crestTier >= 1) {
    // level 10: a fuller, taller crest
    const plumeParts = partsOnBone('plume');
    for (let i = 0; i < 8; i++) {
      const angle = -1.0 + i * 0.3;
      plumeParts.add(
        'matte',
        new THREE.CapsuleGeometry(0.02, 0.12, 3, 6),
        i % 2 ? 0xd8503e : 0xa82e22,
        [0, Math.cos(angle) * 0.085 + 0.012, Math.sin(angle) * 0.24],
        [angle * 0.75 - 0.15, 0, 0],
        [0.8, 1, 1],
      );
    }
  }
  if (crestTier >= 2) {
    // level 15: a gold circlet round the helm, a fleur at the brow and an ember stone
    const headParts = partsOnBone('head');
    headParts.add(
      'metal',
      new THREE.TorusGeometry(0.207, 0.011, 5, 32),
      GOLD_COLOR,
      [0, 0.3, 0],
      [Math.PI / 2, 0, 0],
      [1, 1, 1.05],
    );
    headParts.add('metal', new THREE.ConeGeometry(0.018, 0.075, 4), GOLD_COLOR, [0, 0.35, 0.212], [-0.18, 0, 0]);
    for (const side of [-1, 1])
      headParts.add(
        'metal',
        new THREE.ConeGeometry(0.013, 0.05, 4),
        GOLD_COLOR,
        [side * 0.045, 0.335, 0.207],
        [-0.15, 0, side * -0.35],
      );
    headParts.add(
      'gem',
      new THREE.OctahedronGeometry(0.02, 0),
      0xffffff,
      [0, 0.3, 0.224],
      [0, 0, Math.PI / 4],
      [1, 1, 0.55],
    );
  }
}
