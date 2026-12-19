// Per frame: fade out the roof of the building the player stands in, and track whether they are indoors.
import type * as THREE from 'three';
import { damp } from '../../core/math';
import { sfx } from '../../core/audio';
import { interiors, indoor } from './registry';

/** Fade roofs of the building the player is in; report whether they are indoors. */
export function updateInteriors(dt: number, playerPosition: THREE.Vector3) {
  let inside = false;
  for (const interior of interiors) {
    const dx = playerPosition.x - interior.x,
      dz = playerPosition.z - interior.z;
    const cos = Math.cos(interior.rot),
      sin = Math.sin(interior.rot);
    const lx = dx * cos - dz * sin,
      lz = dx * sin + dz * cos;
    const isIn = Math.abs(lx) < interior.hw - 0.05 && Math.abs(lz) < interior.hd + 0.3 && playerPosition.y < 3;
    if (isIn) inside = true;
    const target = isIn ? 1 : 0;
    if (Math.abs(interior.roofFade - target) < 0.001) continue;
    interior.roofFade += (target - interior.roofFade) * damp(6, dt);
    if (Math.abs(interior.roofFade - target) < 0.01) interior.roofFade = target;
    for (const material of interior.roofMaterials) {
      const hidden = interior.roofFade >= 0.99;
      material.transparent = interior.roofFade > 0.001 && !hidden;
      material.opacity = 1 - interior.roofFade;
      material.depthWrite = interior.roofFade < 0.001;
      material.colorWrite = !hidden; // still casts its shadow, so the room stays shaded
    }
  }
  if (inside !== indoor.on) sfx.door(inside); // in through the door, or out again
  indoor.on = inside;
  indoor.blend += ((inside ? 1 : 0) - indoor.blend) * damp(4, dt);
}
