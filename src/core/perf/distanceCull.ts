// Distance culling for chunked small props (flowers, ferns, pebbles...), with optional LOD bands.
import * as THREE from 'three';

interface DistanceCulled {
  object: THREE.Object3D;
  center: THREE.Vector3;
  radius: number;
  min: number;
  max: number;
}
export const far: DistanceCulled[] = [];
/**
 * Show `obj` only while the camera is between `min` and `max` metres from its bounds (nearest point).
 * For static objects only (the bounds are measured once). Owns obj.visible.
 */
export function distanceCull(obj: THREE.Object3D, max: number, min = 0) {
  obj.updateMatrixWorld(true);
  const sphere = new THREE.Sphere();
  const mesh = obj as THREE.Mesh;
  if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
    const instanced = mesh as THREE.InstancedMesh;
    if (!instanced.boundingSphere) instanced.computeBoundingSphere();
    sphere.copy(instanced.boundingSphere!).applyMatrix4(instanced.matrixWorld);
  } else new THREE.Box3().setFromObject(obj).getBoundingSphere(sphere);
  far.push({ object: obj, center: sphere.center.clone(), radius: sphere.radius, min, max });
}
export function updateFar(viewerPosition: THREE.Vector3) {
  for (const entry of far) {
    const distance = Math.max(0, entry.center.distanceTo(viewerPosition) - entry.radius);
    // the far edge decides the near band (so the two LOD bands of one chunk never both vanish)
    entry.object.visible = distance < entry.max && (entry.min <= 0 || distance >= entry.min);
  }
}
