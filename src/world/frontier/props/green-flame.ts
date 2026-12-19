// Ghostly green flames (the Old Watch braziers) and their per-frame flicker.
import * as THREE from 'three';
import { hdr } from '../../../core/batch';
import { scene } from '../../../core/engine';
import { cullable } from '../../../core/cull';
import { rng } from '../../../core/math';

// ---------- Ghostly green flames (the Old Watch) ----------
type GFlame = { mesh: THREE.Object3D; light: THREE.PointLight | null; seed: number; base: number };
const gflames: GFlame[] = [];
let gOuter: THREE.MeshBasicMaterial | null = null,
  gInner: THREE.MeshBasicMaterial | null = null;
export function greenFlame(x: number, y: number, z: number, withLight: boolean, size = 1) {
  gOuter ??= new THREE.MeshBasicMaterial({ color: hdr(0x46e07a, 3.2), toneMapped: false });
  gInner ??= new THREE.MeshBasicMaterial({ color: hdr(0xc8ffd8, 4.5), toneMapped: false });
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.17 * size, 0.6 * size, 6), gOuter);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.34 * size, 6), gInner);
  outer.position.y = 0.3 * size;
  inner.position.y = 0.18 * size;
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.32 * size, 5), gOuter);
    const a = (i / 3) * Math.PI * 2;
    t.position.set(Math.cos(a) * 0.12 * size, 0.16 * size, Math.sin(a) * 0.12 * size);
    g.add(t);
  }
  g.add(outer, inner);
  g.position.set(x, y, z);
  scene.add(g);
  cullable(g, 95);
  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight(0x5cff8e, 0, 15 * size, 1.6);
    light.position.set(x, y + 0.6, z);
    scene.add(light);
  }
  gflames.push({ mesh: g, light, seed: rng() * 100, base: 9 * size });
}

export function updateGreenFlames(dt: number, t: number) {
  void dt;
  for (const f of gflames) {
    const k = 0.8 + Math.sin(t * 11 + f.seed) * 0.12 + Math.sin(t * 6.1 + f.seed * 2) * 0.1;
    f.mesh.scale.set(1 + Math.sin(t * 5 + f.seed) * 0.08, k * 1.1, 1);
    f.mesh.rotation.y = t * 1.5 + f.seed;
    if (f.light) f.light.intensity = f.base * k;
  }
}
