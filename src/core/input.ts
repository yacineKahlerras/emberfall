// Keyboard + mouse + gamepad state, with pointer lock for camera control.
//
// Everything is reported as *virtual* key codes: the game's default keys ('KeyE', 'Space',
// 'Mouse0', ...). Remapped keyboard keys are translated to the action's default code
// (bindings.ts), and gamepad buttons are translated to the same codes (PLAY_MAP below),
// so gameplay code can keep asking `input.pressed('KeyE')`.

import { translateKey, feedCapture, capturing, keyLabel, boundKey } from './bindings';
import {
  readPad,
  menuNav,
  resetNav,
  openPanel,
  setDevice,
  lastDevice,
  padSettings,
  PAD_BUTTON,
  BTN_GLYPH,
  type PadState,
} from './gamepad';
import { game } from '../game/state';

export { rumble, /** @public */ onDeviceChange } from './gamepad';
export {
  bindings,
  rebind,
  resetBindings,
  captureKey,
  /** @public */ cancelCapture,
  /** @public */ onBindingsChange,
} from './bindings';

/** virtual code -> how many keyboard keys / mouse buttons hold it */
const keyboardHoldCount = new Map<string, number>();
/** physical key -> the virtual code it produced when it went down */
const physicalKeyToVirtual = new Map<string, string>();
/** virtual codes held by the gamepad */
const padHeldCodes = new Set<string>();
const pressedThisFrame = new Set<string>();
const releasedThisFrame = new Set<string>();
let mouseDeltaX = 0,
  mouseDeltaY = 0,
  wheelSteps = 0;
let padLookDeltaX = 0,
  padLookDeltaY = 0,
  stickFlick = 0,
  shouldRecentre = false;
let isDragging = false;

const isDown = (code: string) => (keyboardHoldCount.get(code) ?? 0) > 0 || padHeldCodes.has(code);
function pressVirtualKey(code: string) {
  if (!isDown(code)) pressedThisFrame.add(code);
  keyboardHoldCount.set(code, (keyboardHoldCount.get(code) ?? 0) + 1);
}
function releaseVirtualKey(code: string) {
  const remainingHolds = (keyboardHoldCount.get(code) ?? 0) - 1;
  if (remainingHolds > 0) {
    keyboardHoldCount.set(code, remainingHolds);
    return;
  }
  keyboardHoldCount.delete(code);
  if (!padHeldCodes.has(code)) releasedThisFrame.add(code);
}

/** Gamepad buttons -> virtual codes during play. */
const PLAY_MAP: [number, string][] = [
  [PAD_BUTTON.A, 'Space'], // jump · advance dialog
  [PAD_BUTTON.B, 'KeyQ'], // dodge roll
  [PAD_BUTTON.X, 'KeyF'], // attack (hold = charge)
  [PAD_BUTTON.Y, 'KeyE'], // interact · mount / dismount
  [PAD_BUTTON.LB, 'KeyB'], // shield / parry
  [PAD_BUTTON.RB, 'KeyT'], // lock on
  [PAD_BUTTON.RT, 'Digit1'], // Ember Bolt
  [PAD_BUTTON.LT, 'Digit2'], // Leap Slam
  [PAD_BUTTON.UP, 'Digit3'], // Flame Nova
  [PAD_BUTTON.DOWN, 'Digit4'], // potion
  [PAD_BUTTON.LEFT, 'KeyG'], // whistle for the horse
  [PAD_BUTTON.RIGHT, 'Slash'], // show / hide the controls card
  [PAD_BUTTON.START, 'Escape'], // pause
  [PAD_BUTTON.BACK, 'KeyM'], // map
];
/**
 * In menus B and Start back out, View closes the map. The pause menu closes on Escape;
 * the map and shop close on Tab (Escape there would close them and, in the same frame,
 * open the pause menu, since updatePause runs after updateMenus).
 */
function uiBackCode() {
  const panelId = openPanel()?.id;
  return panelId === 'pause' ? 'Escape' : panelId === 'worldmap' || panelId === 'shop' ? 'Tab' : '';
}

// ---------------------------------------------------------------- gamepad poll
const moveStick = { x: 0, y: 0 };
let hasPolledThisFrame = false;
let lastPollTime = performance.now();
let padContext: 'play' | 'ui' = 'play';
/** buttons held across a play <-> menu switch act only after being let go */
const buttonsHeldAcrossSwitch = new Set<number>();
let isSprintLatched = false;
let isFlickArmed = true;
let hardTurnHoldTime = 0;

