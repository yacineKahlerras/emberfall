// Flickering flames (torches, lamps, campfires) with optional point lights, and the list of fire spots
// that ember particles rise from.
import * as THREE from 'three';
import { cullable } from '../../core/cull';
import { batch, hdrColor } from '../../core/batch';
import { scene } from '../../core/engine';
import { rng } from '../../core/math';

// ---------- Flickering lights (torches, lamps, campfire) ----------
type Flame = { light: THREE.PointLight | null; mesh: THREE.Object3D; baseIntensity: number; seed: number };
const flames: Flame[] = [];
export const fireSpots: THREE.Vector3[] = []; // for ember particles
// every flame shares these two (nothing changes them per flame)
const outerFlameMaterial = new THREE.MeshBasicMaterial({ color: hdrColor(0xff7a1a, 4), toneMapped: false });
const innerFlameMaterial = new THREE.MeshBasicMaterial({ color: hdrColor(0xffe08a, 6), toneMapped: false });

export function addFlame(x: number, y: number, z: number, withLight: boolean, size = 1) {
  const group = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.16 * size, 0.5 * size, 6), outerFlameMaterial);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.3 * size, 6), innerFlameMaterial);
  outer.position.y = 0.25 * size;
  inner.position.y = 0.17 * size;
  group.add(outer, inner);
  group.position.set(x, y, z);
  scene.add(group);
  cullable(group, 95);
  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight(0xff9a40, 0, 16 * size, 1.6);
    light.position.set(x, y + 0.5, z);
    scene.add(light);
  }
  flames.push({ light, mesh: group, baseIntensity: 14 * size, seed: rng() * 100 });
  fireSpots.push(new THREE.Vector3(x, y + 0.4 * size, z));
}

export function updateFlames(time: number) {
  for (const f of flames) {
    const flicker = 0.8 + Math.sin(time * 13 + f.seed) * 0.1 + Math.sin(time * 7.3 + f.seed * 2) * 0.1;
    f.mesh.scale.set(1, flicker, 1);
    f.mesh.rotation.y = time * 2 + f.seed;
    if (f.light) f.light.intensity = f.baseIntensity * flicker;
  }
}

/** A wooden torch on an iron cup, burning at (x, y, z). */
export function torch(x: number, y: number, z: number, light: boolean) {
  batch.cyl(0.06, 0.08, 0.9, 5, 0x4a3426, x, y - 0.45, z);
  batch.cyl(0.14, 0.1, 0.15, 6, 0x2a2a2a, x, y, z);
  addFlame(x, y + 0.05, z, light);
}
