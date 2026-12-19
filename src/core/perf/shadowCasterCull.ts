// Skips the shadow pass for small objects whose shadow cannot reach the screen this frame
// (hooked into scene.onBeforeRender, so it uses this frame's camera).
import * as THREE from 'three';
import { camera, scene, sun } from '../engine';
import { HIDE_BITS, NO_SHADOW_BIT, hidden, keep, setHidden } from './hiddenLayers';
import { boundsCache } from './objectBounds';
import { SMALL_R, overworldHidden } from './overworldHiding';

/**
 * Shadow casters whose shadow cannot reach the screen: a small object's shadow is its bounding sphere
 * swept away from the sun down to the ground. If that volume is outside the camera frustum, the object
 * skips the shadow pass this frame. Runs right before the scene renders, with this frame's camera.
 */
const frustum = new THREE.Frustum(),
  viewProjection = new THREE.Matrix4(),
  shadowVolume = new THREE.Sphere(),
  boundsCenter = new THREE.Vector3();
let shadowSkipped = 0;
/** How many objects skipped the shadow pass last frame. */
export const shadowSkippedCount = () => shadowSkipped;
export const perfFlags = { shadowCull: true };
function cullShadowCasters() {
  if (!perfFlags.shadowCull) {
    if (shadowSkipped) for (const object of [...hidden.keys()]) setHidden(object, NO_SHADOW_BIT, false);
    shadowSkipped = 0;
    return;
  }
  if (overworldHidden() || !sun.castShadow) return;
  viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(viewProjection);
  const towardLight = sun.position.clone().sub(sun.target.position).normalize(); // toward the light
  const rise = Math.max(towardLight.y, 0.12);
  shadowSkipped = 0;
  for (const object of scene.children) {
    if (keep.has(object) || (object as THREE.Light).isLight) continue;
    const bounds = boundsCache.get(object);
    if (!bounds || bounds.isUnbounded || bounds.radius >= SMALL_R) continue;
    const bits = hidden.get(object) ?? 0;
    if (bits & HIDE_BITS) continue;
    boundsCenter.setFromMatrixPosition(bounds.anchor.matrixWorld).add(bounds.centerOffset);
    // shadow length: from the top of the sphere to the ground below, along the light
    const shadowLength = Math.min(60, (2 * bounds.radius + 1.5) / rise);
    shadowVolume.center.copy(boundsCenter).addScaledVector(towardLight, -shadowLength / 2);
    shadowVolume.radius = bounds.radius + shadowLength / 2 + 1.5;
    const isOffScreen = !frustum.intersectsSphere(shadowVolume);
    if (isOffScreen) shadowSkipped++;
    if (isOffScreen !== ((bits & NO_SHADOW_BIT) !== 0)) setHidden(object, NO_SHADOW_BIT, isOffScreen);
  }
}
const previousOnBeforeRender = scene.onBeforeRender.bind(scene);
scene.onBeforeRender = (...args) => {
  previousOnBeforeRender(...args);
  try {
    cullShadowCasters();
  } catch {
    /* never break a frame */
  }
};
