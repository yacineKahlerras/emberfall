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
  BTN,
  BTN_GLYPH,
  type PadState,
} from './gamepad';
import { game } from '../game/state';

export { rumble, lastDevice, onDeviceChange, padSettings, padFocused } from './gamepad';
export {
  bindings,
  rebind,
  resetBindings,
  captureKey,
  cancelCapture,
  onBindingsChange,
  keyLabel,
  ACTIONS,
} from './bindings';

/** virtual code -> how many keyboard keys / mouse buttons hold it */
const kbDown = new Map<string, number>();
/** physical key -> the virtual code it produced when it went down */
const physHeld = new Map<string, string>();
/** virtual codes held by the gamepad */
const padDown = new Set<string>();
const pressedThisFrame = new Set<string>();
const releasedThisFrame = new Set<string>();
let mouseDX = 0,
  mouseDY = 0,
  wheel = 0;
let padDX = 0,
  padDY = 0,
  flick = 0,
  recentre = false;
let dragging = false;

const isDown = (code: string) => (kbDown.get(code) ?? 0) > 0 || padDown.has(code);
function kbPress(v: string) {
  if (!isDown(v)) pressedThisFrame.add(v);
  kbDown.set(v, (kbDown.get(v) ?? 0) + 1);
}
function kbRelease(v: string) {
  const n = (kbDown.get(v) ?? 0) - 1;
  if (n > 0) {
    kbDown.set(v, n);
    return;
  }
  kbDown.delete(v);
  if (!padDown.has(v)) releasedThisFrame.add(v);
}

/** Gamepad buttons -> virtual codes during play. */
export const PLAY_MAP: [number, string][] = [
  [BTN.A, 'Space'], // jump · advance dialog
  [BTN.B, 'KeyQ'], // dodge roll
  [BTN.X, 'KeyF'], // attack (hold = charge)
  [BTN.Y, 'KeyE'], // interact · mount / dismount
  [BTN.LB, 'KeyB'], // shield / parry
  [BTN.RB, 'KeyT'], // lock on
  [BTN.RT, 'Digit1'], // Ember Bolt
  [BTN.LT, 'Digit2'], // Leap Slam
  [BTN.UP, 'Digit3'], // Flame Nova
  [BTN.DOWN, 'Digit4'], // potion
  [BTN.LEFT, 'KeyG'], // whistle for the horse
  [BTN.RIGHT, 'Slash'], // show / hide the controls card
  [BTN.START, 'Escape'], // pause
  [BTN.BACK, 'KeyM'], // map
];
/**
 * In menus B and Start back out, View closes the map. The pause menu closes on Escape;
 * the map and shop close on Tab (Escape there would close them and, in the same frame,
 * open the pause menu, since updatePause runs after updateMenus).
 */
function uiBack() {
  const id = openPanel()?.id;
  return id === 'pause' ? 'Escape' : id === 'worldmap' || id === 'shop' ? 'Tab' : '';
}

// ---------------------------------------------------------------- gamepad poll
const moveStick = { x: 0, y: 0 };
let polled = false;
let lastT = performance.now();
let ctx: 'play' | 'ui' = 'play';
/** buttons held across a play <-> menu switch act only after being let go */
const held = new Set<number>();
let sprintLatch = false;
let flickArmed = true;
let turnHold = 0;

function uiContext() {
  if (game.mode === 'menu' || game.mode === 'start') return true;
  const v = document.getElementById('victory');
  return !!v && !v.classList.contains('hidden');
}

