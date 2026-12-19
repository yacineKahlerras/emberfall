// Geometry helpers the animals are modelled with: spheres and capsules.
import * as THREE from 'three';

export const sphere = (radius: number) => new THREE.SphereGeometry(radius, 12, 10);
export const capsule = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 3, 8);
