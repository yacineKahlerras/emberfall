/**
 * Landmarks and wayside vignettes: the "gravity" of the valley.
 *
 * Five tall silhouettes fill the empty stretches between the regions, each readable from 150 m and each
 * with a small reward for walking over: the Emberheart (a vast dead tree with a live ember in its hollow),
 * Kingsfall (a giant's sword in a cracked hillock, an old battlefield around it), the Broken Aqueduct
 * (climb the fallen span to the satchel on top), the Sellsword's Tower (a leaning ruin with a lit camp) and
 * the Lone Oak (a windswept tree on the hill above the keep road, a picnic under it).
 *
 * Seven small scenes along the roads tell what happened there without a word: a cart that lost a wheel, a
 * camp the dead overran, a roadside shrine, a felled tree with the saw still in it, a scarecrow guarding a
 * field nobody reaps, a knight's cairn on the moor.
 *
 * Everything is merged into the shared batch (or one stone batch), so the whole lot costs a few draw calls.
 * Uses its own seeded RNG, never the shared one, so the rest of the seeded world does not shift.
 * Call buildLandmarks() after buildSecrets() and before buildNature() (trees keep clear of the spots).
 */
import { buildAqueduct } from './aqueduct';
import { buildBrokenCart } from './broken-cart';
import { buildCollapsedCamp } from './collapsed-camp';
import { buildEmberheart } from './emberheart';
import { buildFallenTree } from './fallen-tree';
import { buildKingsfall } from './kingsfall';
import { beginStoneBatch, landmarkAnimations, stoneBatch } from './kit';
import { buildKnightsGrave } from './knights-grave';
import { buildLoneOak } from './lone-oak';
import { buildRoadsideShrine } from './roadside-shrine';
import { buildScarecrowField } from './scarecrow-field';
import { buildSellswordsTower } from './tower';

export { LANDMARKS } from './places';

let animationClock = 0;

/** Call after buildSecrets() and before buildNature() and buildGrass() (and before batch.build()). */
export function buildLandmarks() {
  beginStoneBatch();
  buildEmberheart();
  buildKingsfall();
  buildAqueduct();
  buildSellswordsTower();
  buildLoneOak();
  buildBrokenCart();
  buildCollapsedCamp();
  buildRoadsideShrine();
  buildFallenTree();
  buildScarecrowField();
  buildKnightsGrave();
  stoneBatch.build();
}

export function updateLandmarks(dt: number) {
  animationClock += dt;
  for (const animate of landmarkAnimations) animate(animationClock);
}
