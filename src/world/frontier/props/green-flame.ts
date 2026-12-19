// Ghostly green flames (the Old Watch braziers) and their per-frame flicker.
import * as THREE from 'three';
import { hdrColor } from '../../../core/batch';
import { scene } from '../../../core/engine';
import { cullable } from '../../../core/cull';
import { rng } from '../../../core/math';

// ---------- Ghostly green flames (the Old Watch) ----------
type GreenFlame = { mesh: THREE.Object3D; light: THREE.PointLight | null; seed: number; base: number };
const greenFlames: GreenFlame[] = [];
let outerFlameMaterial: THREE.MeshBasicMaterial | null = null,
  innerFlameMaterial: THREE.MeshBasicMaterial | null = null;
export function greenFlame(x: number, y: number, z: number, withLight: boolean, size = 1) {
  outerFlameMaterial ??= new THREE.MeshBasicMaterial({ color: hdrColor(0x46e07a, 3.2), toneMapped: false });
  innerFlameMaterial ??= new THREE.MeshBasicMaterial({ color: hdrColor(0xc8ffd8, 4.5), toneMapped: false });
  const group = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.17 * size, 0.6 * size, 6), outerFlameMaterial);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.34 * size, 6), innerFlameMaterial);
  outer.position.y = 0.3 * size;
  inner.position.y = 0.18 * size;
  for (let i = 0; i < 3; i++) {
    const tongue = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.32 * size, 5), outerFlameMaterial);
    const angle = (i / 3) * Math.PI * 2;
    tongue.position.set(Math.cos(angle) * 0.12 * size, 0.16 * size, Math.sin(angle) * 0.12 * size);
    group.add(tongue);
  }
  group.add(outer, inner);
  group.position.set(x, y, z);
  scene.add(group);
  cullable(group, 95);
  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight(0x5cff8e, 0, 15 * size, 1.6);
    light.position.set(x, y + 0.6, z);
    scene.add(light);
  }
  greenFlames.push({ mesh: group, light, seed: rng() * 100, base: 9 * size });
}

export function updateGreenFlames(dt: number, time: number) {
  void dt;
  for (const flame of greenFlames) {
    const flicker = 0.8 + Math.sin(time * 11 + flame.seed) * 0.12 + Math.sin(time * 6.1 + flame.seed * 2) * 0.1;
    flame.mesh.scale.set(1 + Math.sin(time * 5 + flame.seed) * 0.08, flicker * 1.1, 1);
    flame.mesh.rotation.y = time * 1.5 + flame.seed;
    if (flame.light) flame.light.intensity = flame.base * flicker;
  }
}
