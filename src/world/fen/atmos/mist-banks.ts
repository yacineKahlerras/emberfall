/** Upright mist banks: camera-facing quads drifting over the pools and between the graves. */

import * as THREE from 'three';
import { GRAVEYARD, MARSH } from '../../layout';
import { WATER_LEVEL, groundY, nearGroup, rand, randRange } from '../common';
import { mistPuffMaterial } from '../materials';

const BANK_COUNT = 38;

export function buildMistBanks() {
  // upright mist banks drifting over the pools and between the graves
  const centers: number[] = [],
    corners: number[] = [],
    sizes: number[] = [],
    phases: number[] = [],
    positions: number[] = [];
  const indices: number[] = [];
  for (let attempt = 0, placed = 0; attempt < 400 && placed < BANK_COUNT; attempt++) {
    const angle = rand() * Math.PI * 2,
      distance = Math.sqrt(rand()) * MARSH.r * 1.05;
    let x = MARSH.x + Math.cos(angle) * distance,
      z = MARSH.z + Math.sin(angle) * distance;
    if (placed < 5) {
      x = GRAVEYARD.x + randRange(-10, 10);
      z = GRAVEYARD.z + randRange(-10, 10);
    } else if (groundY(x, z) > WATER_LEVEL + 0.4) continue;
    const base = Math.max(groundY(x, z), WATER_LEVEL) - 0.25;
    const width = randRange(9, 18),
      height = randRange(2.4, 4.2),
      phase = rand() * 100;
    for (const [cornerX, cornerY] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      centers.push(x, base, z);
      positions.push(x, base, z);
      corners.push(cornerX, cornerY);
      sizes.push(width, height);
      phases.push(phase);
    }
    const firstVertex = placed * 4;
    indices.push(firstVertex, firstVertex + 1, firstVertex + 2, firstVertex, firstVertex + 2, firstVertex + 3);
    placed++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aCenter', new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute('aCorner', new THREE.Float32BufferAttribute(corners, 2));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 2));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setIndex(indices);
  const banks = new THREE.Mesh(geometry, mistPuffMaterial(0xa6b0a4, WATER_LEVEL));
  banks.frustumCulled = false;
  banks.renderOrder = 4;
  nearGroup.add(banks);
}
