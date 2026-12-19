/** Building blocks for the grave marker shapes: segmented boxes, bevelled slabs, round tops, carved letters. */

import * as THREE from 'three';
import { mulberry32 } from '../../../../core/math';

/** How a part is coloured: weathered stone, a dark carving, or green bronze. */
export type Tone = 'stone' | 'carve' | 'bronze';
export type TonedPart = [THREE.BufferGeometry, Tone];

/** A list of parts plus shorthands to add stone and carved pieces to it. */
export function createPartList() {
  const parts: TonedPart[] = [];
  const stone = (geometry: THREE.BufferGeometry) => parts.push([geometry, 'stone']);
  const carve = (geometry: THREE.BufferGeometry) => parts.push([geometry, 'carve']);
  return { parts, stone, carve };
}

// ---------- part builders (local: front faces +Z, base on y = 0) ----------
const segmentsFor = (length: number, step = 0.16) => Math.max(1, Math.round(length / step));
/** A box of size (w, h, d) centred at (x, y, z), cut into ~16 cm facets so the weathering has vertices to colour. */
export const box = (w: number, h: number, d: number, x: number, y: number, z = 0): THREE.BufferGeometry =>
  new THREE.BoxGeometry(w, h, d, segmentsFor(w), segmentsFor(h), 1).translate(x, y, z);

/** A flat outline extruded to depth d with a chamfered edge: the slab of a headstone. */
export function slab(shape: THREE.Shape, depth: number, bevel = 0.018) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 5,
  });
  return geometry.translate(0, 0, -(depth - bevel * 2) / 2);
}

/** Outline of a slab w wide with straight sides up to h and a semicircular top. */
export function roundShape(width: number, height: number) {
  const outline = new THREE.Shape();
  outline.moveTo(-width / 2, 0);
  outline.lineTo(width / 2, 0);
  outline.lineTo(width / 2, height);
  outline.absarc(0, height, width / 2, 0, Math.PI, false);
  outline.lineTo(-width / 2, 0);
  return outline;
}

/** Carved lettering: a few dark grooves of uneven length, centred at (0, y) on a face at z. */
export function letters(y: number, z: number, width: number, lines: number, seed: number): TonedPart[] {
  const random = mulberry32(seed);
  const out: TonedPart[] = [];
  for (let i = 0; i < lines; i++) {
    const lineWidth = width * (i === 0 ? 0.85 : 0.45 + random() * 0.45);
    out.push([
      new THREE.BoxGeometry(lineWidth, 0.028, 0.012).translate((random() - 0.5) * 0.04, y - i * 0.07, z),
      'carve',
    ]);
  }
  return out;
}
