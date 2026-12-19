import * as THREE from 'three';
import { camera } from '../core/engine';
import { RAPIER, world, blocksCamera } from '../core/physics';
import { input } from '../core/input';
import { angleDelta, clamp, damp, lerp, noise2 } from '../core/math';
import { feel } from './fx';
import { game } from './state';
import { dialogNpc } from './story';
import { LAKE, MARSH, MARSH_WATER, distanceToLake, heightAt } from '../world/layout';
import { indoor } from '../world/interiors';
import { lockOn, updateLock } from './lockon';
import { ride } from '../actors/horse';

/**
 * The third-person follow camera: mouse and lock-on steering, dialog and horseback framing, wall and
 * water avoidance, screen shake and field of view. photo.ts and rest.ts can take it over through the hooks below.
 */

const MOUSE_SENSITIVITY = 0.0024;

export const cameraState = {
  yaw: Math.PI,
  pitch: 0.28,
  zoom: 6.5,
  dist: 6.5,
  focus: new THREE.Vector3(),
  fov: 62,
  /** Base field of view (pause-menu slider); sprint, dialog and gallop offsets add to it. */
  baseFov: 62,
  t: 0,
  /** Accessibility (pause menu): swing gently back behind the player while moving and not steering the camera. */
  autoCentre: false,
};

/** ---- photo hook: while set, photo.ts drives the camera instead of the follow logic. */
export const camTakeover = { drive: null as ((dt: number) => void) | null };

/** ---- rest hook: a scripted shot (rest.ts), blended over the follow camera by w (0..1). */
export const camOverride = { weight: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };

const cameraRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

export function snapCamera() {
  const playerPos = game.player.position;
  cameraState.focus.set(playerPos.x, playerPos.y + 1.6, playerPos.z);
  updateCamera(1 / 60, true);
}

let recentreTimer = 0;

let idleLookTime = 0;

type MouseInput = ReturnType<typeof input.consumeMouse>;
type LockTarget = NonNullable<typeof lockOn.target>;
type DialogNpc = ReturnType<typeof dialogNpc>;
type PlayerRef = typeof game.player;

/** Locked on: keep the target framed, swinging around behind the player toward the foe. */
function steerWithLockOn(lockTarget: LockTarget, mouse: MouseInput, dt: number) {
  // keep the target framed: swing around behind the player, looking at the foe
  const playerPos = game.player.position;
  const wantYaw = Math.atan2(lockTarget.position.x - playerPos.x, lockTarget.position.z - playerPos.z);
  cameraState.yaw += angleDelta(cameraState.yaw, wantYaw) * damp(7, dt);
  const targetDist = Math.hypot(lockTarget.position.x - playerPos.x, lockTarget.position.z - playerPos.z);
  const wantPitch = clamp(0.18 + (lockTarget.height - 2) * 0.04 + Math.max(0, 6 - targetDist) * 0.03, 0.1, 0.6);
  cameraState.pitch += (wantPitch - cameraState.pitch) * damp(3, dt);
  cameraState.zoom = clamp(cameraState.zoom + mouse.wheel * 0.8, 3, 12);
}

