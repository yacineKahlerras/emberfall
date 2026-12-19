/** Shape of a weeping willow: a squat trunk, arching limbs and curtains of fronds hanging from them. */

import * as THREE from 'three';
import { shadeByHeight } from '../../../core/batch';
import { jitterColors, limbGeometry, mergeParts, paint, strandGeometry } from '../geo';
import { BARK, BARK_DARK, MOSS_DARK, MOSS_LIGHT, WILLOW_FRONDS, WILLOW_FROND_TIP } from './palette';
import { seededRandom, type SeededRandom } from './seeded';

/** Where the trunk ends and the limbs spring from. */
const CROWN = new THREE.Vector3(0.35, 2.5, 0.1);

function addTrunkAndRoots(parts: THREE.BufferGeometry[], seed: number) {
  const top = CROWN;
  parts.push(
    jitterColors(
      limbGeometry(new THREE.Vector3(0, -0.8, 0), new THREE.Vector3(0.15, 1.2, 0.05), 0.72, 0.55, BARK, 9),
      0.2,
      seed,
    ),
  );
  parts.push(jitterColors(limbGeometry(new THREE.Vector3(0.15, 1.2, 0.05), top, 0.55, 0.45, BARK, 9), 0.2, seed + 1));
  parts.push(paint(new THREE.DodecahedronGeometry(0.6, 0).translate(0.15, 1.2, 0.05), BARK_DARK));
  parts.push(paint(new THREE.DodecahedronGeometry(0.5, 0).translate(top.x, top.y, top.z), BARK_DARK));
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    parts.push(
      limbGeometry(
        new THREE.Vector3(Math.cos(angle) * 0.3, 0.5, Math.sin(angle) * 0.3),
        new THREE.Vector3(Math.cos(angle) * 1.7, -0.4, Math.sin(angle) * 1.7),
        0.3,
        0.07,
        BARK_DARK,
        5,
      ),
    );
  }
}

/** Limb number `limbIndex` of `limbCount`: three arching segments, 14 fronds hanging along them. */
function addArchingLimb(
  random: SeededRandom,
  parts: THREE.BufferGeometry[],
  seed: number,
  limbIndex: number,
  limbCount: number,
) {
  const top = CROWN;
  const angle = (limbIndex / limbCount) * Math.PI * 2 + random.range(-0.3, 0.3);
  const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const rise = top
    .clone()
    .addScaledVector(outward, random.range(0.9, 1.3))
    .add(new THREE.Vector3(0, random.range(1.3, 1.9), 0));
  const reach = rise
    .clone()
    .addScaledVector(outward, random.range(1.2, 1.6))
    .add(new THREE.Vector3(0, random.range(0.2, 0.6), 0));
  const droop = reach
    .clone()
    .addScaledVector(outward, random.range(0.9, 1.3))
    .add(new THREE.Vector3(0, -random.range(0.5, 0.9), 0));
  parts.push(
    limbGeometry(top, rise, 0.3, 0.2, BARK, 6),
    limbGeometry(rise, reach, 0.2, 0.11, BARK, 5),
    limbGeometry(reach, droop, 0.11, 0.04, BARK, 4),
  );
  for (let j = 0; j < 14; j++) {
    const along = j / 13;
    const position = along < 0.5 ? rise.clone().lerp(reach, along * 2) : reach.clone().lerp(droop, (along - 0.5) * 2);
    position.add(new THREE.Vector3(random.range(-0.35, 0.35), random.range(-0.1, 0.1), random.range(-0.35, 0.35)));
    const length = Math.min(random.range(2.2, 4.2), position.y - 0.15);
    const isMoss = random.next() < 0.2;
    parts.push(
      strandGeometry(
        position,
        length,
        random.range(0.28, 0.45),
        isMoss ? MOSS_LIGHT : WILLOW_FRONDS[(j + limbIndex) % 4],
        isMoss ? MOSS_DARK : WILLOW_FROND_TIP,
        seed * 50 + limbIndex * 14 + j,
        0.28,
      ),
    );
  }
}

export function willowGeometry(seed: number) {
  const random = seededRandom(seed * 131 + 7);
  const parts: THREE.BufferGeometry[] = [];
  addTrunkAndRoots(parts, seed);
  // arching limbs, fronds hanging from every point along them
  const limbCount = 5;
  for (let i = 0; i < limbCount; i++) addArchingLimb(random, parts, seed, i, limbCount);
  return shadeByHeight(mergeParts(parts), -0.5, 6, 0.62, 1.1);
}
