// Pooled tumbling pieces (planks, staves, potsherds, and grass clippings) in one InstancedMesh: they fly,
// bounce, come to rest lying flat, then sink away.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { sfx3d } from '../../core/audio';
import { heightAt } from '../../world/layout';
import { effectRandom, randomBetween } from './random';
import { HIDDEN_MATRIX } from './types';

// ---------- pieces: pooled tumbling shards (also grass clippings) ----------
const MAX_SHARDS = 360;
interface Shard {
  isActive: boolean;
  x: number;
  y: number;
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  life: number;
  max: number;
  gravity: number;
  drag: number;
  flutter: number;
  isResting: boolean;
  flutterPhase: number;
  landingSound: number; // landing sound: 0 none, 1 wood, 2 clay
}
const shards: Shard[] = Array.from({ length: MAX_SHARDS }, () => ({
  isActive: false,
  x: 0,
  y: 0,
  z: 0,
  velocityX: 0,
  velocityY: 0,
  velocityZ: 0,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  spinX: 0,
  spinY: 0,
  spinZ: 0,
  sizeX: 1,
  sizeY: 1,
  sizeZ: 1,
  life: 0,
  max: 1,
  gravity: 20,
  drag: 0.3,
  flutter: 0,
  isResting: false,
  flutterPhase: 0,
  landingSound: 0,
}));
let shardMesh: THREE.InstancedMesh | null = null,
  nextShard = 0,
  liveShards = 0;
/** What the next shards sound like when they land (set around a smash). */
let shardLandingSound = 0;
/** Set what the next shards sound like when they land: 0 none, 1 wood, 2 clay. */
export function setShardLandingSound(sound: number) {
  shardLandingSound = sound;
}
const white = new THREE.Color();
const matrix = new THREE.Matrix4(),
  rotation = new THREE.Quaternion(),
  scale = new THREE.Vector3(),
  position = new THREE.Vector3(),
  euler = new THREE.Euler(),
  soundAt = new THREE.Vector3();

function ensureShards() {
  if (shardMesh) return shardMesh;
  shardMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85, side: THREE.DoubleSide }),
    MAX_SHARDS,
  );
  shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < MAX_SHARDS; i++) {
    shardMesh.setMatrixAt(i, HIDDEN_MATRIX);
    shardMesh.setColorAt(i, white.setRGB(1, 1, 1));
  }
  shardMesh.frustumCulled = false;
  shardMesh.castShadow = true;
  scene.add(shardMesh);
  return shardMesh;
}

/**
 * Throw one piece. Size (sizeX, sizeY, sizeZ): keep the thinnest side in sizeZ, so it comes to rest lying flat.
 * flutter > 0: light things (grass) that drift and see-saw instead of tumbling.
 */
export function throwShard(
  x: number,
  y: number,
  z: number,
  velocityX: number,
  velocityY: number,
  velocityZ: number,
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  color: THREE.Color,
  life = 5,
  gravity = 20,
  drag = 0.3,
  flutter = 0,
) {
  const mesh = ensureShards();
  const i = nextShard;
  nextShard = (nextShard + 1) % MAX_SHARDS;
  const piece = shards[i];
  if (!piece.isActive) liveShards++;
  Object.assign(piece, {
    isActive: true,
    x,
    y,
    z,
    velocityX,
    velocityY,
    velocityZ,
    sizeX,
    sizeY,
    sizeZ,
    life,
    max: life,
    gravity,
    drag,
    flutter,
    isResting: false,
    flutterPhase: effectRandom() * 6.28,
    landingSound: flutter > 0 ? 0 : shardLandingSound,
  });
  piece.rotX = effectRandom() * 6.28;
  piece.rotY = effectRandom() * 6.28;
  piece.rotZ = effectRandom() * 6.28;
  const spin = flutter > 0 ? 4 : 14;
  piece.spinX = randomBetween(-spin, spin);
  piece.spinY = randomBetween(-spin, spin);
  piece.spinZ = randomBetween(-spin, spin);
  mesh.setColorAt(i, color);
  mesh.instanceColor!.needsUpdate = true;
}

