/**
 * Fishing: wooden jetties on Mirrormere, a flat rock on its north bank and a rickety jetty in Gloamfen.
 * E at a spot: the knight stows sword and shield, takes out a rod and casts. The bobber bobs and nibbles;
 * when it plunges, strike (click / E) within a moment, then reel: hold the mouse to pull the fish in,
 * easing off whenever the line's tension runs into the red. Fish sell at the merchant (sellCatch).
 */

export { FISH } from './fish-data';
export { fishingRecord as fishing, sellCatch, fishingSave, fishingLoad } from './catch-log';
export { buildFishing } from './places';
export { updateFishing } from './update';
export { isFishing } from './session';
