// Scratch vectors reused by the horse's per-frame code, so it does not allocate every frame.
import * as THREE from 'three';

export const tempVector = new THREE.Vector3(),
  tempVector2 = new THREE.Vector3();
