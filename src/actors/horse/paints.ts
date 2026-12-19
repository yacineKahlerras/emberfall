// The paints the horse's parts are built with (bakePaint() turns them into vertex colours), and the strap material.
import * as THREE from 'three';

// These are the paints parts are built with; bake() turns them into vertex colours on a few shared materials.
const standardMaterial = (color: number, roughness = 0.75, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const horsePaints = {
  coat: standardMaterial(0x7c4527, 0.58),
  points: standardMaterial(0x1f1714, 0.66),
  hoof: standardMaterial(0x2d2622, 0.5),
  muzzle: standardMaterial(0x3e2c24, 0.6),
  blaze: standardMaterial(0xeee6d8, 0.7),
  dark: standardMaterial(0x0d0908, 0.22),
  leather: standardMaterial(0x5c3720, 0.55),
  tack: standardMaterial(0x2f1d13, 0.55),
  cloth: standardMaterial(0x2c4a8a, 0.85),
  wool: standardMaterial(0xd9cba3, 0.9),
  roll: standardMaterial(0x5f6046, 0.9),
  gold: standardMaterial(0xd4af37, 0.3, 0.85),
  steel: standardMaterial(0xb8c0c8, 0.3, 0.85),
  hair: standardMaterial(0x15100d, 0.7),
};
export const strapMaterial = new THREE.MeshStandardMaterial({
  color: 0x2f1d13,
  roughness: 0.6,
  side: THREE.DoubleSide,
});