function poll() {
  if (polled) return;
  polled = true;
  const now = performance.now();
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const pad = readPad();
  const want = new Set<string>();
  moveStick.x = moveStick.y = 0;
  if (pad.connected) {
    const c = uiContext() ? 'ui' : 'play';
    if (c !== ctx) {
      ctx = c;
      if (c === 'play') resetNav();
      for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]) held.add(i);
      sprintLatch = false;
    }
    for (const i of [...held]) if (!pad.buttons[i]) held.delete(i);
    const ok = (i: number) => !held.has(i);
    if (ctx === 'play') playPad(pad, dt, ok, want);
    else {
      if ((ok(BTN.B) && pad.buttons[BTN.B]) || (ok(BTN.START) && pad.buttons[BTN.START])) {
        const c = uiBack();
        if (c) want.add(c);
      }
      if (ok(BTN.BACK) && pad.buttons[BTN.BACK]) want.add('KeyM');
      menuNav(pad, dt, ok);
    }
  }
  for (const code of want)
    if (!padDown.has(code)) {
      if (!isDown(code)) pressedThisFrame.add(code);
      padDown.add(code);
    }
  for (const code of [...padDown])
    if (!want.has(code)) {
      padDown.delete(code);
      if (!isDown(code)) releasedThisFrame.add(code);
    }
}

function playPad(pad: PadState, dt: number, ok: (i: number) => boolean, want: Set<string>) {
  for (const [i, code] of PLAY_MAP) if (ok(i) && pad.buttons[i]) want.add(code);
  // left stick: analog movement, plus WASD virtual keys for code that reads keys
  moveStick.x = pad.ls.x;
  moveStick.y = -pad.ls.y;
  if (moveStick.y > 0.45) want.add('KeyW');
  if (moveStick.y < -0.45) want.add('KeyS');
  if (moveStick.x > 0.45) want.add('KeyD');
  if (moveStick.x < -0.45) want.add('KeyA');
  // L3 latches sprint until the stick comes back to centre
  const mag = Math.hypot(pad.lsRaw.x, pad.lsRaw.y);
  if (ok(BTN.L3) && pad.pressed[BTN.L3]) sprintLatch = !sprintLatch;
  if (mag < 0.25) sprintLatch = false;
  if (sprintLatch) want.add('ShiftLeft');
  // right stick: camera, in mouse-pixel units so camera.ts applies it like the mouse.
  // Held hard over, the turn speeds up a little for quick 180s.
  const SENS = 0.0024; // camera.ts radians per pixel
  turnHold = Math.abs(pad.rsRaw.x) > 0.93 ? turnHold + dt : 0;
  const boost = 1 + Math.min(0.5, Math.max(0, turnHold - 0.25) * 1.2);
  padDX += (pad.rs.x * padSettings.yawRate * boost * dt) / SENS;
  padDY += (pad.rs.y * padSettings.pitchRate * dt) / SENS;
  // a flick of the right stick (for switching lock-on targets)
  if (flickArmed && Math.abs(pad.rsRaw.x) > 0.75) {
    flick = Math.sign(pad.rsRaw.x);
    flickArmed = false;
  } else if (Math.abs(pad.rsRaw.x) < 0.35) flickArmed = true;
  if (ok(BTN.R3) && pad.pressed[BTN.R3]) recentre = true;
}

