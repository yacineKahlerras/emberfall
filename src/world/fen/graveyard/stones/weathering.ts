/** Merges a marker's parts and bakes its base colouring into vertex colours, one flat shade per facet. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../../../core/math';
import type { StoneKind } from './kinds';
import type { Tone } from './shape-helpers';
import { kindParts } from './shapes';

const STONE = new THREE.Color(0x8c887e);
const GRIME = new THREE.Color(0x45433d),
  BRONZE = new THREE.Color(0x4f7a62);

/** Bake weathering into vertex colours, one flat colour per triangle (a faceted, painted look). */
export function weathered(kind: StoneKind, seed: number) {
  const parts = kindParts(kind).map(([source, tone]) => {
    let piece = source.index ? source.toNonIndexed() : source;
    piece.deleteAttribute('uv');
    if (piece.attributes.uv1) piece.deleteAttribute('uv1');
    piece = piece.toNonIndexed();
    if (!piece.attributes.normal) piece.computeVertexNormals();
    (piece.userData as { tone: Tone }).tone = tone;
    return piece;
  });
  const tones = parts.map((part) => (part.userData as { tone: Tone }).tone);
  const vertexCounts = parts.map((part) => part.attributes.position.count);
  const merged = mergeGeometries(parts)!;
  const positions = merged.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(positions.count * 3),
    weatherMask = new Float32Array(positions.count);
  const random = mulberry32(seed);
  const vertexA = new THREE.Vector3(),
    vertexB = new THREE.Vector3(),
    vertexC = new THREE.Vector3(),
    faceNormal = new THREE.Vector3(),
    faceCenter = new THREE.Vector3();
  const faceColor = new THREE.Color();
  const topY = new THREE.Box3().setFromBufferAttribute(positions).max.y;
  let partIndex = 0,
    verticesLeftInPart = vertexCounts[0];
  for (let first = 0; first < positions.count; first += 3) {
    while (verticesLeftInPart <= 0) verticesLeftInPart = vertexCounts[++partIndex];
    verticesLeftInPart -= 3;
    const tone = tones[partIndex];
    vertexA.fromBufferAttribute(positions, first);
    vertexB.fromBufferAttribute(positions, first + 1);
    vertexC.fromBufferAttribute(positions, first + 2);
    faceCenter
      .copy(vertexA)
      .add(vertexB)
      .add(vertexC)
      .multiplyScalar(1 / 3);
    faceNormal.subVectors(vertexC, vertexB).cross(vertexA.clone().sub(vertexB)).normalize();
    // blotchy noise in space: neighbouring facets share a patch
    const blotch =
      Math.sin(faceCenter.x * 9.3 + seed) *
      Math.sin(faceCenter.y * 7.1 + seed * 0.7) *
      Math.sin(faceCenter.z * 8.9 + faceCenter.x * 3.0 + seed * 1.3);
    const blotch2 =
      Math.sin(faceCenter.x * 5.1 - faceCenter.y * 6.3 + seed * 2.1) *
      Math.cos(faceCenter.z * 6.7 + faceCenter.y * 2.3);
    // the shader does the moss and lichen; here: a faceted shade per face, grime low down, carvings dark
    if (tone === 'bronze') faceColor.copy(BRONZE).multiplyScalar(0.85 + random() * 0.3);
    else if (tone === 'carve') faceColor.copy(STONE).multiplyScalar(0.36 + random() * 0.06);
    else {
      faceColor.copy(STONE).multiplyScalar(0.86 + random() * 0.14 + blotch * 0.03 + blotch2 * 0.02);
      faceColor.lerp(GRIME, (1 - Math.min(1, faceCenter.y / Math.max(0.6, topY * 0.6))) * 0.25);
    }
    for (let i = 0; i < 3; i++) weatherMask[first + i] = tone === 'stone' ? 1 : 0;
    for (let i = 0; i < 3; i++) colors.set([faceColor.r, faceColor.g, faceColor.b], (first + i) * 3);
  }
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.setAttribute('aWx', new THREE.BufferAttribute(weatherMask, 1));
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}
