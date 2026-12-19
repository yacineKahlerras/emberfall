// Leaping fish: now and then one jumps out of the deep water, with a splash and a spreading ring.
import * as THREE from 'three';
import { scene, timeUniform } from '../../core/engine';
import { sfx } from '../../core/audio';
import { fx } from '../../game/fx';
import { LAKE } from '../layout';
import { lakeUniforms, WATER_Y, FISH_RING_SLOTS } from './uniforms';

let fish: THREE.Mesh | null = null;

/** One fish, reused for every leap. */
export function buildFish() {
  // one fish, reused for every leap
  const body = new THREE.SphereGeometry(0.12, 8, 6).scale(0.6, 0.7, 1.8);
  const tail = new THREE.ConeGeometry(0.1, 0.16, 4)
    .rotateX(-Math.PI / 2)
    .scale(0.25, 1, 1)
    .translate(0, 0, -0.27);
  const geometry = new THREE.BufferGeometry();
  const parts = [body, tail].map((part) => part.toNonIndexed());
  const positions = new Float32Array(parts.reduce((total, part) => total + part.attributes.position.array.length, 0));
  let offset = 0;
  for (const part of parts) {
    positions.set(part.attributes.position.array as Float32Array, offset);
    offset += part.attributes.position.array.length;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  fish = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x8a9aa0, roughness: 0.3, metalness: 0.6 }));
  fish.visible = false;
  scene.add(fish);
}

// ---------- leaping fish ----------
let secondsToNextLeap = 6,
  nextRingSlot = 0;
const leap = { isLeaping: false, time: 0, x: 0, z: 0, dirX: 0, dirZ: 0, size: 1 };
const splashPosition = new THREE.Vector3();

/** Testing: the next fish leaps right away. */
export function lakeJumpSoon() {
  secondsToNextLeap = 0;
}

/** Per frame: start a leap now and then while the player is near, and fly the fish through it. */
export function updateLeapingFish(dt: number, player: THREE.Vector3) {
  const time = timeUniform.value;
  const isPlayerNear = Math.hypot(player.x - LAKE.x, player.z - LAKE.z) < LAKE.r + 70;
  if (!fish) return;
  secondsToNextLeap -= dt;
  if (isPlayerNear && secondsToNextLeap <= 0 && !leap.isLeaping) {
    secondsToNextLeap = 5 + Math.random() * 9;
    const angle = Math.random() * Math.PI * 2,
      distance = Math.sqrt(Math.random()) * LAKE.r * 0.6;
    const heading = Math.random() * Math.PI * 2;
    Object.assign(leap, {
      isLeaping: true,
      time: 0,
      x: LAKE.x + Math.cos(angle) * distance,
      z: LAKE.z + Math.sin(angle) * distance,
      dirX: Math.cos(heading),
      dirZ: Math.sin(heading),
      size: 0.8 + Math.random() * 0.5,
    });
    addRing(leap.x, leap.z, time, leap.size * 0.7);
    splash(leap.x, leap.z, 5);
  }
  if (!leap.isLeaping) return;
  const AIR_TIME = 0.75; // seconds in the air
  leap.time += dt;
  const progress = leap.time / AIR_TIME;
  if (progress >= 1) {
    leap.isLeaping = false;
    fish.visible = false;
    const landX = leap.x + leap.dirX * 1.3 * leap.size,
      landZ = leap.z + leap.dirZ * 1.3 * leap.size;
    addRing(landX, landZ, time, leap.size);
    splash(landX, landZ, 9);
    if (Math.hypot(player.x - landX, player.z - landZ) < 30)
      (sfx as unknown as Record<string, (() => void) | undefined>).plop?.();
    return;
  }
  fish.visible = true;
  const size = leap.size;
  fish.scale.setScalar(size);
  fish.position.set(
    leap.x + leap.dirX * 1.3 * size * progress,
    WATER_Y - 0.15 + Math.sin(progress * Math.PI) * 0.85 * size,
    leap.z + leap.dirZ * 1.3 * size * progress,
  );
  // nose up on the way out, nose down on the way back in, tail flicking
  fish.rotation.set(0, Math.atan2(leap.dirX, leap.dirZ), 0);
  fish.rotateX(-(Math.cos(progress * Math.PI) * 1.1));
  fish.rotateY(Math.sin(leap.time * 40) * 0.25);
}

function addRing(x: number, z: number, startTime: number, size: number) {
  lakeUniforms.uJumps.value[nextRingSlot].set(x, z, startTime, size);
  nextRingSlot = (nextRingSlot + 1) % FISH_RING_SLOTS;
}
function splash(x: number, z: number, dropletCount: number) {
  for (let i = 0; i < dropletCount; i++) {
    const angle = Math.random() * Math.PI * 2,
      radius = Math.random() * 0.3;
    fx.splash(splashPosition.set(x + Math.cos(angle) * radius, WATER_Y + 0.05, z + Math.sin(angle) * radius));
  }
}