function isUiContext() {
  if (game.mode === 'menu' || game.mode === 'start') return true;
  const victoryPanel = document.getElementById('victory');
  return !!victoryPanel && !victoryPanel.classList.contains('hidden');
}

function pollGamepad() {
  if (hasPolledThisFrame) return;
  hasPolledThisFrame = true;
  const nowMs = performance.now();
  const dt = Math.min(0.1, (nowMs - lastPollTime) / 1000);
  lastPollTime = nowMs;
  const pad = readPad();
  const wantedCodes = new Set<string>();
  moveStick.x = moveStick.y = 0;
  if (pad.connected) {
    const context = isUiContext() ? 'ui' : 'play';
    if (context !== padContext) {
      padContext = context;
      if (context === 'play') resetNav();
      for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]) buttonsHeldAcrossSwitch.add(i);
      isSprintLatched = false;
    }
    for (const i of [...buttonsHeldAcrossSwitch]) if (!pad.buttons[i]) buttonsHeldAcrossSwitch.delete(i);
    const isFresh = (i: number) => !buttonsHeldAcrossSwitch.has(i);
    if (padContext === 'play') readPlayPad(pad, dt, isFresh, wantedCodes);
    else {
      if (
        (isFresh(PAD_BUTTON.B) && pad.buttons[PAD_BUTTON.B]) ||
        (isFresh(PAD_BUTTON.START) && pad.buttons[PAD_BUTTON.START])
      ) {
        const backCode = uiBackCode();
        if (backCode) wantedCodes.add(backCode);
      }
      if (isFresh(PAD_BUTTON.BACK) && pad.buttons[PAD_BUTTON.BACK]) wantedCodes.add('KeyM');
      menuNav(pad, dt, isFresh);
    }
  }
  for (const code of wantedCodes)
    if (!padHeldCodes.has(code)) {
      if (!isDown(code)) pressedThisFrame.add(code);
      padHeldCodes.add(code);
    }
  for (const code of [...padHeldCodes])
    if (!wantedCodes.has(code)) {
      padHeldCodes.delete(code);
      if (!isDown(code)) releasedThisFrame.add(code);
    }
}

function readPlayPad(pad: PadState, dt: number, isFresh: (i: number) => boolean, wantedCodes: Set<string>) {
  for (const [i, code] of PLAY_MAP) if (isFresh(i) && pad.buttons[i]) wantedCodes.add(code);
  // left stick: analog movement, plus WASD virtual keys for code that reads keys
  moveStick.x = pad.ls.x;
  moveStick.y = -pad.ls.y;
  if (moveStick.y > 0.45) wantedCodes.add('KeyW');
  if (moveStick.y < -0.45) wantedCodes.add('KeyS');
  if (moveStick.x > 0.45) wantedCodes.add('KeyD');
  if (moveStick.x < -0.45) wantedCodes.add('KeyA');
  // L3 latches sprint until the stick comes back to centre
  const leftStickMagnitude = Math.hypot(pad.lsRaw.x, pad.lsRaw.y);
  if (isFresh(PAD_BUTTON.L3) && pad.pressed[PAD_BUTTON.L3]) isSprintLatched = !isSprintLatched;
  if (leftStickMagnitude < 0.25) isSprintLatched = false;
  if (isSprintLatched) wantedCodes.add('ShiftLeft');
  // right stick: camera, in mouse-pixel units so camera.ts applies it like the mouse.
  // Held hard over, the turn speeds up a little for quick 180s.
  const RADIANS_PER_PIXEL = 0.0024; // camera.ts radians per pixel
  hardTurnHoldTime = Math.abs(pad.rsRaw.x) > 0.93 ? hardTurnHoldTime + dt : 0;
  const turnBoost = 1 + Math.min(0.5, Math.max(0, hardTurnHoldTime - 0.25) * 1.2);
  padLookDeltaX += (pad.rs.x * padSettings.yawRate * turnBoost * dt) / RADIANS_PER_PIXEL;
  padLookDeltaY += (pad.rs.y * padSettings.pitchRate * dt) / RADIANS_PER_PIXEL;
  // a flick of the right stick (for switching lock-on targets)
  if (isFlickArmed && Math.abs(pad.rsRaw.x) > 0.75) {
    stickFlick = Math.sign(pad.rsRaw.x);
    isFlickArmed = false;
  } else if (Math.abs(pad.rsRaw.x) < 0.35) isFlickArmed = true;
  if (isFresh(PAD_BUTTON.R3) && pad.pressed[PAD_BUTTON.R3]) shouldRecentre = true;
}

