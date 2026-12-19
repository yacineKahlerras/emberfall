// Colour sets for the elements (fire, frost, venom, arcane) and the enemy-attack glint cues.
// Values above 1 are HDR: they glow through the bloom pass.
import * as THREE from 'three';

export const FIRE = [
  new THREE.Color(2.6, 1.3, 0.35),
  new THREE.Color(2.2, 0.75, 0.15),
  new THREE.Color(1.6, 0.4, 0.08),
  new THREE.Color(3, 2.1, 0.9),
];
export const FROST = [new THREE.Color(0.6, 1.3, 2.5), new THREE.Color(0.4, 0.8, 2), new THREE.Color(1.5, 2, 3)];
export const VENOM = [new THREE.Color(0.8, 2, 0.3), new THREE.Color(0.4, 1.3, 0.15), new THREE.Color(1.3, 2.5, 0.5)];
export const ARCANE = [new THREE.Color(1.6, 0.6, 2.5), new THREE.Color(1, 0.3, 2), new THREE.Color(2.2, 1.3, 3)];

export const GLINT_PARRY_COLOR = new THREE.Color(3.2, 2.6, 1.6);
export const GLINT_DANGER_COLOR = new THREE.Color(4, 0.5, 0.25);
