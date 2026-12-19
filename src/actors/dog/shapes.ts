// Geometry helpers the dog is modelled with: spheres and capsules.
import * as THREE from 'three';

export const sphere = (radius: number, widthSegments = 10, heightSegments = 8) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);
export const capsule = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 3, 8);
