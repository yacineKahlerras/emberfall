// The free photo camera (replaces the follow camera): orbit, zoom and tilt, fly the pivot near the knight,
// pad shortcuts, and the knight's pose.
import * as THREE from 'three';
import { camera } from '../../core/engine';
import { input } from '../../core/input';
import { getPadState, PAD_BUTTON } from '../../core/gamepad';
import { clamp, damp } from '../../core/math';
import { heightAt } from '../../world/layout';
import { game } from '../state';
import { PHOTO_RANGE, FILTERS } from './settings';
import { photo, beforePhoto } from './state';
import { heldKeys, pressedKeys, pointerInput } from './controls';
import { panelEl, syncPanelRow, togglePanel, setFilter } from './panel';
import { animStateForPose } from './poses';

// ---------------------------------------------------------------- per frame
const scratchVector = new THREE.Vector3(),
  forward = new THREE.Vector3(),
  right = new THREE.Vector3(),
  orbitDir = new THREE.Vector3();

/** Replaces the follow camera while photo mode is open (camera.ts calls it). */
export function driveCamera(dt: number) {
  photo.framesSinceOpen++;
  input.consumeMouse(); // the game's own look input means nothing here
  const pad = getPadState();
  const isLive = photo.framesSinceOpen > 2; // a button that opened photo mode must not also fire in it
  const padPressed = (button: number) => isLive && pad.connected && pad.pressed[button];

  orbitZoomAndTilt(dt, pad);
  const playerPosition = flyPivot(dt, pad);
  placeCamera(dt);
  handleShortcuts(pad, isLive, padPressed, playerPosition);
  poseKnight(dt);
}

type Pad = ReturnType<typeof getPadState>;

/** Orbit (drag / right stick), field of view (wheel / D-pad) and tilt (Z/C / bumpers). */
function orbitZoomAndTilt(dt: number, pad: Pad) {
  // orbit: mouse drag or right stick
  photo.orbitYaw -= pointerInput.dragDeltaX * 0.0042;
  photo.orbitPitch = clamp(photo.orbitPitch + pointerInput.dragDeltaY * 0.0042, -1.2, 1.45);
  pointerInput.dragDeltaX = pointerInput.dragDeltaY = 0;
  if (pad.connected) {
    photo.orbitYaw -= pad.rs.x * 2.2 * dt;
    photo.orbitPitch = clamp(photo.orbitPitch + pad.rs.y * 1.6 * dt, -1.2, 1.45);
  }
  // FOV: wheel or D-pad up/down
  if (pointerInput.wheelSteps) {
    photo.fov = clamp(photo.fov + pointerInput.wheelSteps * 2.5, 30, 90);
    pointerInput.wheelSteps = 0;
    syncPanelRow('fov');
  }
  if (pad.connected && (pad.buttons[PAD_BUTTON.UP] || pad.buttons[PAD_BUTTON.DOWN])) {
    photo.fov = clamp(photo.fov + (pad.buttons[PAD_BUTTON.DOWN] ? 30 : -30) * dt, 30, 90);
    syncPanelRow('fov');
  }
  // roll: Z/C or the bumpers
  const rollIn =
    (heldKeys.has('KeyC') ? 1 : 0) -
    (heldKeys.has('KeyZ') ? 1 : 0) +
    (pad.connected ? (pad.buttons[PAD_BUTTON.RB] ? 1 : 0) - (pad.buttons[PAD_BUTTON.LB] ? 1 : 0) : 0);
  if (rollIn) {
    photo.roll = clamp(photo.roll + rollIn * 0.9 * dt, -0.61, 0.61);
    syncPanelRow('roll');
  }
}

