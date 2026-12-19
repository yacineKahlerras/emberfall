/** Shapes of the floating plants: lily pads, water-lily flowers and duckweed rafts. */

import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import { jitterColors, mergeParts, paint } from '../geo';

export function lilyPadGeometry() {
  const geometry = new THREE.CircleGeometry(0.34, 12, 0.35, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const distance = Math.hypot(positions.getX(i), positions.getZ(i));
    positions.setY(i, distance * distance * 0.12 + Math.sin(positions.getX(i) * 13) * 0.004);
  }
  geometry.computeVertexNormals();
  const out = paint(geometry, 0x4c6a30);
  // paler veins toward the rim
  const colors = out.attributes.color as THREE.BufferAttribute,
    paintedPositions = out.attributes.position;
  for (let i = 0; i < paintedPositions.count; i++) {
    const shade = 0.85 + Math.hypot(paintedPositions.getX(i), paintedPositions.getZ(i)) * 0.6;
    colors.setXYZ(i, colors.getX(i) * shade, colors.getY(i) * shade, colors.getZ(i) * shade);
  }
  return out;
}

export function lilyFlowerGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    parts.push(
      paint(
        new THREE.SphereGeometry(0.07, 5, 3).scale(0.45, 0.25, 1).translate(0, 0.04, 0.06).rotateX(-0.5).rotateY(angle),
        0xffffff,
      ),
    );
  }
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.3;
    parts.push(
      paint(
        new THREE.SphereGeometry(0.05, 5, 3).scale(0.45, 0.3, 1).translate(0, 0.06, 0.035).rotateX(-0.9).rotateY(angle),
        0xffffff,
      ),
    );
  }
  parts.push(paint(new THREE.SphereGeometry(0.03, 6, 4).translate(0, 0.07, 0), 0xffd36a));
  return mergeParts(parts);
}

export function duckweedGeometry(seed: number) {
  const random = mulberry32(seed);
  const geometry = new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 1; i < positions.count; i++) {
    const spread = 0.7 + random() * 0.45;
    positions.setXYZ(i, positions.getX(i) * spread, 0, positions.getZ(i) * spread);
  }
  return jitterColors(paint(geometry, 0x6f8a32), 0.25, seed);
}
