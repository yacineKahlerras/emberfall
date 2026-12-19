// Cape gear: the cape's length and colour, its threaded hems and the Warden's sun sewn on the back.
import * as THREE from 'three';
import { swapGeometry } from '../humanoid';
import { PartList } from '../forge';
import type { KnightGear } from './knight-gear';
import type { GearState } from './types';
import { GOLD_COLOR, CAPE_BLUE_COLOR, CAPE_WARDEN_RED, countTiersReached } from './constants';
import { capePoint, capeBandGeometry, capeShapeGeometry, sunburstShape } from './cape-shapes';

// ------------------------------------------------------------------ cape
/** Rebuild the cape's trim and gem for the state. */
export function buildCapeGear(gear: KnightGear, state: GearState) {
  const cape = gear.capeGear;
  if (!cape) return;
  const tier = countTiersReached(state.level, [5, 10]);
  cape.cloth.scale.y = 1 + tier * 0.09 + (state.cloak ? 0.05 : 0);
  cape.clothMaterial.color.set(state.cloak ? CAPE_WARDEN_RED : CAPE_BLUE_COLOR);
  const parts = new PartList<'metal' | 'gem'>(false);
  if (tier >= 1 || state.cloak) {
    const thread = tier >= 2 || state.cloak ? GOLD_COLOR : 0xc4ccd8;
    for (const offset of [0.004, -0.004]) {
      parts.raw('metal', capeBandGeometry(-0.25, 0.25, -1.02, -0.97, 12, 1, offset), thread);
      if (tier >= 2 || state.cloak)
        parts.raw('metal', capeBandGeometry(-0.25, 0.25, -0.945, -0.932, 12, 1, offset), thread);
      if (state.cloak)
        for (const side of [-1, 1])
          parts.raw(
            'metal',
            capeBandGeometry(side > 0 ? 0.232 : -0.25, side > 0 ? 0.25 : -0.232, -1.02, -0.02, 1, 12, offset),
            thread,
          );
    }
  }
  if (state.cloak) {
    // the Warden's sun, sewn on the back in gold thread round an ember stone
    parts.raw('metal', capeShapeGeometry(sunburstShape(0.105, 0.058, 12), 0, -0.38, 0.007), GOLD_COLOR);
    const ring = new THREE.Shape().absarc(0, 0, 0.05, 0, Math.PI * 2, false);
    ring.holes.push(new THREE.Path().absarc(0, 0, 0.036, 0, Math.PI * 2, true));
    parts.raw('metal', capeShapeGeometry(ring, 0, -0.38, 0.01), 0xb08a2a);
    const gemAt = capePoint(0, -0.38, 0.016);
    parts.add(
      'gem',
      new THREE.OctahedronGeometry(0.028, 0),
      0xffffff,
      gemAt.toArray() as [number, number, number],
      [0, 0, Math.PI / 4],
      [1, 1, 0.5],
    );
  }
  swapGeometry(cape.trim, parts.take('metal'));
  swapGeometry(cape.gem, parts.take('gem'));
}