/** Fly the pivot along the view, kept near the knight and above the ground. Returns the knight's position. */
function flyPivot(dt: number, pad: Pad) {
  // fly the pivot: WASD / left stick along the view, Q/E or the triggers down/up
  const speedBoost = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight') ? 2.6 : 1;
  let moveRight = (heldKeys.has('KeyD') ? 1 : 0) - (heldKeys.has('KeyA') ? 1 : 0);
  let moveForward = (heldKeys.has('KeyW') ? 1 : 0) - (heldKeys.has('KeyS') ? 1 : 0);
  let moveUp = (heldKeys.has('KeyE') ? 1 : 0) - (heldKeys.has('KeyQ') ? 1 : 0);
  if (pad.connected) {
    moveRight += pad.ls.x;
    moveForward -= pad.ls.y;
    moveUp += (pad.buttons[PAD_BUTTON.RT] ? 1 : 0) - (pad.buttons[PAD_BUTTON.LT] ? 1 : 0);
  }
  forward.set(-Math.sin(photo.orbitYaw), 0, -Math.cos(photo.orbitYaw));
  right.set(-forward.z, 0, forward.x);
  const speed = 3.2 * speedBoost * dt;
  photo.pivot.addScaledVector(forward, moveForward * speed).addScaledVector(right, moveRight * speed);
  photo.pivot.y += moveUp * speed;
  // the pivot stays near the knight and above ground
  const playerPosition = game.player.position;
  scratchVector.copy(photo.pivot).sub(playerPosition);
  if (scratchVector.length() > PHOTO_RANGE - 1)
    photo.pivot.copy(playerPosition).add(scratchVector.setLength(PHOTO_RANGE - 1));
  photo.pivot.y = Math.max(photo.pivot.y, heightAt(photo.pivot.x, photo.pivot.z) + 0.25);
  return playerPosition;
}

/** Put the camera on its orbit around the pivot, inside the bubble and above the terrain. */
function placeCamera(dt: number) {
  const playerPosition = game.player.position;
  // camera on its orbit, held inside the 15 m bubble and above the terrain
  orbitDir.set(
    Math.sin(photo.orbitYaw) * Math.cos(photo.orbitPitch),
    Math.sin(photo.orbitPitch),
    Math.cos(photo.orbitYaw) * Math.cos(photo.orbitPitch),
  );
  const cameraTarget = scratchVector.copy(photo.pivot).addScaledVector(orbitDir, photo.orbitDistance);
  const fromPlayer = cameraTarget.clone().sub(playerPosition);
  if (fromPlayer.length() > PHOTO_RANGE) cameraTarget.copy(playerPosition).add(fromPlayer.setLength(PHOTO_RANGE));
  cameraTarget.y = Math.max(cameraTarget.y, heightAt(cameraTarget.x, cameraTarget.z) + 0.3);
  camera.position.lerp(cameraTarget, photo.framesSinceOpen < 2 ? 1 : damp(18, dt));
  camera.up.set(0, 1, 0);
  camera.lookAt(photo.pivot);
  if (photo.roll) camera.rotateZ(photo.roll);
  camera.fov += (photo.fov - camera.fov) * (photo.framesSinceOpen < 2 ? 1 : damp(14, dt));
  camera.updateProjectionMatrix();
}

/** Pad shortcuts and keys: filter, hide the knight, panel, shoot, reset the view. */
function handleShortcuts(
  pad: Pad,
  isLive: boolean,
  padPressed: (button: number) => boolean,
  playerPosition: THREE.Vector3,
) {
  // pad shortcuts and keys
  if (padPressed(PAD_BUTTON.LEFT) || padPressed(PAD_BUTTON.RIGHT)) {
    const filterIndex = FILTERS.indexOf(photo.filter) + (padPressed(PAD_BUTTON.RIGHT) ? 1 : -1);
    setFilter(FILTERS[(filterIndex + FILTERS.length) % FILTERS.length]);
  }
  if (padPressed(PAD_BUTTON.X)) {
    photo.isPlayerHidden = !photo.isPlayerHidden;
    const hideCheckbox = panelEl.querySelector<HTMLInputElement>('[data-ph="hide"]');
    if (hideCheckbox) hideCheckbox.checked = photo.isPlayerHidden;
  }
  if (padPressed(PAD_BUTTON.Y) || pressedKeys.has('KeyH')) togglePanel();
  if (padPressed(PAD_BUTTON.A) || pressedKeys.has('Space')) photo.shouldShoot = true;
  if (pressedKeys.has('KeyR') || (isLive && pad.connected && pad.pressed[PAD_BUTTON.R3])) {
    photo.pivot.set(playerPosition.x, playerPosition.y + 1.3, playerPosition.z);
    photo.roll = 0;
    photo.fov = beforePhoto.fov;
    photo.orbitDistance = 4;
    syncPanelRow('roll');
    syncPanelRow('fov');
  }
}

/** The knight: pose and visibility. */
function poseKnight(dt: number) {
  // the knight: pose and visibility
  game.player.model.root.visible = !photo.isPlayerHidden && beforePhoto.playerVisible;
  if (photo.pose !== 'as is') {
    beforePhoto.isPosed = true;
    game.player.model.update(dt, animStateForPose(photo.pose));
  }
}
