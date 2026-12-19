// The dog's shared materials: coat, cream, dark fur, nose, eyes, mouth, tongue and collar.
import * as THREE from 'three';

export const dogMaterials = {
  coat: new THREE.MeshStandardMaterial({ color: 0xcf8f4c, roughness: 0.9, flatShading: true }),
  light: new THREE.MeshStandardMaterial({ color: 0xf2d6a6, roughness: 0.95, flatShading: true }),
  dark: new THREE.MeshStandardMaterial({ color: 0x9a5f2c, roughness: 0.9, flatShading: true }),
  nose: new THREE.MeshStandardMaterial({ color: 0x1b1414, roughness: 0.35 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.15 }),
  shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  mouth: new THREE.MeshStandardMaterial({ color: 0x5a2a2a, roughness: 0.8 }),
  tongue: new THREE.MeshStandardMaterial({ color: 0xe8768a, roughness: 0.5 }),
  collar: new THREE.MeshStandardMaterial({ color: 0xb3302a, roughness: 0.6 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe2b448, metalness: 0.8, roughness: 0.3 }),
};