// Poll before the game's frame: this rAF is registered while modules load, before main.ts
// registers its loop, so it runs first each tick. input.poll() at the top of the frame also works.
const pollLoop = () => {
  pollGamepad();
  requestAnimationFrame(pollLoop);
};
requestAnimationFrame(pollLoop);

// ---------------------------------------------------------------- accessibility: hold or toggle
/** Pause-menu settings: Shift (sprint) and block act on hold (default) or as a toggle. */
export const access = { sprintToggle: false, blockToggle: false };
let frameNumber = 0;
const sprintToggleState = { on: false, frame: -1, wasMoving: false };
const blockToggleState = { on: false, frame: -1 };
const anyPressedThisFrame = (codes: string[]) => codes.some((c) => pressedThisFrame.has(c));

// ---------------------------------------------------------------- public API
/** Test windows (`?win=NAME`, opened by agents and e2e tests) never lock the pointer. */
const IS_TEST_WINDOW = new URLSearchParams(location.search).has('win');

export const input = {
  locked: false,
  enabled: false,
  /** look settings (pause menu); apply to both mouse and right stick */
  sens: 1,
  invertY: false,
  /** extra multiplier for the right stick only */
  padSens: 1,
  isDown,
  /** True only on the frame the key/button went down. */
  pressed: (code: string) => pressedThisFrame.has(code),
  /** True only on the frame the key/button went up. */
  released: (code: string) => releasedThisFrame.has(code),
  /**
   * Analog movement, x = right, y = forward, length <= 1: the left stick when it is
   * pushed, otherwise WASD / arrows (length 1 when any is held).
   */
  get moveAxis(): { x: number; y: number } {
    if (moveStick.x || moveStick.y) return { x: moveStick.x, y: moveStick.y };
    const x = (isDown('KeyD') || isDown('ArrowRight') ? 1 : 0) - (isDown('KeyA') || isDown('ArrowLeft') ? 1 : 0);
    const y = (isDown('KeyW') || isDown('ArrowUp') ? 1 : 0) - (isDown('KeyS') || isDown('ArrowDown') ? 1 : 0);
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  },
  get lastDevice() {
    return lastDevice();
  },
  /**
   * Look input since last call. dx/dy include the right stick; `padDx` is the stick's share
   * (subtract it for lock-on flick detection), `flick` is ±1 on a right-stick flick,
   * `recentre` is true when R3 was clicked.
   */
  consumeMouse() {
    const invertSign = input.invertY ? -1 : 1;
    const padSensitivity = input.sens * input.padSens;
    const look = {
      dx: mouseDeltaX * input.sens + padLookDeltaX * padSensitivity,
      dy: (mouseDeltaY * input.sens + padLookDeltaY * padSensitivity) * invertSign,
      wheel: wheelSteps,
      padDx: padLookDeltaX * padSensitivity,
      flick: stickFlick,
      recentre: shouldRecentre,
    };
    mouseDeltaX = mouseDeltaY = wheelSteps = padLookDeltaX = padLookDeltaY = stickFlick = 0;
    shouldRecentre = false;
    return look;
  },
  /**
   * Sprint wanted this frame: Shift held, or (toggle mode) Shift tapped once; the toggle lets go when
   * you stop moving. The pad's L3 already latches, so a pad always reads the button as is.
   */
  sprintHeld(): boolean {
    const isShiftHeld = isDown('ShiftLeft') || isDown('ShiftRight');
    if (!access.sprintToggle || lastDevice() === 'pad') {
      sprintToggleState.on = false;
      return isShiftHeld;
    }
    if (sprintToggleState.frame !== frameNumber) {
      sprintToggleState.frame = frameNumber;
      const moveAxis = input.moveAxis,
        isMoving = Math.hypot(moveAxis.x, moveAxis.y) > 0.1;
      if (anyPressedThisFrame(['ShiftLeft', 'ShiftRight'])) sprintToggleState.on = !sprintToggleState.on;
      else if (sprintToggleState.wasMoving && !isMoving) sprintToggleState.on = false;
      sprintToggleState.wasMoving = isMoving;
    }
    return sprintToggleState.on;
  },
  /** Shield wanted this frame: right mouse / B / LB held, or (toggle mode) tapped on and tapped off. */
  blockHeld(): boolean {
    if (!access.blockToggle) {
      blockToggleState.on = false;
      return isDown('Mouse2') || isDown('KeyB');
    }
    if (blockToggleState.frame !== frameNumber) {
      blockToggleState.frame = frameNumber;
      if (game.mode === 'dead' || game.mode === 'dialog') blockToggleState.on = false;
      else if (anyPressedThisFrame(['Mouse2', 'KeyB'])) blockToggleState.on = !blockToggleState.on;
    }
    return blockToggleState.on;
  },
  /** Drop a toggled sprint / shield (death, cutscenes). */
  clearToggles() {
    sprintToggleState.on = blockToggleState.on = false;
  },
  /** Poll the gamepad now (idempotent per frame; normally automatic). */
  poll: pollGamepad,
  endFrame() {
    pressedThisFrame.clear();
    releasedThisFrame.clear();
    hasPolledThisFrame = false;
    frameNumber++;
  },
  requestLock() {
    const canvas = document.querySelector('canvas');
    // test windows (?win=NAME) never lock the pointer, so an agent's browser can't trap the owner's real mouse
    if (canvas && !input.locked && !IS_TEST_WINDOW) canvas.requestPointerLock?.()?.catch?.(() => {});
  },
};

