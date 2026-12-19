// Wayshrines: praying heals, blesses the blade, refills flasks, resets enemy camps, and unlocks fast travel.
import * as THREE from 'three';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { staticBox } from '../../core/physics';
import { sfx } from '../../core/audio';
import { fx, damageNumber, flashLight, glowSprite } from '../fx';
import { refillPotions, progress } from '../progress';
import { resetCamps } from '../../actors/enemies';
import { game } from '../state';
import { heightAt } from '../../world/layout';
import { staticMerge } from '../../actors/merge';
import { interactables, type Interactable } from './registry';
import { everyFrame } from './frame-hooks';
import { interactHandlers } from './handlers';

/** Every shrine in the world: once found, you can travel between them from the map. */
export const shrines: { pos: THREE.Vector3; name: string; found: boolean }[] = [];

/** Standing stone shrine: restores health and empowers the blade for a while. */
export function buildShrine(x: number, z: number, name = 'Wayshrine') {
  shrines.push({ pos: new THREE.Vector3(x, heightAt(x, z), z), name, found: false });
  const y = heightAt(x, z);
  const { orb, halo } = buildShrineModel(x, y, z);
  staticBox(x, y + 1.5, z, 0.3, 1.5, 0.3);
  let cooldown = 0;
  const interactable: Interactable = {
    pos: new THREE.Vector3(x, y, z),
    radius: 2.6,
    label: 'Pray at the shrine',
    enabled: true,
    use() {
      interactable.enabled = false;
      cooldown = 45;
      prayAtShrine(x, y, z);
      interactHandlers.onShrine?.(interactable.pos);
    },
  };
  interactables.push(interactable);
  everyFrame((t, dt) => {
    if (cooldown > 0 && (cooldown -= dt) <= 0) interactable.enabled = true;
    orb.position.y = 3.6 + Math.sin(t * 1.5) * 0.15;
    orb.rotation.y = t;
    halo.position.y = orb.position.y;
    halo.material.opacity = interactable.enabled ? 0.8 + Math.sin(t * 2) * 0.2 : 0.2;
  });
}

/** The stone pillar with its glowing runes, the ring of stones and the floating orb; added to the scene. */
function buildShrineModel(x: number, y: number, z: number) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.9, flatShading: true });
  const rune = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.6, 4), toneMapped: false });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 8), stone);
  base.position.y = 0.15;
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 0.4), stone);
  pillar.position.y = 1.5;
  pillar.rotation.y = 0.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.5, 4), stone);
  cap.position.y = 2.95;
  cap.rotation.y = Math.PI / 4 + 0.2;
  group.add(base, pillar, cap);
  for (let i = 0; i < 4; i++) {
    const runeMark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.02), rune);
    runeMark.position.set(
      Math.sin(0.2) * 0.21 + (i % 2 ? 0.1 : -0.1) * Math.cos(0.2),
      1.0 + i * 0.4,
      Math.cos(0.2) * 0.21,
    );
    runeMark.rotation.y = 0.2;
    runeMark.rotation.z = i % 2 ? 0.4 : -0.4;
    group.add(runeMark);
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const ringStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), stone);
    ringStone.position.set(Math.cos(angle) * 1.9, 0.15, Math.sin(angle) * 1.9);
    group.add(ringStone);
  }
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), rune);
  orb.position.y = 3.6;
  const halo = glowSprite(new THREE.Color(0.4, 0.9, 1.6), 3);
  halo.position.y = 3.6;
  group.add(orb, halo);
  group.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && (object as THREE.Mesh).material === stone)
      object.castShadow = object.receiveShadow = true;
  });
  staticMerge(group, { keep: (mesh) => mesh === orb }); // stones in one mesh, runes in another
  scene.add(group);
  cullable(group);
  return { orb, halo };
}

/** The blessing itself: full health, light and sparks, a refilled flask, a blessed blade. */
function prayAtShrine(x: number, y: number, z: number) {
  sfx.heal();
  game.player.heal(999);
  fx.heal(game.player.position);
  flashLight(new THREE.Vector3(x, y + 3, z), new THREE.Color(0.5, 0.9, 1.6), 20, 1);
  fx.burst(new THREE.Vector3(x, y + 3.6, z), new THREE.Color(1.2, 2.6, 4), 50, 5, 0.1, -1);
  damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'Blessed', 'heal');
  if (progress.potions < progress.maxPotions)
    damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.9, 0)), 'Flask refilled', 'heal');
  refillPotions();
  game.player.bless(30);
  // resting here stirs the fallen: camps refill while you're away
  resetCamps();
}
