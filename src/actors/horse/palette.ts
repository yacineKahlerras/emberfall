// Bramble's coat colours and markings, as data.
import * as THREE from 'three';

// Bramble's colouring: a deep bay with a sooty topline, faint dapples over the barrel and quarters,
// black points to the knees and hocks, a white stocking (near hind), a sock (off hind) and a white
// coronet (off fore), a dark soft muzzle.
export const COAT_PALETTE = {
  bay: new THREE.Color(0x7b4126),
  sooty: new THREE.Color(0x45210f),
  light: new THREE.Color(0x9c5c32),
  belly: new THREE.Color(0x5a2f1b),
  black: new THREE.Color(0x1a1310),
  white: new THREE.Color(0xece4d6),
  muzzle: new THREE.Color(0x2c201b),
  nose: new THREE.Color(0x4a3a36),
  horn: new THREE.Color(0x8e7d64),
  hornDark: new THREE.Color(0x2c2522),
};
export const SOCK_HEIGHTS = [0, 0.14, 0.42, 0.24]; // LF, RF, LH, RH: white up to this height
/** Mane, forelock and tail hair: dark at the root, a warmer brown at the tips. */
export const HAIR_DARK = new THREE.Color(0x15100d),
  HAIR_TIP = new THREE.Color(0x3a2618);
