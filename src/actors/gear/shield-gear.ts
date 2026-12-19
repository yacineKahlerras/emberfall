// Shield gear: the ember stones, gold ring and ember seams that Ember Shard blessings add to the shield.
import * as THREE from 'three';
import { swapGeometry } from '../humanoid';
import { PartList } from '../forge';
import type { KnightGear } from './knight-gear';
import type { GearState } from './types';
import { GOLD_COLOR, EMBER_GLOW } from './constants';

// ------------------------------------------------------------------ shield
/** Rebuild the shield's decorations for the state. */
export function buildShieldGear(gear: KnightGear, state: GearState) {
  const shieldGear = gear.shieldGear,
    shieldParts = gear.model.shieldParts;
  if (!shieldGear || !shieldParts) return;
  const blessingTier = Math.min(4, Math.floor(state.shardCount / 3));
  const parts = new PartList<'metal' | 'gem' | 'glow'>();
  // shield-face space: facing +Z, point down -Y (bent and turned exactly like the shield itself)
  if (blessingTier >= 1)
    parts.add(
      'gem',
      new THREE.OctahedronGeometry(0.032, 0),
      0xffffff,
      [0, -0.15, 0.08],
      [0, 0, Math.PI / 4],
      [1, 1, 0.55],
    );
  if (blessingTier >= 2) {
    parts.add('metal', new THREE.TorusGeometry(0.122, 0.009, 4, 32), GOLD_COLOR, [0, -0.15, 0.042]);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      parts.add('metal', new THREE.SphereGeometry(0.011, 6, 4), GOLD_COLOR, [
        Math.cos(angle) * 0.122,
        -0.15 + Math.sin(angle) * 0.122,
        0.05,
      ]);
    }
  }
  if (blessingTier >= 3) {
    parts.add('glow', new THREE.TorusGeometry(0.106, 0.0045, 4, 32), EMBER_GLOW, [0, -0.15, 0.046]);
    for (const side of [-1, 1])
      parts.add(
        'gem',
        new THREE.OctahedronGeometry(0.02, 0),
        0xffffff,
        [side * 0.2, -0.055, 0.045],
        [0, 0, Math.PI / 4],
        [1, 1, 0.5],
      );
  }
  if (blessingTier >= 4) {
    // Emberheart: an ember-glass seam just inside the rim
    const rimShape = new THREE.Shape();
    const halfWidth = 0.232,
      top = 0.302,
      bottom = -0.372;
    rimShape.moveTo(-halfWidth, top);
    rimShape.lineTo(halfWidth, top);
    rimShape.lineTo(halfWidth, top * 0.1);
    rimShape.quadraticCurveTo(halfWidth * 0.95, bottom * 0.55, 0, bottom);
    rimShape.quadraticCurveTo(-halfWidth * 0.95, bottom * 0.55, -halfWidth, top * 0.1);
    rimShape.closePath();
    const rimPoints = rimShape.getSpacedPoints(60);
    for (let i = 0; i < rimPoints.length - 1; i++) {
      const angle = rimPoints[i],
        b = rimPoints[i + 1],
        segment = b.clone().sub(angle),
        length = segment.length();
      if (length < 1e-4) continue;
      parts.add(
        'glow',
        new THREE.BoxGeometry(length, 0.006, 0.004),
        EMBER_GLOW,
        [(angle.x + b.x) / 2, (angle.y + b.y) / 2, 0.034],
        [0, 0, Math.atan2(segment.y, segment.x)],
      );
    }
  }
  const kinds = ['metal', 'gem', 'glow'] as const;
  for (const kind of kinds)
    parts.map(kind, (vertex) => {
      vertex.z -= 0.9 * vertex.x * vertex.x;
    });
  for (const kind of kinds) {
    const geometry = parts.take(kind);
    geometry.rotateZ(-Math.PI / 2).rotateX(Math.PI);
    swapGeometry(shieldGear[kind], geometry);
  }
  shieldParts.rim.color.copy(shieldGear.baseRimColor);
  if (blessingTier >= 4) shieldParts.rim.color.set(0xc9a24a); // Emberheart: the rim gilded
}
