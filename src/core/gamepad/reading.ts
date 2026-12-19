// Reads the active gamepad once per frame: button edges (with a fast tap sampler) and shaped analog sticks.
import { PAD_BUTTON, BUTTON_COUNT, padSettings } from './buttons';
import { setDevice } from './device';

export interface Stick {
  x: number;
  y: number;
}
export interface PadState {
  connected: boolean;
  id: string;
  buttons: boolean[];
  pressed: boolean[];
  released: boolean[];
  /** shaped (deadzone + curve), y down = +1 like the raw axes */
  ls: Stick;
  rs: Stick;
  /** raw axes for thresholds */
  lsRaw: Stick;
  rsRaw: Stick;
}
const state: PadState = {
  connected: false,
  id: '',
  buttons: Array(BUTTON_COUNT).fill(false),
  pressed: Array(BUTTON_COUNT).fill(false),
  released: Array(BUTTON_COUNT).fill(false),
  ls: { x: 0, y: 0 },
  rs: { x: 0, y: 0 },
  lsRaw: { x: 0, y: 0 },
  rsRaw: { x: 0, y: 0 },
};
let activePadIndex = -1;
/** Index of the pad in use (the last one touched), or -1. */
export const activePad = () => activePadIndex;
/** buttons seen going down by the fast sampler since the last frame */
const tappedSinceFrame: boolean[] = Array(BUTTON_COUNT).fill(false);
function isButtonDown(button: GamepadButton | undefined, i: number, wasDown: boolean) {
  // analog triggers with hysteresis so a half-pull doesn't chatter
  return (
    !!button &&
    (i === PAD_BUTTON.LT || i === PAD_BUTTON.RT
      ? button.value > (wasDown ? 0.3 : 0.5) || (button.pressed && button.value === 0)
      : button.pressed || button.value > 0.5)
  );
}
/**
 * The Gamepad API has no events: at a low frame rate a quick tap can fall between two
 * frames. A light 125 Hz sampler latches button-downs so the next frame still sees them.
 */
function sampleTaps() {
  if (activePadIndex < 0) return;
  const gamepad = listGamepads()[activePadIndex];
  if (!gamepad) return;
  for (let i = 0; i < BUTTON_COUNT; i++)
    if (!state.buttons[i] && isButtonDown(gamepad.buttons[i], i, false)) tappedSinceFrame[i] = true;
}
setInterval(sampleTaps, 8);

/** Radial deadzone with an outer deadzone and a power response curve. */
export function shape(x: number, y: number, dead: number, curve: number, out: Stick, outer = 0.07) {
  const magnitude = Math.hypot(x, y);
  if (magnitude <= dead) {
    out.x = out.y = 0;
    return out;
  }
  const deflection = Math.min(1, (magnitude - dead) / (1 - dead - outer));
  const scale = Math.pow(deflection, curve) / magnitude;
  out.x = x * scale;
  out.y = y * scale;
  return out;
}

export function listGamepads(): (Gamepad | null)[] {
  try {
    return navigator.getGamepads ? [...navigator.getGamepads()] : [];
  } catch {
    return [];
  }
}
function hasActivity(gamepad: Gamepad) {
  return gamepad.buttons.some((b) => b.pressed || b.value > 0.5) || gamepad.axes.some((a) => Math.abs(a) > 0.5);
}

/** Read the active pad (the last one touched). Call once per frame. */
export function readPad(): PadState {
  const list = listGamepads();
  // whichever pad is being used becomes the active one
  for (const candidate of list)
    if (candidate && candidate.connected && candidate.index !== activePadIndex && hasActivity(candidate)) {
      activePadIndex = candidate.index;
      break;
    }
  let gamepad = activePadIndex >= 0 ? list[activePadIndex] : null;
  if (!gamepad || !gamepad.connected) {
    gamepad = list.find((p) => p && p.connected) ?? null;
    activePadIndex = gamepad ? gamepad.index : -1;
  }
  state.connected = !!gamepad;
  if (!gamepad) {
    for (let i = 0; i < BUTTON_COUNT; i++) {
      state.released[i] = state.buttons[i];
      state.buttons[i] = false;
      state.pressed[i] = false;
    }
    state.ls.x = state.ls.y = state.rs.x = state.rs.y = 0;
    state.lsRaw.x = state.lsRaw.y = state.rsRaw.x = state.rsRaw.y = 0;
    return state;
  }
  state.id = gamepad.id;
  let anyPressed = false;
  for (let i = 0; i < BUTTON_COUNT; i++) {
    const button = gamepad.buttons[i];
    const wasDown = state.buttons[i];
    // a tap that went down and up between two frames still counts (see sampleTaps)
    const isDownNow = isButtonDown(button, i, wasDown) || tappedSinceFrame[i];
    tappedSinceFrame[i] = false;
    state.pressed[i] = isDownNow && !wasDown;
    state.released[i] = !isDownNow && wasDown;
    state.buttons[i] = isDownNow;
    if (state.pressed[i]) anyPressed = true;
  }
  state.lsRaw.x = gamepad.axes[0] ?? 0;
  state.lsRaw.y = gamepad.axes[1] ?? 0;
  state.rsRaw.x = gamepad.axes[2] ?? 0;
  state.rsRaw.y = gamepad.axes[3] ?? 0;
  shape(state.lsRaw.x, state.lsRaw.y, padSettings.moveDeadzone, padSettings.moveCurve, state.ls);
  shape(state.rsRaw.x, state.rsRaw.y, padSettings.lookDeadzone, padSettings.lookCurve, state.rs);
  if (anyPressed || Math.hypot(state.lsRaw.x, state.lsRaw.y) > 0.4 || Math.hypot(state.rsRaw.x, state.rsRaw.y) > 0.4)
    setDevice('pad');
  return state;
}
export const getPadState = () => state;