/**
 * Label for the control that produces a virtual code, for the device in use:
 * keyGlyph('KeyE') -> 'E' (or the rebound key) on keyboard, 'Y' on a pad.
 */
export function keyGlyph(code: string): string {
  if (lastDevice() === 'pad') {
    const mapping = PLAY_MAP.find(([, c]) => c === code);
    if (mapping) return BTN_GLYPH[mapping[0]];
    if (code === 'Mouse0') return 'X';
    if (code === 'Mouse2') return 'LB';
    if (code === 'ShiftLeft') return 'L3';
  }
  return keyLabel(boundKey(code));
}

// ---------------------------------------------------------------- keyboard / mouse events
addEventListener(
  'keydown',
  (e) => {
    setDevice('kbm');
    if (capturing()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      feedCapture(e.code);
      return;
    }
    if (physicalKeyToVirtual.has(e.code)) return; // auto-repeat
    const virtualCode = translateKey(e.code);
    physicalKeyToVirtual.set(e.code, virtualCode);
    if (virtualCode) pressVirtualKey(virtualCode);
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code) || ['Space', 'Tab'].includes(virtualCode))
      e.preventDefault();
  },
  true,
);
addEventListener(
  'keyup',
  (e) => {
    const virtualCode = physicalKeyToVirtual.get(e.code);
    if (virtualCode === undefined) return;
    physicalKeyToVirtual.delete(e.code);
    if (virtualCode) releaseVirtualKey(virtualCode);
  },
  true,
);
addEventListener('blur', () => {
  for (const v of physicalKeyToVirtual.values()) if (v) releasedThisFrame.add(v);
  physicalKeyToVirtual.clear();
  keyboardHoldCount.clear();
});

addEventListener('mousedown', (e) => {
  setDevice('kbm');
  if (!input.enabled) return;
  const code = `Mouse${e.button}`;
  if (!input.locked && (e.target as HTMLElement).tagName === 'CANVAS') {
    // First click grabs the mouse; without pointer lock, dragging still turns the camera.
    input.requestLock();
    isDragging = true;
  }
  if (physicalKeyToVirtual.has(code)) return;
  physicalKeyToVirtual.set(code, code);
  pressVirtualKey(code);
});
addEventListener('mouseup', (e) => {
  const code = `Mouse${e.button}`;
  isDragging = false;
  if (!physicalKeyToVirtual.has(code)) return;
  physicalKeyToVirtual.delete(code);
  releaseVirtualKey(code);
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) setDevice('kbm');
  if (input.locked || isDragging) {
    mouseDeltaX += e.movementX;
    mouseDeltaY += e.movementY;
  }
});
addEventListener(
  'wheel',
  (e) => {
    wheelSteps += Math.sign(e.deltaY);
  },
  { passive: true },
);
document.addEventListener('pointerlockchange', () => {
  input.locked = document.pointerLockElement != null;
});
