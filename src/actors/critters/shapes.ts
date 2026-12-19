// Geometry helpers the animals are modelled with: placing a part, spheres and capsules.
import * as THREE from 'three';

export function addPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
  rotationX = 0,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(scaleX, scaleY, scaleZ);
  mesh.rotation.x = rotationX;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
export const sphere = (radius: number) => new THREE.SphereGeometry(radius, 12, 10);
export const capsule = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 3, 8);
