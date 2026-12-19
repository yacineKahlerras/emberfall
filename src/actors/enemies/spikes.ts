// Spikes that burst out of the ground (roots, stone spears, ice) and sink away again.
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { fx } from '../../game/fx';
import { heightAt } from '../../world/layout';
import * as THREE from 'three';

/** Wooden spikes / stone spears that burst out of the ground. */
export const spikeGeometry = new THREE.ConeGeometry(0.22, 1.8, 5).translate(0, 0.9, 0);
export const spikeMaterials = {
  wood: new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.9, flatShading: true }),
  stone: new THREE.MeshStandardMaterial({ color: 0x7c7770, roughness: 0.95, flatShading: true }),
  ice: new THREE.MeshStandardMaterial({
    color: 0xa8e4ff,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
    emissive: 0x2a8ab0,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.88,
  }),
};
export const activeSpikes: { g: THREE.Group; t: number }[] = [];
export function eruptSpikes(at: THREE.Vector3, radius: number, kind: 'wood' | 'stone' | 'ice') {
  const g = new THREE.Group();
  const n = Math.round(5 + radius * 3);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2,
      d = Math.sqrt(rng()) * radius;
    const m = new THREE.Mesh(spikeGeometry, spikeMaterials[kind]);
    const x = at.x + Math.cos(a) * d,
      z = at.z + Math.sin(a) * d;
    m.position.set(x, heightAt(x, z) - 0.2, z);
    m.rotation.set(range(-0.35, 0.35), rng() * 6, range(-0.35, 0.35));
    m.scale.set(range(0.7, 1.3), range(0.6, 1.4) * (1 - (d / radius) * 0.4), range(0.7, 1.3));
    m.castShadow = true;
    g.add(m);
  }
  g.scale.y = 0.01;
  scene.add(g);
  activeSpikes.push({ g, t: 0 });
  fx.debris(at, new THREE.Color(kind === 'wood' ? 0x5a4030 : kind === 'ice' ? 0xc8f0ff : 0x7c7770), 10, 7, 0.22);
  fx.dust(at, 10);
}
export function updateSpikes(dt: number) {
  for (let i = activeSpikes.length - 1; i >= 0; i--) {
    const s = activeSpikes[i];
    s.t += dt;
    s.g.scale.y = s.t < 0.12 ? s.t / 0.12 : s.t < 1.4 ? 1 : Math.max(0.01, 1 - (s.t - 1.4) / 0.5);
    if (s.t > 1.9) {
      scene.remove(s.g);
      activeSpikes.splice(i, 1);
    }
  }
}
