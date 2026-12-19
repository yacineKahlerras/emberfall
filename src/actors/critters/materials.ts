// The animals' shared materials (shared to keep them cheap).
import * as THREE from 'three';

// Shared materials keep animals cheap.
const makeMaterial = (color: number, roughness = 0.8) =>
  new THREE.MeshStandardMaterial({ color, roughness: roughness });
export const critterMaterials = {
  white: makeMaterial(0xf4f1ea),
  wool: makeMaterial(0xf1ece0, 1),
  dark: makeMaterial(0x2b2622),
  brown: makeMaterial(0x8a5a35),
  tan: makeMaterial(0xb58a5a),
  orange: makeMaterial(0xe8952c),
  red: makeMaterial(0xd2392b),
  pink: makeMaterial(0xe8a8a0),
  black: makeMaterial(0x1a1a1a, 0.4),
  deer: makeMaterial(0x9a6a40),
  cream: makeMaterial(0xeadcc0),
  grey: makeMaterial(0x55504a),
  beak: makeMaterial(0xf2b134),
  ginger: makeMaterial(0xd9822b),
  stripe: makeMaterial(0x9a5218),
  pigPink: makeMaterial(0xf0a8a0),
  pigDark: makeMaterial(0xc87870),
  goat: makeMaterial(0xe8e0d0),
  horn: makeMaterial(0x8a7a60),
  horse: makeMaterial(0x6a4028),
  mane: makeMaterial(0x2a1a10),
  saddle: makeMaterial(0x8e1f2b),
  fox: makeMaterial(0xd8692a),
  squirrel: makeMaterial(0xa8582a),
  squirrelBelly: makeMaterial(0xe8d0a8),
  rabbit: makeMaterial(0xb8a088),
  duckGreen: makeMaterial(0x2f7a4a, 0.4),
  duckBrown: makeMaterial(0x8a6a4a),
  pigeon: makeMaterial(0x8a8f9a),
  pigeonNeck: makeMaterial(0x4a7a7a, 0.4),
};
