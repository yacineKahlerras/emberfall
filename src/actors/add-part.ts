// Places one shadow-casting mesh part on a model: the dog, the horse and the critters are built from these.
import * as THREE from 'three';

/** Adds a mesh of `geometry` to `parent` at (x, y, z) with the given scale and rotation; returns it. */
export function addPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
  rotationX = 0,
  rotationY = 0,
  rotationZ = 0,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(scaleX, scaleY, scaleZ);
  mesh.rotation.set(rotationX, rotationY, rotationZ);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
