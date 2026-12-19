import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Geometry helpers for vertex-coloured, swaying fen vegetation.
 * Every piece carries the same attributes (position, normal, color, aSway) so they merge cleanly.
 * aSway is how far a vertex may drift in the wind: 0 for wood, growing down hanging moss
 * and up reed blades.
 */

export function paint(source: THREE.BufferGeometry, hex: THREE.ColorRepresentation, sway = 0) {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const color = new THREE.Color(hex);
  const vertexCount = geometry.attributes.position.count;
  const colors = new Float32Array(vertexCount * 3),
    sways = new Float32Array(vertexCount).fill(sway);
  for (let i = 0; i < vertexCount; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSway', new THREE.BufferAttribute(sways, 1));
  return geometry;
}

/** Vertical gradient: darker low down, lighter on top. */
export function shadeByHeight(
  geometry: THREE.BufferGeometry,
  bottomY: number,
  topY: number,
  bottomShade: number,
  topShade: number,
) {
  const positions = geometry.attributes.position,
    colors = geometry.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const heightFraction = Math.min(1, Math.max(0, (positions.getY(i) - bottomY) / (topY - bottomY)));
    const shade = bottomShade + (topShade - bottomShade) * heightFraction;
    colors.setXYZ(i, colors.getX(i) * shade, colors.getY(i) * shade, colors.getZ(i) * shade);
  }
  return geometry;
}

/** Per-vertex brightness noise (uneven bark, mottled leaves). */
export function jitterColors(geometry: THREE.BufferGeometry, amount: number, seed = 0) {
  const positions = geometry.attributes.position,
    colors = geometry.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const noise =
      Math.sin(positions.getX(i) * 9.1 + positions.getY(i) * 7.7 + positions.getZ(i) * 8.3 + seed) *
      Math.sin(positions.getX(i) * 3.3 - positions.getZ(i) * 4.1 + seed);
    const shade = 1 + noise * amount;
    colors.setXYZ(i, colors.getX(i) * shade, colors.getY(i) * shade, colors.getZ(i) * shade);
  }
  return geometry;
}

/** Tapered cylinder from a to b. */
export function limbGeometry(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radiusAtA: number,
  radiusAtB: number,
  hex: number,
  radialSegments = 6,
) {
  const direction = b.clone().sub(a);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radiusAtB, radiusAtA, length, radialSegments, 1);
  geometry.translate(0, length / 2, 0);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
  );
  geometry.translate(a.x, a.y, a.z);
  return paint(geometry, hex);
}

/**
 * A hanging ribbon (moss, willow fronds): top fixed at `top`, tapering to a ragged tip,
 * swaying more the further down it hangs.
 */
export function strandGeometry(
  top: THREE.Vector3,
  length: number,
  width: number,
  hexTop: number,
  hexTip: number,
  seed: number,
  swayFactor = 0.35,
) {
  const geometry = new THREE.PlaneGeometry(width, length, 1, 5);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const down = 0.5 - positions.getY(i) / length; // 0 top .. 1 tip
    const x = positions.getX(i) * (1 - down * 0.75) + Math.sin(down * 3.2 + seed) * 0.06 * length * 0.3;
    positions.setXYZ(i, x, -down * length, Math.sin(down * 2.1 + seed * 1.7) * 0.08 * length * 0.25);
  }
  geometry.rotateY(seed * 2.399);
  geometry.translate(top.x, top.y, top.z);
  const out = paint(geometry, hexTop);
  const colors = out.attributes.color as THREE.BufferAttribute,
    sways = out.attributes.aSway as THREE.BufferAttribute,
    paintedPositions = out.attributes.position;
  const topColor = new THREE.Color(hexTop),
    tipColor = new THREE.Color(hexTip),
    mixed = new THREE.Color();
  for (let i = 0; i < paintedPositions.count; i++) {
    const down = Math.min(1, Math.max(0, (top.y - paintedPositions.getY(i)) / length));
    mixed.copy(topColor).lerp(tipColor, down);
    colors.setXYZ(i, mixed.r, mixed.g, mixed.b);
    sways.setX(i, down * down * length * swayFactor);
  }
  return out;
}

export const mergeParts = (parts: THREE.BufferGeometry[]) => {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('fen: geometry merge failed');
  merged.computeBoundingSphere();
  return merged;
};
