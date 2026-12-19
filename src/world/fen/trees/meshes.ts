/** Turns the planted trees into one InstancedMesh per tree shape. */

import * as THREE from 'three';
import { farGroup, instancedMeshOf } from '../common';
import { swayingMaterial } from '../materials';
import { gnarledGeometry } from './gnarled';
import { instancesByKind, type FenTreeKind } from './planting';
import { stumpGeometry } from './stump';
import { willowGeometry } from './willow';

/** The shape for each kind (each gnarl is a different seed, two of them mossy). */
const GEOMETRY_BY_KIND: Record<FenTreeKind, () => THREE.BufferGeometry> = {
  gnarl0: () => gnarledGeometry(1, true),
  gnarl1: () => gnarledGeometry(2, false),
  gnarl2: () => gnarledGeometry(3, true),
  gnarl3: () => gnarledGeometry(9, false),
  willow: () => willowGeometry(4),
  stump: () => stumpGeometry(5),
};

export function buildTreeMeshes() {
  const wood = swayingMaterial(0.55, true, 'trees');
  for (const kind of Object.keys(instancesByKind) as FenTreeKind[]) {
    const instances = instancesByKind[kind];
    if (!instances.matrices.length) continue;
    const mesh = instancedMeshOf(GEOMETRY_BY_KIND[kind](), wood, instances.matrices, instances.colors);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    farGroup.add(mesh);
  }
}