// Poll before the game's frame: this rAF is registered while modules load, before main.ts
// registers its loop, so it runs first each tick. input.poll() at the top of the frame also works.
const loop = () => {
  poll();
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

// ---------------------------------------------------------------- accessibility: hold or toggle
/** Pause-menu settings: Shift (sprint) and block act on hold (default) or as a toggle. */
export const access = { sprintToggle: false, blockToggle: false };
let frameNo = 0;
const sprintL = { on: false, f: -1, moving: false };
const blockL = { on: false, f: -1 };
const anyPressed = (codes: string[]) => codes.some((c) => pressedThisFrame.has(c));

// ---------------------------------------------------------------- public API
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
    const m = Math.hypot(x, y) || 1;
    return { x: x / m, y: y / m };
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
    const inv = input.invertY ? -1 : 1;
    const ps = input.sens * input.padSens;
    const r = {
      dx: mouseDX * input.sens + padDX * ps,
      dy: (mouseDY * input.sens + padDY * ps) * inv,
      wheel,
      padDx: padDX * ps,
      flick,
      recentre,
    };
    mouseDX = mouseDY = wheel = padDX = padDY = flick = 0;
    recentre = false;
    return r;
  },
  /**
   * Sprint wanted this frame: Shift held, or (toggle mode) Shift tapped once; the toggle lets go when
   * you stop moving. The pad's L3 already latches, so a pad always reads the button as is.
   */
  sprintHeld(): boolean {
    const held = isDown('ShiftLeft') || isDown('ShiftRight');
    if (!access.sprintToggle || lastDevice() === 'pad') {
      sprintL.on = false;
      return held;
    }
    if (sprintL.f !== frameNo) {
      sprintL.f = frameNo;
      const a = input.moveAxis,
        moving = Math.hypot(a.x, a.y) > 0.1;
      if (anyPressed(['ShiftLeft', 'ShiftRight'])) sprintL.on = !sprintL.on;
      else if (sprintL.moving && !moving) sprintL.on = false;
      sprintL.moving = moving;
    }
    return sprintL.on;
  },
  /** Shield wanted this frame: right mouse / B / LB held, or (toggle mode) tapped on and tapped off. */
  blockHeld(): boolean {
    if (!access.blockToggle) {
      blockL.on = false;
      return isDown('Mouse2') || isDown('KeyB');
    }
    if (blockL.f !== frameNo) {
      blockL.f = frameNo;
      if (game.mode === 'dead' || game.mode === 'dialog') blockL.on = false;
      else if (anyPressed(['Mouse2', 'KeyB'])) blockL.on = !blockL.on;
    }
    return blockL.on;
  },
  /** Drop a toggled sprint / shield (death, cutscenes). */
  clearToggles() {
    sprintL.on = blockL.on = false;
  },
  /** Poll the gamepad now (idempotent per frame; normally automatic). */
  poll,
  endFrame() {
    pressedThisFrame.clear();
    releasedThisFrame.clear();
    polled = false;
    frameNo++;
  },
  requestLock() {
    const el = document.querySelector('canvas');
    if (el && !input.locked) el.requestPointerLock?.()?.catch?.(() => {});
  },
};

/**
 * Label for the control that produces a virtual code, for the device in use:
 * keyGlyph('KeyE') -> 'E' (or the rebound key) on keyboard, 'Y' on a pad.
 */
export function keyGlyph(code: string): string {
  if (lastDevice() === 'pad') {
    const m = PLAY_MAP.find(([, c]) => c === code);
    if (m) return BTN_GLYPH[m[0]];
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
    if (physHeld.has(e.code)) return; // auto-repeat
    const v = translateKey(e.code);
    physHeld.set(e.code, v);
    if (v) kbPress(v);
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code) || ['Space', 'Tab'].includes(v))
      e.preventDefault();
  },
  true,
);
addEventListener(
  'keyup',
  (e) => {
    const v = physHeld.get(e.code);
    if (v === undefined) return;
    physHeld.delete(e.code);
    if (v) kbRelease(v);
  },
  true,
);
addEventListener('blur', () => {
  for (const v of physHeld.values()) if (v) releasedThisFrame.add(v);
  physHeld.clear();
  kbDown.clear();
});

addEventListener('mousedown', (e) => {
  setDevice('kbm');
  if (!input.enabled) return;
  const code = `Mouse${e.button}`;
  if (!input.locked && (e.target as HTMLElement).tagName === 'CANVAS') {
    // First click grabs the mouse; without pointer lock, dragging still turns the camera.
    input.requestLock();
    dragging = true;
  }
  if (physHeld.has(code)) return;
  physHeld.set(code, code);
  kbPress(code);
});
addEventListener('mouseup', (e) => {
  const code = `Mouse${e.button}`;
  dragging = false;
  if (!physHeld.has(code)) return;
  physHeld.delete(code);
  kbRelease(code);
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) setDevice('kbm');
  if (input.locked || dragging) {
    mouseDX += e.movementX;
    mouseDY += e.movementY;
  }
});
addEventListener(
  'wheel',
  (e) => {
    wheel += Math.sign(e.deltaY);
  },
  { passive: true },
);
document.addEventListener('pointerlockchange', () => {
  input.locked = document.pointerLockElement != null;
});
