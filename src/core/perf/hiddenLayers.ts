// Hides top-level objects (from the camera, the shadow pass, or both) by switching their render layers,
// remembering why each one is hidden so several reasons can overlap.
import * as THREE from 'three';
import { camera, sun } from '../engine';

/**
 * Hidden objects are moved to this layer only, which the camera and the shadow pass don't see.
 * Objects that should not cast this frame swap layer 0 for NO_SHADOW_LAYER, which only the camera sees
 * (the shadow camera uses its own layers: 0 plus an unused marker bit, see below). Nothing else in the
 * game uses layers, and `visible` / `castShadow` stay with whoever owns the object.
 */
const HIDDEN_LAYER = 31,
  NO_SHADOW_LAYER = 4,
  SHADOW_MARK_LAYER = 3;
camera.layers.enable(NO_SHADOW_LAYER);
sun.shadow.camera.layers.enable(SHADOW_MARK_LAYER); // a bit beyond 0 makes the shadow pass use these layers
/** Reasons an object is hidden (bit flags). */
export const CRYPT_BIT = 1,
  FAR_BIT = 2,
  NO_SHADOW_BIT = 4;
export const HIDE_BITS = CRYPT_BIT | FAR_BIT;
export const hidden = new Map<THREE.Object3D, number>(); // top-level object -> reasons
const savedMasks = new Map<THREE.Object3D, number>(); // every changed node -> its own layer mask
/** Objects never hidden (hideOutside's keepObjs). */
export const keep = new Set<THREE.Object3D>();

function applyMasks(object: THREE.Object3D, bits: number) {
  object.traverse((child) => {
    if ((child as THREE.Light).isLight) return;
    let savedMask = savedMasks.get(child);
    if (!bits) {
      if (savedMask !== undefined) {
        child.layers.mask = savedMask;
        savedMasks.delete(child);
      }
      return;
    }
    if (savedMask === undefined) savedMasks.set(child, (savedMask = child.layers.mask));
    child.layers.mask =
      bits & HIDE_BITS ? 1 << HIDDEN_LAYER : savedMask & 1 ? (savedMask & ~1) | (1 << NO_SHADOW_LAYER) : savedMask;
  });
}
export function setHidden(object: THREE.Object3D, bit: number, isOn: boolean) {
  const current = hidden.get(object) ?? 0,
    next = isOn ? current | bit : current & ~bit;
  if (next === current) return;
  if (next) hidden.set(object, next);
  else hidden.delete(object);
  applyMasks(object, next);
}
