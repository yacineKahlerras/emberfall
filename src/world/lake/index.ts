import * as THREE from 'three';
import { lakeUniforms } from './uniforms';
import { buildLakeSurface } from './surface';
import { buildFish, updateLeapingFish } from './fish';

/**
 * Mirrormere's water. A standard material (so it keeps the sky reflection, sun highlight, shadows and fog)
 * with a patched surface:
 * - wind ripples: small waves running downwind, stronger in a gust, in the normal only (cheap, no vertices)
 * - depth from the baked ground map: clear sandy shallows, deep blue middle
 * - foam: a lacy line hugging the shore and soft bands lapping in towards it
 * - sparkle: sun glitter where the ripples tilt towards the sun
 * - rain: expanding rings all over the surface while it rains
 * - fish: now and then one leaps out of the deep water, with a splash and a spreading ring
 *
 * Files: uniforms (shared shader inputs), surface + surface-shader (the water), fish (the leaps).
 */

export { lakeJumpSoon } from './fish';

/** The baked ground height map, so the shader knows how deep the water is. */
export function lakeGround(texture: THREE.Texture) {
  lakeUniforms.uLakeGround.value = texture;
}

export function buildLake() {
  buildLakeSurface();
  buildFish();
}

export function updateLake(dt: number, player: THREE.Vector3, rain: number) {
  lakeUniforms.uLakeRain.value = rain;
  updateLeapingFish(dt, player);
}
