/** Shapes of reed clumps (with cattails) and sedge tufts: bending blades that sway at the tips. */

import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import { jitterColors, mergeParts, paint } from '../geo';

/** One tapering, bending blade, coloured from `baseHex` at the root to `tipHex` at the tip. */
function blade(height: number, width: number, bend: number, baseHex: number, tipHex: number, seed: number) {
  const geometry = new THREE.PlaneGeometry(width, height, 1, 3);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const up = positions.getY(i) / height + 0.5;
    positions.setXYZ(i, positions.getX(i) * (1 - up * 0.92), up * height, up * up * bend);
  }
  geometry.rotateY(seed * 2.399);
  const out = paint(geometry, baseHex);
  const colors = out.attributes.color as THREE.BufferAttribute,
    sways = out.attributes.aSway as THREE.BufferAttribute,
    paintedPositions = out.attributes.position;
  const baseColor = new THREE.Color(baseHex),
    tipColor = new THREE.Color(tipHex),
    mixed = new THREE.Color();
  for (let i = 0; i < paintedPositions.count; i++) {
    const up = Math.min(1, Math.max(0, paintedPositions.getY(i) / height));
    mixed.copy(baseColor).lerp(tipColor, up * up);
    colors.setXYZ(i, mixed.r, mixed.g, mixed.b);
    sways.setX(i, up * up * height * 0.16);
  }
  return out;
}

/** A clump of blades (tall reeds or low sedge) with `cattails` bulrush heads among them. */
export function reedClump(seed: number, cattails: number, isTall: boolean) {
  const random = mulberry32(seed);
  const randomIn = (min: number, max: number) => min + random() * (max - min);
  const parts: THREE.BufferGeometry[] = [];
  const bladeCount = isTall ? 16 : 12;
  for (let i = 0; i < bladeCount; i++) {
    const angle = random() * Math.PI * 2,
      distance = Math.sqrt(random()) * (isTall ? 0.45 : 0.3);
    const height = isTall ? randomIn(1.3, 2.3) : randomIn(0.45, 0.85);
    const geometry = blade(
      height,
      isTall ? randomIn(0.05, 0.08) : randomIn(0.06, 0.1),
      randomIn(0.1, 0.5) * height,
      isTall ? 0x435226 : 0x56602e,
      isTall ? (random() < 0.4 ? 0xb3a466 : 0x8a9448) : 0xa39a5c,
      seed + i,
    );
    parts.push(geometry.translate(Math.cos(angle) * distance, -0.25, Math.sin(angle) * distance));
  }
  for (let i = 0; i < cattails; i++) {
    const angle = random() * Math.PI * 2,
      distance = randomIn(0.05, 0.3),
      height = randomIn(1.6, 2.4);
    const x = Math.cos(angle) * distance,
      z = Math.sin(angle) * distance,
      lean = randomIn(-0.08, 0.08);
    const stem = paint(
      new THREE.CylinderGeometry(0.011, 0.017, height, 3, 1, true)
        .translate(0, height / 2 - 0.25, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
      0x56632f,
    );
    const head = paint(
      new THREE.CylinderGeometry(0.045, 0.042, 0.32, 6)
        .translate(0, height - 0.45, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
      0x4a2c1a,
    );
    const tip = paint(
      new THREE.CylinderGeometry(0.005, 0.007, 0.2, 3, 1, true)
        .translate(0, height - 0.18, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
      0x7a6a4a,
    );
    for (const piece of [stem, head, tip]) {
      const positions = piece.attributes.position,
        sways = piece.attributes.aSway as THREE.BufferAttribute;
      for (let j = 0; j < positions.count; j++) {
        const up = Math.max(0, positions.getY(j) / height);
        sways.setX(j, up * up * height * 0.16);
      }
      parts.push(piece);
    }
  }
  return jitterColors(mergeParts(parts), 0.12, seed);
}
