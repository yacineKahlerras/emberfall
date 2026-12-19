// The key light (sun by day, moon by night) with its shadow map that follows the player, and the sky/ground fill light.
import * as THREE from 'three';
import { scene } from './renderer';
import { SKY_SUN_DIR } from './sky';

export const sun = new THREE.DirectionalLight(0xffc48a, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
/** Half the width of the square area around the player that receives sharp shadows, in metres. */
const SHADOW_AREA_HALF_SIZE = 45;
Object.assign(sun.shadow.camera, {
  left: -SHADOW_AREA_HALF_SIZE,
  right: SHADOW_AREA_HALF_SIZE,
  top: SHADOW_AREA_HALF_SIZE,
  bottom: -SHADOW_AREA_HALF_SIZE,
  near: 1,
  far: 260,
});
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
/** Direction toward the key light: the sun by day, the moon at night (written by atmosphere.ts, read live). */
export const KEY_LIGHT_DIR = SKY_SUN_DIR.clone();

export const hemisphereLight = new THREE.HemisphereLight(0xa8c8ff, 0x6a5238, 0.8);
scene.add(hemisphereLight);

const lightSpaceX = new THREE.Vector3(),
  lightSpaceY = new THREE.Vector3(),
  WORLD_UP = new THREE.Vector3(0, 1, 0);
/**
 * Keeps the shadow map centered on the player so shadows stay sharp. The center is snapped to the
 * shadow map's texel grid in light space (not world XZ), so edges don't shimmer while walking, and
 * stay put while the light direction drifts slowly with the time of day.
 */
export function followSun(target: THREE.Vector3) {
  const texel = (SHADOW_AREA_HALF_SIZE * 2) / sun.shadow.mapSize.x;
  // light-space basis, the same one the shadow camera's lookAt builds
  lightSpaceX.crossVectors(WORLD_UP, KEY_LIGHT_DIR).normalize();
  lightSpaceY.crossVectors(KEY_LIGHT_DIR, lightSpaceX);
  const snappedX = Math.round(target.dot(lightSpaceX) / texel) * texel;
  const snappedY = Math.round(target.dot(lightSpaceY) / texel) * texel;
  const alongLight = target.dot(KEY_LIGHT_DIR);
  sun.target.position
    .copy(lightSpaceX)
    .multiplyScalar(snappedX)
    .addScaledVector(lightSpaceY, snappedY)
    .addScaledVector(KEY_LIGHT_DIR, alongLight);
  sun.position.copy(sun.target.position).addScaledVector(KEY_LIGHT_DIR, 140);
}
