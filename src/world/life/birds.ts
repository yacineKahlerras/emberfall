/** Songbirds per frame: flocks near the player wake up, get startled into the air, fly, land and peck. */
import * as THREE from 'three';
import { game } from '../../game/state';
import { horse } from '../../actors/horse';
import { BIRDS_PER_FLOCK, HIDDEN_MATRIX, flocks, type Flock } from './bird-flocks';
import { birdMesh, birdFlapAttribute } from './bird-mesh';
import { findPerches } from './bird-perches';
import { takeOffFlock, flyBird, peckAndHop, type BirdPose } from './bird-flight';

let arePerchesFound = false;
const birdMatrix = new THREE.Matrix4(),
  birdRotation = new THREE.Quaternion(),
  birdPosition = new THREE.Vector3(),
  BIRD_SCALE = new THREE.Vector3(1, 1, 1),
  birdEuler = new THREE.Euler();
const threatPosition = new THREE.Vector3();

const pose: BirdPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, flap: 0 };

/** Startled by someone walking up close, from further off when running or riding (and sometimes just because). */
function startleFlockIfThreatened(
  flock: Flock,
  dt: number,
  player: THREE.Vector3,
  speed: number,
  horsePos: THREE.Vector3 | undefined,
) {
  // startled by someone walking up close, from further off when running or riding
  const scareDistance = speed > 4.5 ? 11 : 6;
  let isStartled = false;
  for (const bird of flock.birds) {
    if (Math.hypot(bird.x - player.x, bird.z - player.z) < scareDistance && Math.abs(bird.y - player.y) < 6) {
      isStartled = true;
      threatPosition.copy(player);
      break;
    }
    if (horsePos && Math.hypot(bird.x - horsePos.x, bird.z - horsePos.z) < 7 && Math.abs(bird.y - horsePos.y) < 6) {
      isStartled = true;
      threatPosition.copy(horsePos);
      break;
    }
  }
  if (!isStartled && Math.random() < dt / 40) {
    isStartled = true;
    threatPosition.set(flock.birds[0].x + 3, 0, flock.birds[0].z);
  } // and sometimes just because
  if (isStartled) takeOffFlock(flock, threatPosition);
}

/** Move each bird of a flock (flying or perched) and write its instance matrix and wing flap. */
function poseFlock(flock: Flock, dt: number, mesh: THREE.InstancedMesh, flapAttribute: THREE.InstancedBufferAttribute) {
  for (let k = 0; k < BIRDS_PER_FLOCK; k++) {
    const bird = flock.birds[k];
    pose.x = bird.x;
    pose.y = bird.y;
    pose.z = bird.z;
    pose.yaw = bird.yaw;
    pose.pitch = 0;
    pose.flap = 0;
    if (bird.flying > 0) flyBird(bird, pose, dt);
    else peckAndHop(bird, pose, dt);
    flapAttribute.setX(flock.firstInstance + k, pose.flap);
    birdEuler.set(pose.pitch, pose.yaw, 0, 'YXZ');
    birdRotation.setFromEuler(birdEuler);
    birdMatrix.compose(birdPosition.set(pose.x, pose.y, pose.z), birdRotation, BIRD_SCALE);
    mesh.setMatrixAt(flock.firstInstance + k, birdMatrix);
  }
}

export function updateBirds(dt: number, player: THREE.Vector3) {
  if (!birdMesh || !birdFlapAttribute) return;
  if (!arePerchesFound) {
    arePerchesFound = true;
    findPerches();
  }
  const playerVelocity = game.player?.velocity;
  const speed = playerVelocity ? Math.hypot(playerVelocity.x, playerVelocity.z) : 0;
  const horsePos = horse?.position;
  let isDirty = false;
  for (const flock of flocks) {
    const isNear =
      Math.abs(flock.centerX - player.x) < flock.radius + 70 && Math.abs(flock.centerZ - player.z) < flock.radius + 70;
    if (!isNear) {
      if (flock.isActive) {
        for (let k = 0; k < BIRDS_PER_FLOCK; k++) birdMesh.setMatrixAt(flock.firstInstance + k, HIDDEN_MATRIX);
        isDirty = true;
        flock.isActive = false;
      }
      continue;
    }
    flock.isActive = true;
    isDirty = true;
    flock.calmTimer -= dt;
    const isFlying = flock.birds[0].flying > 0;
    if (!isFlying && flock.calmTimer <= 0) startleFlockIfThreatened(flock, dt, player, speed, horsePos);
    poseFlock(flock, dt, birdMesh, birdFlapAttribute);
  }
  if (isDirty) {
    birdMesh.instanceMatrix.needsUpdate = true;
    birdFlapAttribute.needsUpdate = true;
  }
}
