/** The low mist carpet: two translucent sheets lying over the pools (and over the graveyard). */

import * as THREE from 'three';
import { smoothstep } from '../../../core/math';
import { GRAVEYARD, MARSH } from '../../layout';
import { WATER_LEVEL, groundY, nearGroup } from '../common';
import { mistSheetMaterial } from '../materials';
import { WATER_RADIUS } from './water';

export function buildMistSheets() {
  const radius = WATER_RADIUS;
  // two translucent sheets: a dense carpet on the water, a thinner veil above it
  const sheets: THREE.BufferGeometry[] = [];
  for (const [layer, y] of [
    [0, WATER_LEVEL + 0.32],
    [1, WATER_LEVEL + 1.05],
  ] as const) {
    const geometry = new THREE.PlaneGeometry(radius * 2, radius * 2, 72, 72).rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const densities = new Float32Array(positions.count),
      layers = new Float32Array(positions.count).fill(layer);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i) + MARSH.x,
        z = positions.getZ(i) + MARSH.z;
      const distance = Math.hypot(x - MARSH.x, z - MARSH.z);
      const wetness = smoothstep(-0.25, 0.45, WATER_LEVEL - groundY(x, z));
      const graveyardMist =
        layer === 1
          ? (1 - smoothstep(GRAVEYARD.r * 0.6, GRAVEYARD.r * 1.3, Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z))) * 0.8
          : 0;
      densities[i] =
        Math.max(wetness, graveyardMist) *
        (1 - smoothstep(radius * 0.78, radius * 0.98, distance)) *
        (groundY(x, z) > y - 0.05 && graveyardMist === 0 ? 0 : 1);
      positions.setY(i, y);
    }
    geometry.translate(MARSH.x, 0, MARSH.z);
    geometry.setAttribute('aDens', new THREE.BufferAttribute(densities, 1));
    geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geometry.deleteAttribute('uv');
    sheets.push(geometry);
  }
  const sheet = new THREE.Mesh(mergeSheets(sheets), mistSheetMaterial(0x9aa49a));
  sheet.renderOrder = 3;
  nearGroup.add(sheet);
}

/** Concatenates the sheets' position, normal, aDens and aLayer attributes and their indices. */
function mergeSheets(sheets: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  const names = ['position', 'normal', 'aDens', 'aLayer'];
  for (const name of names) {
    const itemSize = sheets[0].attributes[name].itemSize;
    const merged = new Float32Array(sheets.reduce((sum, sheet) => sum + sheet.attributes[name].count * itemSize, 0));
    let offset = 0;
    for (const sheet of sheets) {
      merged.set(sheet.attributes[name].array as Float32Array, offset);
      offset += sheet.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(merged, itemSize));
  }
  const indices: number[] = [];
  let firstVertex = 0;
  for (const sheet of sheets) {
    for (const index of sheet.index!.array) indices.push(index + firstVertex);
    firstVertex += sheet.attributes.position.count;
  }
  out.setIndex(indices);
  out.computeBoundingSphere();
  return out;
}
