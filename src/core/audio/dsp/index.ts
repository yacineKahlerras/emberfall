// Pure sample synthesis: no WebAudio, no DOM. Every function renders into plain Float32Arrays so the
// same recipes can be rendered once into cached AudioBuffers in the game and checked numerically in node.
// Recipes are physically flavoured: modal resonators for metal, wood, bone and bells, Karplus-Strong for
// plucked strings, additive partials with inharmonicity for the piano, filtered noise for foley.
// This file is the front door: each group of recipes lives in its own file next to it.
export type { Mono, Stereo, Surface, Material } from './types';
export { mtof, rng, peakOf, rmsOf, normalize, fadeEdges } from './util';
export { Biquad } from './biquad';
export { white, pink, brown, loopable, noiseLoop } from './noise';
export { type Mode, addModes } from './resonators';
export { impulseResponse } from './reverb';
export { footstep } from './footsteps';
export { whoosh, impact, ring, coin, creak } from './foley';
export { voiced, grunt, bark, howl, roar, neigh, caw, snort, gulp, wingFlaps, whinny } from './voices';
export { boom, slam, fireWhoosh, ash, fireCrackle, fireLoop, thunderCrack } from './elemental';
export { piano, pluck, bell, tink } from './instruments';
export { drum } from './drums';
export { murmur, crickets } from './ambienceBeds';
export { pottery, splinter, debrisTick, grassSwish } from './breakables';
export { wade, rushLoop, swimStroke, plunge } from './water';
export { ledgeGrab, effort } from './climbing';
