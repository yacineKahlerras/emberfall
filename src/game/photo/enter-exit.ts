// Entering photo mode (save everything, take over the camera) and leaving it (restore everything exactly).
import * as THREE from 'three';
import { camera, grade, renderer } from '../../core/engine';
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { clamp } from '../../core/math';
import { daylight, setTimeOfDay } from '../../world/atmosphere';
import { camTakeover } from '../camera';
import { game } from '../state';
import { photo, beforePhoto } from './state';
import { snapshotModel, restoreModel } from './model-snapshot';
import { setDepthOfField } from './depth-of-field';
import { heldKeys, pressedKeys, pointerInput } from './controls';
import { panelEl, flashEl, renderPanel } from './panel';
import { driveCamera } from './camera-flight';

let onExit: (() => void) | null = null;

// ---------------------------------------------------------------- enter / leave
export const isPhotoModeActive = () => photo.isActive;

/** Open photo mode; `exit` runs after everything is restored (reopen the pause card, or resume). */
export function enterPhoto(exit: () => void) {
  if (photo.isActive || !game.player) return;
  photo.isActive = true;
  onExit = exit;
  beforePhoto.mode = game.mode;
  game.mode = 'menu';
  beforePhoto.cameraPosition.copy(camera.position);
  beforePhoto.cameraQuaternion.copy(camera.quaternion);
  beforePhoto.fov = camera.fov;
  const uniforms = grade.uniforms;
  beforePhoto.vignette = uniforms.uVignette.value;
  beforePhoto.saturation = uniforms.uSaturation.value;
  beforePhoto.tint.copy(uniforms.uTint.value as THREE.Color);
  beforePhoto.exposure = renderer.toneMappingExposure;
  beforePhoto.time = daylight.time;
  beforePhoto.daySpeed = daylight.speed;
  beforePhoto.playerVisible = game.player.model.root.visible;
  snapshotModel();
  if (document.pointerLockElement) document.exitPointerLock?.();

  // start from the current shot: orbit the knight's chest at the camera's distance
  const playerPosition = game.player.position;
  photo.pivot.set(playerPosition.x, playerPosition.y + 1.3, playerPosition.z);
  const offset = camera.position.clone().sub(photo.pivot);
  photo.orbitDistance = clamp(offset.length(), 1.2, 10);
  photo.orbitYaw = Math.atan2(offset.x, offset.z);
  photo.orbitPitch = Math.asin(clamp(offset.y / (offset.length() || 1), -0.99, 0.99));
  photo.fov = camera.fov;
  photo.roll = 0;
  photo.vignette = beforePhoto.vignette;
  photo.focusDistance = +clamp(photo.orbitDistance, 1, 60).toFixed(1);
  photo.filter = 'none';
  photo.isPlayerHidden = false;
  photo.pose = 'as is';
  photo.framesSinceOpen = 0;
  photo.shouldShoot = false;
  heldKeys.clear();
  pressedKeys.clear();
  pointerInput.dragDeltaX = pointerInput.dragDeltaY = pointerInput.wheelSteps = 0;
  input.consumeMouse();

  camTakeover.drive = driveCamera;
  document.body.classList.add('photo-mode');
  renderPanel();
  panelEl.classList.remove('hidden');
  sfx.open();
}

export function exitPhoto() {
  if (!photo.isActive) return;
  photo.isActive = false;
  camTakeover.drive = null;
  setDepthOfField(false);
  camera.position.copy(beforePhoto.cameraPosition);
  camera.quaternion.copy(beforePhoto.cameraQuaternion);
  camera.fov = beforePhoto.fov;
  camera.updateProjectionMatrix();
  const uniforms = grade.uniforms;
  uniforms.uVignette.value = beforePhoto.vignette;
  uniforms.uSaturation.value = beforePhoto.saturation;
  (uniforms.uTint.value as THREE.Color).copy(beforePhoto.tint);
  renderer.toneMappingExposure = beforePhoto.exposure;
  if (daylight.time !== beforePhoto.time) setTimeOfDay(beforePhoto.time);
  daylight.speed = beforePhoto.daySpeed;
  restoreModel();
  game.player.model.root.visible = beforePhoto.playerVisible;
  panelEl.classList.add('hidden');
  document.body.classList.remove('photo-mode');
  flashEl.classList.remove('on');
  input.consumeMouse();
  game.mode = beforePhoto.mode;
  const exitCallback = onExit;
  onExit = null;
  exitCallback?.();
}
