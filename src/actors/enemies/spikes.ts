// Spikes that burst out of the ground (roots, stone spears, ice) and sink away again.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { fx } from '../../game/fx';
import { heightAt } from '../../world/layout';

/** Wooden spikes / stone spears that burst out of the ground. */
const spikeGeometry = new THREE.ConeGeometry(0.22, 1.8, 5).translate(0, 0.9, 0);
const spikeMaterials = {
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
/** Each eruption: a group of spikes and how long ago it burst out. */
const activeSpikes: { group: THREE.Group; age: number }[] = [];

export function eruptSpikes(at: THREE.Vector3, radius: number, kind: 'wood' | 'stone' | 'ice') {
  const group = new THREE.Group();
  const count = Math.round(5 + radius * 3);
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2,
      distance = Math.sqrt(rng()) * radius;
    const spike = new THREE.Mesh(spikeGeometry, spikeMaterials[kind]);
    const x = at.x + Math.cos(angle) * distance,
      z = at.z + Math.sin(angle) * distance;
    spike.position.set(x, heightAt(x, z) - 0.2, z);
    spike.rotation.set(range(-0.35, 0.35), rng() * 6, range(-0.35, 0.35));
    spike.scale.set(range(0.7, 1.3), range(0.6, 1.4) * (1 - (distance / radius) * 0.4), range(0.7, 1.3));
    spike.castShadow = true;
    group.add(spike);
  }
  group.scale.y = 0.01;
  scene.add(group);
  activeSpikes.push({ group, age: 0 });
  fx.debris(at, new THREE.Color(kind === 'wood' ? 0x5a4030 : kind === 'ice' ? 0xc8f0ff : 0x7c7770), 10, 7, 0.22);
  fx.dust(at, 10);
}

/** Spikes shoot up in 0.12 s, stand until 1.4 s, sink by 1.9 s and are removed. */
export function updateSpikes(dt: number) {
  for (let i = activeSpikes.length - 1; i >= 0; i--) {
    const eruption = activeSpikes[i];
    eruption.age += dt;
    const age = eruption.age;
    eruption.group.scale.y = age < 0.12 ? age / 0.12 : age < 1.4 ? 1 : Math.max(0.01, 1 - (age - 1.4) / 0.5);
    if (age > 1.9) {
      scene.remove(eruption.group);
      activeSpikes.splice(i, 1);
    }
  }
}
