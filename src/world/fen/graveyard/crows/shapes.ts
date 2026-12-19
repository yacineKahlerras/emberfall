/** Crow geometry: a body (with beak, tail and legs) and one wing, vertex-coloured. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Strips uv and gives every vertex the same colour. */
function paintFlat(source: THREE.BufferGeometry, hex: number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  const color = new THREE.Color(hex),
    vertexCount = geometry.attributes.position.count,
    colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function crowBodyGeometry() {
  const BLACK = 0x15141a,
    SHEEN = 0x232634,
    BEAK = 0x2a2a2c;
  return mergeGeometries([
    paintFlat(new THREE.SphereGeometry(0.1, 7, 5).scale(0.72, 0.72, 1.35).translate(0, 0.14, 0), BLACK),
    paintFlat(new THREE.SphereGeometry(0.065, 6, 5).scale(0.95, 1.0, 1.1).translate(0, 0.22, 0.12), SHEEN),
    paintFlat(new THREE.ConeGeometry(0.022, 0.085, 4).rotateX(Math.PI / 2).translate(0, 0.21, 0.205), BEAK),
    // wedge tail
    paintFlat(new THREE.BoxGeometry(0.09, 0.012, 0.15).translate(0, 0.13, -0.19).rotateX(-0.15), BLACK),
    // legs
    paintFlat(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 3).translate(-0.025, 0.035, 0.01), BEAK),
    paintFlat(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 3).translate(0.025, 0.035, 0.01), BEAK),
  ])!;
}

/** One wing reaching out along +X from the shoulder, ragged primaries at the tip. */
export function crowWingGeometry() {
  const outline = new THREE.Shape();
  outline.moveTo(0, 0.06);
  outline.lineTo(0.16, 0.07);
  outline.lineTo(0.3, 0.03);
  outline.lineTo(0.34, -0.02);
  outline.lineTo(0.3, -0.05);
  outline.lineTo(0.31, -0.09);
  outline.lineTo(0.25, -0.08);
  outline.lineTo(0.25, -0.12);
  outline.lineTo(0.19, -0.1);
  outline.lineTo(0.15, -0.12);
  outline.lineTo(0, -0.07);
  return paintFlat(new THREE.ShapeGeometry(outline).rotateX(Math.PI / 2), 0x1a1a22);
}
