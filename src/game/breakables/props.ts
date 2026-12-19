// Every breakable prop in the world, drawn as one InstancedMesh per kind, and how a prop is shown with its
// collider (whole) or hidden without one (smashed).
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { RAPIER, world, staticBody } from '../../core/physics';
import { crateGeometry, barrelGeometry, potGeometry } from './geometry';
import { HIDDEN_MATRIX, MAX_PROPS_PER_KIND, PROP_KINDS, PROP_SIZE, type Prop, type PropKind } from './types';

export const props: Prop[] = [];
export const propMeshes = {} as Record<PropKind, THREE.InstancedMesh>;
const matrix = new THREE.Matrix4(),
  rotation = new THREE.Quaternion(),
  scale = new THREE.Vector3(),
  scratchVector = new THREE.Vector3();

export function ensurePropMeshes() {
  if (propMeshes.crate) return;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  const geometries: Record<PropKind, THREE.BufferGeometry> = {
    crate: crateGeometry(),
    barrel: barrelGeometry(),
    pot: potGeometry(),
  };
  for (const kind of PROP_KINDS) {
    const mesh = new THREE.InstancedMesh(geometries[kind], material, MAX_PROPS_PER_KIND[kind]);
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // spread over the whole map; the instance count is tiny
    scene.add(mesh);
    propMeshes[kind] = mesh;
  }
}

/** Show a prop with its collider (`isPlaced`), or hide it and remove its collider. */
export function setPropPlaced(prop: Prop, isPlaced: boolean) {
  const mesh = propMeshes[prop.kind];
  if (isPlaced) {
    rotation.setFromAxisAngle(scratchVector.set(0, 1, 0), prop.yaw);
    mesh.setMatrixAt(
      prop.instanceIndex,
      matrix.compose(scratchVector.set(prop.x, prop.y, prop.z), rotation, scale.setScalar(prop.scale)),
    );
  } else mesh.setMatrixAt(prop.instanceIndex, HIDDEN_MATRIX);
  mesh.instanceMatrix.needsUpdate = true;
  if (isPlaced && !prop.collider) {
    const size = PROP_SIZE[prop.kind];
    prop.collider = world.createCollider(
      RAPIER.ColliderDesc.cylinder((size.h * prop.scale) / 2, size.r * prop.scale).setTranslation(
        prop.x,
        prop.y + (size.h * prop.scale) / 2,
        prop.z,
      ),
      staticBody,
    );
  } else if (!isPlaced && prop.collider) {
    world.removeCollider(prop.collider, false);
    prop.collider = null;
  }
}
