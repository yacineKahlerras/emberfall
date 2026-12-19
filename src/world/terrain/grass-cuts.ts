// Grass mown by sword swings: a small ring buffer of cut circles that the grass shader flattens to
// stubble and lets grow back.
import * as THREE from 'three';
import { timeUniform } from '../../core/engine';

/**
 * Cut grass: a ring buffer of recent sword cuts (xz centre, radius, time cut). Blades inside a cut collapse
 * to stubble at once and grow back after about a minute. 32 circles is plenty: a cut is a whole swing.
 */
export const MAX_GRASS_CUTS = 32;
export const grassCutUniforms = {
  uCuts: { value: Array.from({ length: MAX_GRASS_CUTS }, () => new THREE.Vector4(0, 0, 0, -1e4)) },
  uCutN: { value: 0 },
};
export const GRASS_REGROW = 60;
export const CUT_GONE = GRASS_REGROW + 20; // fully grown back
/** Mow a circle of grass at (x, z). */
export function cutGrass(x: number, z: number, r: number) {
  const cuts = grassCutUniforms.uCuts.value,
    time = timeUniform.value;
  let cutCount = grassCutUniforms.uCutN.value;
  if (cutCount >= MAX_GRASS_CUTS) {
    // full: drop the oldest
    for (let i = 1; i < MAX_GRASS_CUTS; i++) cuts[i - 1].copy(cuts[i]);
    cutCount = MAX_GRASS_CUTS - 1;
  }
  cuts[cutCount].set(x, z, r, time);
  grassCutUniforms.uCutN.value = cutCount + 1;
}
/** Forget cuts that have grown back, so the shader only loops over live ones. */
export function tidyCuts() {
  const cuts = grassCutUniforms.uCuts.value,
    time = timeUniform.value;
  let kept = 0;
  for (let i = 0; i < grassCutUniforms.uCutN.value; i++) if (time - cuts[i].w < CUT_GONE) cuts[kept++].copy(cuts[i]);
  grassCutUniforms.uCutN.value = kept;
}
/** True when (x, z) was mown recently (still stubble). */
export function grassCutAt(x: number, z: number) {
  const time = timeUniform.value;
  for (let i = 0; i < grassCutUniforms.uCutN.value; i++) {
    const cut = grassCutUniforms.uCuts.value[i];
    if (time - cut.w < GRASS_REGROW && (x - cut.x) ** 2 + (z - cut.y) ** 2 < cut.z * cut.z * 0.8) return true;
  }
  return false;
}
