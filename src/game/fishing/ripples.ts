// Expanding rings on the water: a small pool of ring meshes, spawned on casts, nibbles and splashes.
import * as THREE from 'three';
import { WATER_LEVEL } from './state';
import { fishGroup } from './line';

interface Ripple {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  size: number;
  strength: number;
}
export const ripples: Ripple[] = [];
const rippleRingGeometry = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
for (let i = 0; i < 7; i++) {
  const material = new THREE.MeshBasicMaterial({ color: 0xe8f4f8, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(rippleRingGeometry, material);
  mesh.visible = false;
  mesh.renderOrder = 4;
  fishGroup.add(mesh);
  ripples.push({ mesh, material, age: 1, life: 1, size: 1, strength: 0 });
}
let nextRippleIndex = 0;
export function spawnRipple(x: number, z: number, size = 0.9, life = 1.6, strength = 0.55) {
  const rip = ripples[nextRippleIndex];
  nextRippleIndex = (nextRippleIndex + 1) % ripples.length;
  rip.mesh.position.set(x, WATER_LEVEL + 0.015, z);
  rip.age = 0;
  rip.life = life;
  rip.size = size;
  rip.strength = strength;
  rip.mesh.visible = true;
}

/** Grow and fade every live ripple. */
export function updateRipples(dt: number) {
  for (const rip of ripples) {
    if (!rip.mesh.visible) continue;
    rip.age += dt;
    const progress = rip.age / rip.life;
    if (progress >= 1) {
      rip.mesh.visible = false;
      continue;
    }
    rip.mesh.scale.setScalar(0.06 + rip.size * (1 - (1 - progress) * (1 - progress)));
    rip.material.opacity = rip.strength * (1 - progress) * Math.min(1, progress * 8);
  }
}
