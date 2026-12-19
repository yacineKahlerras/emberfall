// Geometry helpers the dog is modelled with: spheres, capsules, and placing a part.
import * as THREE from 'three';

export const sphere = (radius: number, widthSegments = 10, heightSegments = 8) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);
export const capsule = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 3, 8);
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
