/** Builds the marsh plants: scatters them, then draws each plant shape as one InstancedMesh. */

import * as THREE from 'three';
import { nearGroup } from '../common';
import { swayingMaterial } from '../materials';
import { reedClump } from './reeds';
import { scatterPlants } from './scatter';
import { duckweedGeometry, lilyFlowerGeometry, lilyPadGeometry } from './water-plants';

function addInstancedMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  tints?: THREE.Color[],
) {
  if (!matrices.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix);
    if (tints) mesh.setColorAt(i, tints[i]);
  });
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  nearGroup.add(mesh);
}

export function buildPlants() {
  const placements = scatterPlants();

  const swaying = swayingMaterial(1, false, 'reeds');
  const flat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 });
  addInstancedMesh(reedClump(11, 3, true), swaying, placements.reeds);
  addInstancedMesh(reedClump(23, 0, false), swaying, placements.sedges);
  addInstancedMesh(lilyPadGeometry(), flat, placements.pads, placements.padTints);
  addInstancedMesh(lilyFlowerGeometry(), flat, placements.flowers, placements.flowerTints);
  addInstancedMesh(duckweedGeometry(5), flat, placements.duckweed, placements.duckweedTints);
}
