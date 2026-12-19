// The rest's every-frame update: the fire's flare, the knight sitting and rising, the time-lapse and the camera.
import * as THREE from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { game } from '../state';
import { cameraState, camOverride } from '../camera';
import { daylight } from '../../world/atmosphere';
import { orbitShot } from './camera-orbit';
import { hideFireGlow, updateFireEffects } from './fire-effects';
import { menuInput, openMenu } from './menu';
import { excludeEnemyCampsOnce } from './safety';
import { layDownSword } from './sword';
import { finish, wake } from './wake';
import { lerpAngle, restState, restUi, setPhase, smoothEase, type Fire } from './state';

// ---------------------------------------------------------------- every frame
const scratch = new THREE.Vector3();

export function updateRest(dt: number) {
  excludeEnemyCampsOnce();
  // the fire flares while resting, and settles again
  const fire = restState.fire;
  flareFire(dt);
  if (fire) updateFireEffects(fire, dt);
  if (restState.phase === 'off') {
    easeCameraBack(dt);
    return;
  }
  if (!fire) return;
  restState.timeInPhase += dt;

  moveKnight(dt);

  if (restState.phase === 'menu') menuInput();

  if (restState.phase === 'pass') runTimeLapse();
  if (restState.phase === 'wake' && restState.timeInPhase > 1.4) setPhase('rise');

  driveCamera(fire, dt);
}

/** The fire's flare follows the phase: high during the time-lapse, out when the rest is over. */
function flareFire(dt: number) {
  const want = restState.phase === 'pass' ? 1.6 : restState.phase === 'off' || restState.phase === 'rise' ? 0 : 1;
  restState.fireBoost += (want - restState.fireBoost) * damp(restState.phase === 'pass' ? 1.5 : 2.5, dt);
}

/** After a rest: hand the camera back to the follow camera, and hide the glow once the fire settles. */
function easeCameraBack(dt: number) {
  if (restState.cameraBlend > 0) {
    restState.cameraBlend = Math.max(0, restState.cameraBlend - dt * 0.9);
    camOverride.weight = smoothEase(restState.cameraBlend);
  }
  if (restState.fireBoost < 0.01) hideFireGlow();
}

/** The knight: slide the last step to the seat, turn to the fire, sit (and the reverse when rising). */
function moveKnight(dt: number) {
  const player = game.player;
  const time = restState.timeInPhase;
  if (restState.phase === 'settle') {
    const progress = smoothEase(clamp(time / 0.55, 0, 1));
    scratch.lerpVectors(restState.from, restState.spot, progress);
    player.teleport(scratch.x, scratch.z, lerpAngle(player.yaw, restState.yaw, Math.min(1, dt * 8)));
    player.restSitAmount = smoothEase(clamp((time - 0.3) / 0.8, 0, 1));
    if (time > 0.85 && !restState.isSwordDown) layDownSword(true);
    if (time > 1.3) {
      setPhase('menu');
      openMenu();
    }
  } else if (restState.phase === 'rise') {
    if (time < dt * 1.5) {
      // first frame: hand the follow camera an angle near the shot
      cameraState.yaw = Math.atan2(player.position.x - camOverride.pos.x, player.position.z - camOverride.pos.z);
      cameraState.pitch = 0.22;
    }
    player.restSitAmount = 1 - smoothEase(clamp(time / 0.7, 0, 1));
    if (time > 0.45 && restState.isSwordDown) layDownSword(false);
    if (time > 0.9) finish();
  } else {
    player.restSitAmount = 1;
    player.yaw = restState.yaw;
  }
}

/** The hours passing: run the clock to the chosen time, the camera drifting faster and the screen dimming. */
function runTimeLapse() {
  const DURATION = 3.6;
  const progress = clamp(restState.timeInPhase / DURATION, 0, 1);
  // ease in and out of the time-lapse; set the clock directly so the sky re-bakes at its own pace
  daylight.time = (restState.clockAtStart + restState.clockSpan * smoothEase(progress)) % 1;
  restState.orbitSpeed = lerp(0.12, 0.9, Math.sin(progress * Math.PI));
  if (restUi.veil) restUi.veil.style.opacity = String(Math.sin(progress * Math.PI) * 0.75);
  if (progress >= 1) wake();
}

/** The camera: a slow, low drift around the fire, blended in (or out while rising). */
function driveCamera(fire: Fire, dt: number) {
  restState.orbitSway += restState.orbitSpeed * dt;
  const blendIn =
    restState.phase === 'rise'
      ? 1 - smoothEase(clamp(restState.timeInPhase / 0.9, 0, 1))
      : smoothEase(clamp(restState.cameraBlend + dt * 0.75, 0, 1));
  restState.cameraBlend = restState.phase === 'rise' ? blendIn : clamp(restState.cameraBlend + dt * 0.75, 0, 1);
  camOverride.weight = restState.phase === 'rise' ? blendIn : smoothEase(restState.cameraBlend);
  orbitShot(fire, scratch);
}