/** Free look: mouse steering, the recentre swing, and the optional auto-centre behind the player. */
function steerFreely(mouse: MouseInput, dt: number) {
  if (recentreTimer > 0) {
    recentreTimer -= dt;
    cameraState.yaw += angleDelta(cameraState.yaw, game.player.yaw) * damp(14, dt);
    cameraState.pitch += (0.25 - cameraState.pitch) * damp(10, dt);
  }
  cameraState.yaw -= mouse.dx * MOUSE_SENSITIVITY;
  cameraState.pitch = clamp(cameraState.pitch + mouse.dy * MOUSE_SENSITIVITY, -0.35, 1.25);
  cameraState.zoom = clamp(cameraState.zoom + mouse.wheel * 0.8, 3, 12);
  // auto-centre: after a moment without looking around, ease in behind the way you walk
  // (not while walking back toward the camera, which would spin it around)
  idleLookTime = Math.abs(mouse.dx) + Math.abs(mouse.dy) > 0.5 ? 0 : idleLookTime + dt;
  const moveAxis = input.moveAxis,
    moveAmount = Math.min(1, Math.hypot(moveAxis.x, moveAxis.y));
  if (
    cameraState.autoCentre &&
    game.mode === 'play' &&
    idleLookTime > 0.8 &&
    moveAmount > 0.1 &&
    moveAxis.y > -0.5 &&
    !game.player.attacking
  ) {
    const blend = damp(1.1, dt) * moveAmount * Math.min(1, idleLookTime - 0.8);
    cameraState.yaw += angleDelta(cameraState.yaw, game.player.yaw) * blend;
    cameraState.pitch += (0.26 - cameraState.pitch) * blend * 0.6;
  }
}

/** Move the focus point (player, horse, or the dialog partner) and return how far back the camera wants to sit. */
function updateFocusAndZoom(player: PlayerRef, npc: DialogNpc, snap: boolean, dt: number) {
  // on horseback the camera rises and pulls back to frame horse and rider
  const focusTarget = new THREE.Vector3(
    player.position.x,
    player.position.y + 1.6 + ride.seatedBlend * 0.85,
    player.position.z,
  );
  let zoom = cameraState.zoom + ride.seatedBlend * 1.8;
  if (npc) {
    // over-the-shoulder conversation shot: look from behind the player toward the speaker,
    // from whichever side the camera is already on, at a calm eye-level angle
    const toNpc = npc.position.clone().sub(player.position).setY(0);
    if (toNpc.lengthSq() > 0.01) {
      const faceYaw = Math.atan2(toNpc.x, toNpc.z);
      const side = Math.sign(Math.sin(cameraState.yaw - faceYaw)) || 1;
      const wantYaw = faceYaw + side * 0.55;
      cameraState.yaw +=
        Math.atan2(Math.sin(wantYaw - cameraState.yaw), Math.cos(wantYaw - cameraState.yaw)) * damp(3, dt);
      cameraState.pitch += (0.12 - cameraState.pitch) * damp(3, dt);
    }
    focusTarget.lerp(npc.position.clone().setY(npc.position.y + 1.55), 0.45);
    zoom = 3.6;
  }
  // indoors: a closer, slightly higher view into the room
  if (indoor.blend > 0.01) zoom = lerp(zoom, Math.min(zoom, 4.4), indoor.blend);
  cameraState.focus.lerp(focusTarget, snap ? 1 : damp(npc ? 4 : 16, dt));
  return zoom;
}

/** Ease cam.dist toward `zoom`, cut short by any wall or hill between the pivot and the camera. */
function pullInFromWalls(pivot: THREE.Vector3, dir: THREE.Vector3, zoom: number, snap: boolean, dt: number) {
  // Pull the camera in if a wall or hill is in the way.
  let wantDist = zoom;
  cameraRay.origin = { x: pivot.x, y: pivot.y, z: pivot.z };
  cameraRay.dir = { x: dir.x, y: dir.y, z: dir.z };
  const hit = world.castRay(cameraRay, wantDist + 0.3, true, undefined, undefined, undefined, undefined, blocksCamera);
  if (hit) wantDist = Math.max(0.8, hit.timeOfImpact - 0.3);
  // move in fast, back out slowly
  cameraState.dist = snap
    ? wantDist
    : wantDist < cameraState.dist
      ? lerp(cameraState.dist, wantDist, damp(25, dt))
      : lerp(cameraState.dist, wantDist, damp(3, dt));
}

