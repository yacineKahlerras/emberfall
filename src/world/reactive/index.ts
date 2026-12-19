/**
 * The world answering back, in small ways:
 * - cut grass: a sword swing mows the grass it passes through, clippings flutter off, and now and then
 *   a coin or a heal orb was hiding in it. It grows back after about a minute (the mask lives in terrain).
 * - wading: in the lake shallows and the fen pools, feet kick up droplets, every step leaves a ring that
 *   spreads behind you, and pushing through deeper water raises a bow wave.
 * - footprints: boots and hooves press prints into mud, sand, snow and dirt paths; they fade over ~20 s.
 * Rings and prints are pooled instanced quads whose fade runs in the shader from a birth time: no per-frame
 * CPU work for them at all, one draw call each.
 */
export { strikeGrass } from './cut-grass';
export { waterRing } from './decals';
export { updateReactive } from './update';
export { reactiveDebug } from './debug';
