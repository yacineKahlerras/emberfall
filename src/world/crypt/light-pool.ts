/** The barrow's light anchors (every flame registers one) and the small pool of real point lights that follows the nearest. */
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { addFlame } from '../structures';
import { random } from './kit';
import { LIGHT_POOL_SIZE } from './shared';
import { moteUniforms } from './motes';
import { aldric } from './spawns';

// ======================================================================
// Lights: a pool of 5 point lights that follow the flames nearest the player
// ======================================================================
export interface LightAnchor {
  position: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
  distance: number;
  seed: number;
  isCold: boolean;
}
export const lightAnchors: LightAnchor[] = [];
export const lightSlots: { light: THREE.PointLight; anchor: LightAnchor | null; weight: number }[] = [];
export function addLightAnchor(
  position: THREE.Vector3,
  color: number,
  intensity: number,
  distance = 11,
  isCold = false,
) {
  lightAnchors.push({
    position: position.clone(),
    color: new THREE.Color(color),
    intensity: intensity,
    distance,
    seed: random() * 100,
    isCold,
  });
}
/** A real, flickering flame (with embers) plus a light anchor. */
export function addFire(position: THREE.Vector3, size: number, intensity = 9, dist = 11) {
  addFlame(position.x, position.y, position.z, false, size);
  addLightAnchor(position.clone().setY(position.y + 0.4), 0xff9038, intensity, dist);
}

/** Create the pool's point lights (dark until a flame claims one). */
export function createLightPool() {
  for (let i = 0; i < LIGHT_POOL_SIZE; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 10, 1.6);
    scene.add(light);
    lightSlots.push({ light, anchor: null, weight: 0 });
  }
}

/** Outside the barrow: every pool light off and released. */
export function darkenLightPool() {
  for (const slot of lightSlots) {
    slot.light.intensity = 0;
    slot.anchor = null;
    slot.weight = 0;
  }
}

/** Per frame inside: the flames nearest the player get the real lights, fading in and out as they swap. */
export function updateLightPool(dt: number, time: number, playerPosition: THREE.Vector3) {
  // light pool: the flames nearest the player get the real lights, fading in and out as they swap
  const ranked = lightAnchors
    .map((anchor) => ({ anchor, distanceSquared: anchor.position.distanceToSquared(playerPosition) }))
    .sort((first, second) => first.distanceSquared - second.distanceSquared)
    .slice(0, LIGHT_POOL_SIZE)
    .map((entry) => entry.anchor);
  for (const slot of lightSlots)
    if (slot.anchor && !ranked.includes(slot.anchor)) {
      slot.weight -= dt * 4;
      if (slot.weight <= 0) {
        slot.anchor = null;
        slot.weight = 0;
      }
    }
  for (const anchor of ranked) {
    if (lightSlots.some((slot) => slot.anchor === anchor)) continue;
    const freeSlot = lightSlots.find((slot) => !slot.anchor);
    if (freeSlot) {
      freeSlot.anchor = anchor;
      freeSlot.weight = 0;
      freeSlot.light.position.copy(anchor.position);
      freeSlot.light.color.copy(anchor.color);
      freeSlot.light.distance = anchor.distance;
    }
  }
  lightSlots.forEach((slot, i) => {
    if (!slot.anchor) {
      slot.light.intensity = 0;
      moteUniforms.uLC.value[i].set(0, 0, 0);
      return;
    }
    if (ranked.includes(slot.anchor)) slot.weight = Math.min(1, slot.weight + dt * 3);
    const anchor = slot.anchor;
    const flicker = anchor.isCold
      ? 0.85 + Math.sin(time * 1.3 + anchor.seed) * 0.1 + Math.sin(time * 3.1 + anchor.seed) * 0.05
      : 0.82 +
        Math.sin(time * 13 + anchor.seed) * 0.07 +
        Math.sin(time * 7.3 + anchor.seed * 2) * 0.07 +
        Math.sin(time * 23 + anchor.seed * 3) * 0.04;
    const quietFactor = anchor.isCold && aldric && !aldric.alive && anchor.position.z < -480 ? 0.35 : 1;
    slot.light.intensity = anchor.intensity * flicker * slot.weight * quietFactor;
    slot.light.position.set(
      anchor.position.x + (anchor.isCold ? 0 : Math.sin(time * 9 + anchor.seed) * 0.04),
      anchor.position.y,
      anchor.position.z + (anchor.isCold ? 0 : Math.cos(time * 8 + anchor.seed) * 0.04),
    );
    moteUniforms.uLP.value[i].copy(slot.light.position);
    moteUniforms.uLC.value[i].set(anchor.color.r, anchor.color.g, anchor.color.b).multiplyScalar(slot.light.intensity);
  });
}
