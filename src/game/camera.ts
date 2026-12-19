import * as THREE from 'three';
import { camera } from '../core/engine';
import { RAPIER, world, blocksCamera } from '../core/physics';
import { input } from '../core/input';
import { angleDelta, clamp, damp, lerp, noise2 } from '../core/math';
import { feel } from './fx';
import { game } from './state';
import { dialogNpc } from './story';
import { LAKE, MARSH, MARSH_WATER, distLake, heightAt } from '../world/layout';
import { indoor } from '../world/interiors';
import { lock, updateLock } from './lockon';
import { ride } from '../actors/horse';

const SENS = 0.0024;

export const cam = {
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
export const camTakeover = { fn: null as ((dt: number) => void) | null };

/** ---- rest hook: a scripted shot (rest.ts), blended over the follow camera by w (0..1). */
export const camOverride = { w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };

const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

export function snapCamera() {
  const p = game.player.position;
  cam.focus.set(p.x, p.y + 1.6, p.z);
  updateCamera(1 / 60, true);
}

let recentreT = 0;

let idleLookT = 0;

export function updateCamera(dt: number, snap = false) {
  cam.t += dt;
  if (camTakeover.fn) {
    camTakeover.fn(dt);
    return;
  }
  const m = input.consumeMouse();
  updateLock(m.dx - m.padDx + (m.flick || (m.recentre && lock.target ? 1 : 0)) * 100);
  if (m.recentre && !lock.target) recentreT = 0.35;
  const locked = lock.target;
  if (locked && game.mode === 'play') {
    // keep the target framed: swing around behind the player, looking at the foe
    const p0 = game.player.position;
    const want = Math.atan2(locked.position.x - p0.x, locked.position.z - p0.z);
    cam.yaw += angleDelta(cam.yaw, want) * damp(7, dt);
    const dist = Math.hypot(locked.position.x - p0.x, locked.position.z - p0.z);
    const wantPitch = clamp(0.18 + (locked.height - 2) * 0.04 + Math.max(0, 6 - dist) * 0.03, 0.1, 0.6);
    cam.pitch += (wantPitch - cam.pitch) * damp(3, dt);
    cam.zoom = clamp(cam.zoom + m.wheel * 0.8, 3, 12);
  } else if (game.mode === 'play' || game.mode === 'dead') {
    if (recentreT > 0) {
      recentreT -= dt;
      cam.yaw += angleDelta(cam.yaw, game.player.yaw) * damp(14, dt);
      cam.pitch += (0.25 - cam.pitch) * damp(10, dt);
    }
    cam.yaw -= m.dx * SENS;
    cam.pitch = clamp(cam.pitch + m.dy * SENS, -0.35, 1.25);
    cam.zoom = clamp(cam.zoom + m.wheel * 0.8, 3, 12);
    // auto-centre: after a moment without looking around, ease in behind the way you walk
    // (not while walking back toward the camera, which would spin it around)
    idleLookT = Math.abs(m.dx) + Math.abs(m.dy) > 0.5 ? 0 : idleLookT + dt;
    const mv = input.moveAxis,
      mvK = Math.min(1, Math.hypot(mv.x, mv.y));
    if (
      cam.autoCentre &&
      game.mode === 'play' &&
      idleLookT > 0.8 &&
      mvK > 0.1 &&
      mv.y > -0.5 &&
      !game.player.attacking
    ) {
      const k = damp(1.1, dt) * mvK * Math.min(1, idleLookT - 0.8);
      cam.yaw += angleDelta(cam.yaw, game.player.yaw) * k;
      cam.pitch += (0.26 - cam.pitch) * k * 0.6;
    }
  }
  // keyboard fallback for turning the camera
  if (input.isDown('KeyJ')) cam.yaw += dt * 2.2;
  if (input.isDown('KeyL')) cam.yaw -= dt * 2.2;
  game.camYaw = cam.yaw;

  const p = game.player;
  const npc = dialogNpc();
  // on horseback the camera rises and pulls back to frame horse and rider
  const focusTarget = new THREE.Vector3(p.position.x, p.position.y + 1.6 + ride.k * 0.85, p.position.z);
  let zoom = cam.zoom + ride.k * 1.8;
  if (npc) {
    // over-the-shoulder conversation shot: look from behind the player toward the speaker,
    // from whichever side the camera is already on, at a calm eye-level angle
    const toNpc = npc.position.clone().sub(p.position).setY(0);
    if (toNpc.lengthSq() > 0.01) {
      const faceYaw = Math.atan2(toNpc.x, toNpc.z);
      const side = Math.sign(Math.sin(cam.yaw - faceYaw)) || 1;
      const want = faceYaw + side * 0.55;
      cam.yaw += Math.atan2(Math.sin(want - cam.yaw), Math.cos(want - cam.yaw)) * damp(3, dt);
      cam.pitch += (0.12 - cam.pitch) * damp(3, dt);
    }
    focusTarget.lerp(npc.position.clone().setY(npc.position.y + 1.55), 0.45);
    zoom = 3.6;
  }
  // indoors: a closer, slightly higher view into the room
  if (indoor.k > 0.01) zoom = lerp(zoom, Math.min(zoom, 4.4), indoor.k);
  cam.focus.lerp(focusTarget, snap ? 1 : damp(npc ? 4 : 16, dt));

  const look = new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  const right = new THREE.Vector3(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
  const pivot = cam.focus.clone().addScaledVector(right, npc ? 0.35 : 0.55);
  const dir = look.clone().multiplyScalar(-Math.cos(cam.pitch)).setY(Math.sin(cam.pitch)).normalize();

  // Pull the camera in if a wall or hill is in the way.
  let want = zoom;
  ray.origin = { x: pivot.x, y: pivot.y, z: pivot.z };
  ray.dir = { x: dir.x, y: dir.y, z: dir.z };
  const hit = world.castRay(ray, want + 0.3, true, undefined, undefined, undefined, undefined, blocksCamera);
  if (hit) want = Math.max(0.8, hit.timeOfImpact - 0.3);
  // move in fast, back out slowly
  cam.dist = snap ? want : want < cam.dist ? lerp(cam.dist, want, damp(25, dt)) : lerp(cam.dist, want, damp(3, dt));

  const pos = pivot.clone().addScaledVector(dir, cam.dist);
  let ground = heightAt(pos.x, pos.z) + 0.4;
  // never dip under the lake or the fen pools: the water has no underwater view
  if (distLake(pos.x, pos.z) < LAKE.r + 4 || Math.hypot(pos.x - MARSH.x, pos.z - MARSH.z) < MARSH.r * 1.3)
    ground = Math.max(ground, MARSH_WATER + 0.35);
  if (pos.y < ground) pos.y = ground;

  // Screen shake from smooth noise, decays quickly.
  feel.shake = Math.max(0, feel.shake - dt * 2.2);
  const s = feel.shake * feel.shake * 0.45;
  if (s > 0) {
    pos.x += noise2(cam.t * 25, 0) * s;
    pos.y += noise2(0, cam.t * 25) * s;
    pos.z += noise2(cam.t * 25, 9) * s * 0.5;
  }
  pos.add(feel.kickOffset);
  const lookAt = pivot
    .clone()
    .addScaledVector(look, 1.5)
    .add(new THREE.Vector3(0, -0.15, 0));
  // ---- rest hook: ease toward the scripted shot
  if (camOverride.w > 0) {
    pos.lerp(camOverride.pos, camOverride.w);
    lookAt.lerp(camOverride.look, camOverride.w);
  }
  camera.position.copy(pos);
  camera.lookAt(lookAt);

  const fov = cam.baseFov + (p.sprinting ? 9 : 0) + (npc ? -8 : 0) + ride.gallop * 8;
  cam.fov = lerp(cam.fov, fov, damp(5, dt));
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
}
