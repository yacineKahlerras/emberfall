// Rune glyphs: a few glowing carved strokes, built as small boxes.
import * as THREE from 'three';
import { range, rng, pick } from '../../../core/math';

/** Glowing rune strokes carved into a face (local XY plane at z = 0). */
export function runeGlyph(centerX: number, centerY: number, size: number, color: THREE.Color) {
  const parts: THREE.BufferGeometry[] = [];
  const strokeCount = 2 + Math.floor(rng() * 3);
  parts.push(new THREE.BoxGeometry(0.035, size, 0.02).translate(centerX, centerY, 0));
  for (let i = 0; i < strokeCount; i++) {
    const stroke = new THREE.BoxGeometry(0.03, size * range(0.35, 0.6), 0.02);
    stroke.rotateZ(pick([0.7, -0.7, Math.PI / 2, 0.45, -0.45]));
    stroke.translate(centerX + range(-0.12, 0.12) * size * 3, centerY + range(-0.35, 0.35) * size, 0);
    parts.push(stroke);
  }
  return parts.map((stroke) => ({ geometry: stroke, color }));
}