const nearestQuarter = (angle: number, odd: boolean) => {
  // nearest angle of the form k*PI (odd=false) or PI/2 + k*PI (odd=true)
  const offset = odd ? Math.PI / 2 : 0;
  return Math.round((angle - offset) / Math.PI) * Math.PI + offset;
};

export function updateShards(dt: number) {
  if (!shardMesh || liveShards === 0) return;
  const mesh = shardMesh;
  for (let i = 0; i < MAX_SHARDS; i++) {
    const piece = shards[i];
    if (!piece.isActive) continue;
    piece.life -= dt;
    if (piece.life <= 0) {
      piece.isActive = false;
      liveShards--;
      mesh.setMatrixAt(i, HIDDEN_MATRIX);
      continue;
    }
    const groundY = heightAt(piece.x, piece.z);
    if (!piece.isResting) {
      piece.velocityY -= piece.gravity * dt;
      const dragFactor = Math.max(0, 1 - piece.drag * dt);
      piece.velocityX *= dragFactor;
      piece.velocityY *= piece.flutter > 0 ? dragFactor : 1;
      piece.velocityZ *= dragFactor;
      if (piece.flutter > 0) {
        // see-saw down like a leaf
        piece.flutterPhase += dt * 7;
        piece.velocityX += Math.cos(piece.flutterPhase) * piece.flutter * dt * 6;
        piece.velocityZ += Math.sin(piece.flutterPhase * 0.7) * piece.flutter * dt * 6;
      }
      piece.x += piece.velocityX * dt;
      piece.y += piece.velocityY * dt;
      piece.z += piece.velocityZ * dt;
      piece.rotX += piece.spinX * dt;
      piece.rotY += piece.spinY * dt;
      piece.rotZ += piece.spinZ * dt;
      const floor = groundY + piece.sizeZ * 0.5;
      if (piece.y < floor) {
        piece.y = floor;
        if (piece.velocityY < -2.2 && piece.flutter === 0) {
          // now and then a piece is heard landing: rare, quiet, only the first hard bounce
          if (piece.landingSound && piece.velocityY < -4 && effectRandom() < 0.08) {
            soundAt.set(piece.x, piece.y, piece.z);
            sfx3d('debris', soundAt, piece.landingSound === 2);
          }
          piece.landingSound = 0;
          piece.velocityY *= -0.32;
          piece.velocityX *= 0.55;
          piece.velocityZ *= 0.55;
          piece.spinX *= 0.5;
          piece.spinY *= 0.5;
          piece.spinZ *= 0.5;
        } else {
          piece.isResting = true;
          piece.velocityX = piece.velocityY = piece.velocityZ = 0;
        }
      }
    } else {
      // settle flat: the thin local z axis turns to point up (Euler XYZ: rx = +-PI/2, ry = 0 or PI)
      const settle = Math.min(1, dt * 10);
      piece.rotX += (nearestQuarter(piece.rotX, true) - piece.rotX) * settle;
      piece.rotY += (nearestQuarter(piece.rotY, false) - piece.rotY) * settle;
      piece.y += (groundY + piece.sizeZ * 0.5 - piece.y) * settle;
    }
    // the last second: sink into the ground and shrink
    const fade = Math.min(1, piece.life / Math.min(1.2, piece.max * 0.4));
    const sink = piece.isResting ? (1 - fade) * 0.12 : 0;
    euler.set(piece.rotX, piece.rotY, piece.rotZ);
    rotation.setFromEuler(euler);
    const shrink = piece.flutter > 0 ? fade : 0.35 + 0.65 * fade;
    mesh.setMatrixAt(
      i,
      matrix.compose(
        position.set(piece.x, piece.y - sink, piece.z),
        rotation,
        scale.set(piece.sizeX * shrink, piece.sizeY * shrink, piece.sizeZ * shrink),
      ),
    );
  }
  mesh.instanceMatrix.needsUpdate = true;
}
