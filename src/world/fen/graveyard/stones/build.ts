/** Draws every placed marker: one weathered InstancedMesh per kind. */

import * as THREE from 'three';
import { nearGroup } from '../../common';
import { weatheredMaterial } from './material';
import { instancesByKind } from './placement';
import { weathered } from './weathering';

let isBuilt = false;
export function buildStones() {
  if (isBuilt) return;
  isBuilt = true;
  const material = weatheredMaterial();
  let seed = 3;
  for (const [kind, instances] of instancesByKind) {
    const mesh = new THREE.InstancedMesh(weathered(kind, seed++ * 17.3), material, instances.matrices.length);
    instances.matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, instances.colors[i]);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `grave-${kind}`;
    nearGroup.add(mesh);
  }
}
