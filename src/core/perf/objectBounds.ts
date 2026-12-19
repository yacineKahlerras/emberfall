// Measures (once) and caches the bounding sphere of each top-level scene object, anchored to one of its drawn parts.
import * as THREE from 'three';

/**
 * Bounds of a top-level object, measured once: radius, and the sphere centre relative to one of its
 * drawn parts (`anchor`), so it follows the object even when only an inner group moves.
 */
export interface ObjectBounds {
  anchor: THREE.Object3D;
  /** sphere centre minus the anchor's world position */
  centerOffset: THREE.Vector3;
  /** sphere radius */
  radius: number;
  /** some part is not frustum-culled (GPU-moved particles...): its bounds mean nothing */
  isUnbounded: boolean;
}
export const boundsCache = new WeakMap<THREE.Object3D, ObjectBounds>();
const box = new THREE.Box3(),
  sphere = new THREE.Sphere(),
  anchorPosition = new THREE.Vector3();
export function objectBounds(object: THREE.Object3D): ObjectBounds | null {
  let bounds = boundsCache.get(object);
  if (bounds) {
    let ancestor: THREE.Object3D | null = bounds.anchor;
    while (ancestor && ancestor !== object) ancestor = ancestor.parent;
    if (ancestor) return bounds;
    boundsCache.delete(object); // its part was taken off (gear swap): measure again
  }
  let isUnbounded = false,
    anchor: THREE.Object3D | null = null;
  object.traverse((child) => {
    const drawable = child as THREE.Mesh;
    if (!(
      drawable.isMesh ||
      (drawable as unknown as THREE.Points).isPoints ||
      (drawable as unknown as THREE.Sprite).isSprite ||
      (drawable as unknown as THREE.Line).isLine
    ))
      return;
    anchor ??= child;
    if (!drawable.frustumCulled) isUnbounded = true;
  });
  if (!anchor) return null; // nothing to draw yet: measure again later
  object.updateMatrixWorld(true);
  box.setFromObject(object);
  if (box.isEmpty()) return null;
  box.getBoundingSphere(sphere);
  bounds = {
    anchor,
    centerOffset: sphere.center
      .clone()
      .sub(anchorPosition.setFromMatrixPosition((anchor as THREE.Object3D).matrixWorld)),
    radius: sphere.radius,
    isUnbounded,
  };
  boundsCache.set(object, bounds);
  return bounds;
}
