// Rune glyphs: a few glowing carved strokes, built as small boxes.
import * as THREE from 'three';
import { range, rng, pick } from '../../../core/math';

/** Glowing rune strokes carved into a face (local XY plane at z = 0). */
export function glyph(cx: number, cy: number, s: number, color: THREE.Color) {
  const parts: THREE.BufferGeometry[] = [];
  const n = 2 + Math.floor(rng() * 3);
  parts.push(new THREE.BoxGeometry(0.035, s, 0.02).translate(cx, cy, 0));
  for (let i = 0; i < n; i++) {
    const g = new THREE.BoxGeometry(0.03, s * range(0.35, 0.6), 0.02);
    g.rotateZ(pick([0.7, -0.7, Math.PI / 2, 0.45, -0.45]));
    g.translate(cx + range(-0.12, 0.12) * s * 3, cy + range(-0.35, 0.35) * s, 0);
    parts.push(g);
  }
  return parts.map((g) => ({ g, color }));
}
