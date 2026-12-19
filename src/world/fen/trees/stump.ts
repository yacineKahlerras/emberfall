/** Shape of a broken stump: a splintered, slanted top with a few spikes and a snapped-off branch. */

import * as THREE from 'three';
import { shadeByHeight } from '../../../core/batch';
import { jitterColors, mergeParts, paint } from '../geo';
import { BARK, BARK_DARK } from './palette';
import { seededRandom } from './seeded';

export function stumpGeometry(seed: number) {
  const random = seededRandom(seed * 71 + 5);
  const trunk = new THREE.CylinderGeometry(0.3, 0.46, 2.2, 8, 4);
  trunk.translate(0, 0.3, 0);
  const positions = trunk.attributes.position as THREE.BufferAttribute;
  // splintered, slanted top
  const raiseByCorner = new Map<string, number>();
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) < 1.39) continue;
    const key = `${positions.getX(i).toFixed(3)},${positions.getZ(i).toFixed(3)}`;
    if (!raiseByCorner.has(key)) raiseByCorner.set(key, (random.next() - 0.5) * 0.7 + positions.getX(i) * 0.6);
    positions.setY(i, positions.getY(i) + raiseByCorner.get(key)!);
  }
  trunk.computeVertexNormals();
  const parts = [jitterColors(paint(trunk, BARK), 0.22, seed)];
  for (let i = 0; i < 3; i++) {
    const angle = random.next() * Math.PI * 2;
    parts.push(
      paint(
        new THREE.ConeGeometry(0.06, random.range(0.4, 0.8), 4).translate(
          Math.cos(angle) * 0.22,
          1.55,
          Math.sin(angle) * 0.22,
        ),
        0x6a5c4c,
      ),
    );
  }
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.03, 0.9, 4).rotateZ(1.1).translate(0.45, 0.9, 0.1), BARK_DARK));
  return shadeByHeight(mergeParts(parts), -0.8, 1.6, 0.55, 1.05);
}