/** Keep the camera above the terrain and above the lake and fen water. */
function keepAboveGroundAndWater(cameraPos: THREE.Vector3) {
  let minY = heightAt(cameraPos.x, cameraPos.z) + 0.4;
  // never dip under the lake or the fen pools: the water has no underwater view
  if (
    distanceToLake(cameraPos.x, cameraPos.z) < LAKE.r + 4 ||
    Math.hypot(cameraPos.x - MARSH.x, cameraPos.z - MARSH.z) < MARSH.r * 1.3
  )
    minY = Math.max(minY, MARSH_WATER + 0.35);
  if (cameraPos.y < minY) cameraPos.y = minY;
}

/** Screen shake (decaying) and the swing kick from combat. */
function applyShakeAndKick(cameraPos: THREE.Vector3, dt: number) {
  // Screen shake from smooth noise, decays quickly.
  feel.shake = Math.max(0, feel.shake - dt * 2.2);
  const shake = feel.shake * feel.shake * 0.45;
  if (shake > 0) {
    cameraPos.x += noise2(cameraState.t * 25, 0) * shake;
    cameraPos.y += noise2(0, cameraState.t * 25) * shake;
    cameraPos.z += noise2(cameraState.t * 25, 9) * shake * 0.5;
  }
  cameraPos.add(feel.kickOffset);
}

/** Field of view: widens when sprinting or galloping, narrows in conversation. */
function updateFov(player: PlayerRef, npc: DialogNpc, dt: number) {
  const targetFov = cameraState.baseFov + (player.isSprinting ? 9 : 0) + (npc ? -8 : 0) + ride.gallopBlend * 8;
  cameraState.fov = lerp(cameraState.fov, targetFov, damp(5, dt));
  camera.fov = cameraState.fov;
  camera.updateProjectionMatrix();
}

export function updateCamera(dt: number, snap = false) {
  cameraState.t += dt;
  if (camTakeover.drive) {
    camTakeover.drive(dt);
    return;
  }
  const mouse = input.consumeMouse();
  updateLock(mouse.dx - mouse.padDx + (mouse.flick || (mouse.recentre && lockOn.target ? 1 : 0)) * 100);
  if (mouse.recentre && !lockOn.target) recentreTimer = 0.35;
  const lockTarget = lockOn.target;
  if (lockTarget && game.mode === 'play') steerWithLockOn(lockTarget, mouse, dt);
  else if (game.mode === 'play' || game.mode === 'dead') steerFreely(mouse, dt);
  // keyboard fallback for turning the camera
  if (input.isDown('KeyJ')) cameraState.yaw += dt * 2.2;
  if (input.isDown('KeyL')) cameraState.yaw -= dt * 2.2;
  game.cameraYaw = cameraState.yaw;

  const player = game.player;
  const npc = dialogNpc();
  const zoom = updateFocusAndZoom(player, npc, snap, dt);

  const lookDir = new THREE.Vector3(Math.sin(cameraState.yaw), 0, Math.cos(cameraState.yaw));
  const right = new THREE.Vector3(-Math.cos(cameraState.yaw), 0, Math.sin(cameraState.yaw));
  const pivot = cameraState.focus.clone().addScaledVector(right, npc ? 0.35 : 0.55);
  const dir = lookDir
    .clone()
    .multiplyScalar(-Math.cos(cameraState.pitch))
    .setY(Math.sin(cameraState.pitch))
    .normalize();
  pullInFromWalls(pivot, dir, zoom, snap, dt);

  const cameraPos = pivot.clone().addScaledVector(dir, cameraState.dist);
  keepAboveGroundAndWater(cameraPos);
  applyShakeAndKick(cameraPos, dt);
  const lookAt = pivot
    .clone()
    .addScaledVector(lookDir, 1.5)
    .add(new THREE.Vector3(0, -0.15, 0));
  // ---- rest hook: ease toward the scripted shot
  if (camOverride.weight > 0) {
    cameraPos.lerp(camOverride.pos, camOverride.weight);
    lookAt.lerp(camOverride.look, camOverride.weight);
  }
  camera.position.copy(cameraPos);
  camera.lookAt(lookAt);

  updateFov(player, npc, dt);
}
