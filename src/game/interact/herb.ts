// Pickable plants: moonleaf, berry bushes and glowcaps that heal a little and grow back.
import * as THREE from 'three';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { sfx } from '../../core/audio';
import { range, rng } from '../../core/math';
import { fx, glowSprite } from '../fx';
import { game } from '../state';
import { heightAt } from '../../world/layout';
import { staticMerge } from '../../actors/merge';
import { interactables, type Interactable } from './registry';
import { everyFrame } from './frame-hooks';

type HerbKind = 'herb' | 'berries' | 'mushroom';

/** [leaf or stem colour, fruit or cap colour] for each kind of plant. */
const HERB_COLORS: Record<HerbKind, number[]> = {
  herb: [0x5aa83a, 0xb8f0ff],
  berries: [0x3f7a2a, 0xd0304a],
  mushroom: [0xe8dcc0, 0x7ad0ff],
};

/** Glowing herb / berry bush that heals a little when picked, and grows back. */
export function buildHerb(x: number, z: number, kind: HerbKind) {
  const y = heightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const colors = HERB_COLORS[kind];
  const leafMat = new THREE.MeshStandardMaterial({ color: colors[0], roughness: 0.8 });
  const fruitMat = new THREE.MeshStandardMaterial({
    color: colors[1],
    roughness: 0.4,
    emissive: colors[1],
    emissiveIntensity: kind === 'berries' ? 0.25 : 0.9,
  });
  if (kind === 'mushroom') addMushrooms(group, leafMat, fruitMat);
  else addLeavesAndFruit(group, kind, leafMat, fruitMat);
  staticMerge(group); // leaves and fruit: one mesh
  const glow = glowSprite(new THREE.Color(colors[1]).multiplyScalar(0.5), 1.2);
  glow.position.y = 0.35;
  group.add(glow);
  scene.add(group);
  cullable(group);
  let regrowTimeLeft = 0;
  const interactable: Interactable = {
    pos: new THREE.Vector3(x, y, z),
    radius: 1.6,
    label: kind === 'herb' ? 'Pick moonleaf' : kind === 'berries' ? 'Pick berries' : 'Gather glowcaps',
    enabled: true,
    use() {
      interactable.enabled = false;
      group.visible = false;
      regrowTimeLeft = 60;
      sfx.pick();
      game.player.heal(kind === 'herb' ? 30 : 15);
      fx.burst(interactable.pos.clone().setY(y + 0.4), new THREE.Color(colors[1]).multiplyScalar(3), 16, 2.5, 0.07, -1);
    },
  };
  interactables.push(interactable);
  everyFrame((t, dt) => {
    if (regrowTimeLeft > 0 && (regrowTimeLeft -= dt) <= 0) {
      interactable.enabled = true;
      group.visible = true;
    }
    glow.material.opacity = 0.5 + Math.sin(t * 2 + x) * 0.3;
  });
}

/** A little cluster of four glowcaps. */
function addMushrooms(group: THREE.Group, stemMat: THREE.Material, capMat: THREE.Material) {
  for (let i = 0; i < 4; i++) {
    const scale = range(0.6, 1.2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * scale, 0.045 * scale, 0.22 * scale, 6), stemMat);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    const offsetX = range(-0.25, 0.25),
      offsetZ = range(-0.25, 0.25);
    stem.position.set(offsetX, 0.11 * scale, offsetZ);
    cap.position.set(offsetX, 0.2 * scale, offsetZ);
    group.add(stem, cap);
  }
}

/** A tuft of leaves with glowing fruit (moonleaf) or berries tucked in. */
function addLeavesAndFruit(group: THREE.Group, kind: HerbKind, leafMat: THREE.Material, fruitMat: THREE.Material) {
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.45, 4).translate(0, 0.22, 0), leafMat);
    leaf.rotation.set(range(-0.6, 0.6), rng() * 6, range(-0.6, 0.6));
    group.add(leaf);
  }
  for (let i = 0; i < (kind === 'berries' ? 9 : 4); i++) {
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(kind === 'berries' ? 0.045 : 0.06, 8, 6), fruitMat);
    fruit.position.set(range(-0.18, 0.18), range(0.2, 0.42), range(-0.18, 0.18));
    group.add(fruit);
  }
}
