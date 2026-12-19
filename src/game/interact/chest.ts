// Treasure chests: E opens one; it rattles, the lid flies up, coins and light spill out, and the reward drops.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { fx, flashLight } from '../fx';
import { game } from '../state';
import { heightAt } from '../../world/layout';
import { interactables, type Interactable } from './registry';
import { everyFrame } from './frame-hooks';
import { buildChestModel } from './chest-model';
import { createChestBeam } from './chest-beam';

const WOBBLE = 0.28; // a beat of anticipation: the chest rattles before the lid flies up

const easeOutBack = (progress: number) => {
  const overshoot = 2.2;
  return 1 + (overshoot + 1) * Math.pow(progress - 1, 3) + overshoot * Math.pow(progress - 1, 2);
};

/** One chest's parts and how far through opening it is. */
interface OpeningChest {
  x: number;
  y: number;
  z: number;
  reward: () => void;
  group: THREE.Group;
  lid: THREE.Group;
  glow: THREE.Sprite;
  lidOpenAmount: number; // 0 shut .. 1 fully open
  isOpening: boolean;
  age: number; // seconds since E was pressed
  hasPopped: boolean; // the lid has flown up and the reward is on its way
  beam: THREE.Mesh | null;
}

/** Treasure chest: the lid swings open, coins and light spill out, a reward drops. */
export function buildChest(x: number, z: number, rotY: number, reward: () => void, label = 'Open chest') {
  const y = heightAt(x, z);
  const { group, lid, glow } = buildChestModel(x, y, z, rotY);
  const opening: OpeningChest = {
    x,
    y,
    z,
    reward,
    group,
    lid,
    glow,
    lidOpenAmount: 0,
    isOpening: false,
    age: 0,
    hasPopped: false,
    beam: null,
  };
  const interactable: Interactable = {
    pos: new THREE.Vector3(x, y, z),
    radius: 2.2,
    label,
    enabled: true,
    use() {
      interactable.enabled = false;
      opening.isOpening = true;
      opening.age = 0;
      // the knight turns to face what they're opening
      const player = game.player;
      if (player) player.yaw = Math.atan2(x - player.position.x, z - player.position.z);
      sfx.pick();
    },
  };
  interactables.push(interactable);
  everyFrame((t, dt) => animateChest(opening, t, dt));
  return interactable;
}

function animateChest(chest: OpeningChest, t: number, dt: number) {
  if (!chest.isOpening) {
    chest.glow.visible = false;
    return;
  }
  chest.age += dt;
  if (chest.age < WOBBLE) {
    rattleChest(chest);
    return;
  }
  if (!chest.hasPopped) popChestOpen(chest);
  chest.lidOpenAmount = Math.min(1, chest.lidOpenAmount + dt * 3.2);
  chest.lid.rotation.x = -1.9 * easeOutBack(chest.lidOpenAmount);
  chest.glow.material.opacity = 0.6 + Math.sin(t * 3) * 0.2;
  if (chest.beam) fadeChestBeam(chest, dt);
}

/** The beat of anticipation before the lid flies up. */
function rattleChest(chest: OpeningChest) {
  const progress = chest.age / WOBBLE;
  chest.group.rotation.z = Math.sin(chest.age * 60) * 0.035 * (1 - progress * 0.5);
  chest.group.position.y = chest.y + Math.abs(Math.sin(chest.age * 30)) * 0.03;
}

/** The moment the lid flies up: a flash, a burst of sparks, the light beam, and the reward shortly after. */
function popChestOpen(chest: OpeningChest) {
  chest.hasPopped = true;
  chest.group.rotation.z = 0;
  chest.group.position.y = chest.y;
  chest.glow.visible = true;
  sfx.chest();
  const centre = new THREE.Vector3(chest.x, chest.y + 0.8, chest.z);
  flashLight(centre, new THREE.Color(1, 0.75, 0.3), 10, 0.8);
  fx.burst(centre, new THREE.Color(5, 3.6, 1), 40, 4, 0.08, 6);
  chest.beam = createChestBeam();
  chest.beam.position.y = 0.45;
  chest.group.add(chest.beam);
  setTimeout(chest.reward, 300);
}

/** The light beam swells, turns slowly and fades out over a couple of seconds. */
function fadeChestBeam(chest: OpeningChest, dt: number) {
  const beam = chest.beam!;
  const beamAge = chest.age - WOBBLE;
  const beamMaterial = beam.material as THREE.MeshBasicMaterial;
  beamMaterial.opacity = Math.min(1, beamAge * 4) * Math.max(0, 1 - beamAge / 2.2) * 0.5;
  beam.scale.set(1 + beamAge * 0.25, Math.min(1, beamAge * 3), 1 + beamAge * 0.25);
  beam.rotation.y += dt;
  if (beamAge > 2.2) {
    chest.group.remove(beam);
    beamMaterial.dispose();
    chest.beam = null;
  }
}
