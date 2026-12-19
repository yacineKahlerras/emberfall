// Gamepad device layer (standard mapping): stick shaping, button edges, rumble,
// last-used-device tracking and d-pad focus navigation for HTML menus.
// input.ts turns this into the virtual key codes gameplay reads.

export type Device = 'kbm' | 'pad';

/** Standard-mapping button indices. */
export const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  BACK: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
  HOME: 16,
} as const;
/** Xbox-style glyph names, by button index. */
export const BTN_GLYPH = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Menu',
  'L3',
  'R3',
  'D-pad ↑',
  'D-pad ↓',
  'D-pad ←',
  'D-pad →',
  'Home',
];

/** Tunables (a pause-menu slider could drive these). */
export const padSettings = {
  moveDeadzone: 0.18,
  lookDeadzone: 0.12,
  /** response exponent: >1 gives finer control near the centre */
  moveCurve: 1.2,
  lookCurve: 1.7,
  /** camera turn speed at full deflection, radians per second */
  yawRate: 3.0,
  pitchRate: 1.6,
  /** 0..1 */
  rumble: 1,
};

// ---------------------------------------------------------------- device
let device: Device = 'kbm';
const devListeners = new Set<(d: Device) => void>();
export const lastDevice = () => device;
export function setDevice(d: Device) {
  if (d === device) return;
  device = d;
  document.body?.classList.toggle('pad-mode', d === 'pad');
  if (d === 'kbm') clearFocus();
  for (const f of devListeners) f(d);
}
export function onDeviceChange(f: (d: Device) => void) {
  devListeners.add(f);
  return () => devListeners.delete(f);
}

// ---------------------------------------------------------------- reading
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
const N = 17;
const state: PadState = {
  connected: false,
  id: '',
  buttons: Array(N).fill(false),
  pressed: Array(N).fill(false),
  released: Array(N).fill(false),
  ls: { x: 0, y: 0 },
  rs: { x: 0, y: 0 },
  lsRaw: { x: 0, y: 0 },
  rsRaw: { x: 0, y: 0 },
};
let active = -1;
/** buttons seen going down by the fast sampler since the last frame */
const taps: boolean[] = Array(N).fill(false);
function isDown(b: GamepadButton | undefined, i: number, was: boolean) {
  // analog triggers with hysteresis so a half-pull doesn't chatter
  return (
    !!b &&
    (i === BTN.LT || i === BTN.RT
      ? b.value > (was ? 0.3 : 0.5) || (b.pressed && b.value === 0)
      : b.pressed || b.value > 0.5)
  );
}
/**
 * The Gamepad API has no events: at a low frame rate a quick tap can fall between two
 * frames. A light 125 Hz sampler latches button-downs so the next frame still sees them.
 */
function sampleTaps() {
  if (active < 0) return;
  const g = pads()[active];
  if (!g) return;
  for (let i = 0; i < N; i++) if (!state.buttons[i] && isDown(g.buttons[i], i, false)) taps[i] = true;
}
setInterval(sampleTaps, 8);

/** Radial deadzone with an outer deadzone and a power response curve. */
export function shape(x: number, y: number, dead: number, curve: number, out: Stick, outer = 0.07) {
  const m = Math.hypot(x, y);
  if (m <= dead) {
    out.x = out.y = 0;
    return out;
  }
  const k = Math.min(1, (m - dead) / (1 - dead - outer));
  const s = Math.pow(k, curve) / m;
  out.x = x * s;
  out.y = y * s;
  return out;
}

function pads(): (Gamepad | null)[] {
  try {
    return navigator.getGamepads ? [...navigator.getGamepads()] : [];
  } catch {
    return [];
  }
}
function activity(g: Gamepad) {
  return g.buttons.some((b) => b.pressed || b.value > 0.5) || g.axes.some((a) => Math.abs(a) > 0.5);
}

/** Read the active pad (the last one touched). Call once per frame. */
export function readPad(): PadState {
  const list = pads();
  // whichever pad is being used becomes the active one
  for (const g of list)
    if (g && g.connected && g.index !== active && activity(g)) {
      active = g.index;
      break;
    }
  let g = active >= 0 ? list[active] : null;
  if (!g || !g.connected) {
    g = list.find((p) => p && p.connected) ?? null;
    active = g ? g.index : -1;
  }
  state.connected = !!g;
  if (!g) {
    for (let i = 0; i < N; i++) {
      state.released[i] = state.buttons[i];
      state.buttons[i] = false;
      state.pressed[i] = false;
    }
    state.ls.x = state.ls.y = state.rs.x = state.rs.y = 0;
    state.lsRaw.x = state.lsRaw.y = state.rsRaw.x = state.rsRaw.y = 0;
    return state;
  }
  state.id = g.id;
  let any = false;
  for (let i = 0; i < N; i++) {
    const b = g.buttons[i];
    const was = state.buttons[i];
    // a tap that went down and up between two frames still counts (see sampleTaps)
    const now = isDown(b, i, was) || taps[i];
    taps[i] = false;
    state.pressed[i] = now && !was;
    state.released[i] = !now && was;
    state.buttons[i] = now;
    if (state.pressed[i]) any = true;
  }
  state.lsRaw.x = g.axes[0] ?? 0;
  state.lsRaw.y = g.axes[1] ?? 0;
  state.rsRaw.x = g.axes[2] ?? 0;
  state.rsRaw.y = g.axes[3] ?? 0;
  shape(state.lsRaw.x, state.lsRaw.y, padSettings.moveDeadzone, padSettings.moveCurve, state.ls);
  shape(state.rsRaw.x, state.rsRaw.y, padSettings.lookDeadzone, padSettings.lookCurve, state.rs);
  if (any || Math.hypot(state.lsRaw.x, state.lsRaw.y) > 0.4 || Math.hypot(state.rsRaw.x, state.rsRaw.y) > 0.4)
    setDevice('pad');
  return state;
}
export const padState = () => state;

// ---------------------------------------------------------------- rumble
type Actuator = { playEffect?: (t: string, p: Record<string, number>) => Promise<unknown> };
/**
 * Dual-motor rumble on the active pad (no-op on keyboard, or where unsupported).
 * strong = low-frequency motor, weak = high-frequency motor, both 0..1.
 */
export function rumble(strong: number, weak: number, ms: number) {
  if (device !== 'pad' || active < 0 || padSettings.rumble <= 0) return;
  const g = pads()[active];
  const act = (g as unknown as { vibrationActuator?: Actuator } | null)?.vibrationActuator;
  const k = padSettings.rumble;
  act
    ?.playEffect?.('dual-rumble', {
      startDelay: 0,
      duration: Math.max(0, Math.min(5000, ms)),
      strongMagnitude: Math.max(0, Math.min(1, strong * k)),
      weakMagnitude: Math.max(0, Math.min(1, weak * k)),
    })
    ?.catch?.(() => {});
}

// ---------------------------------------------------------------- menu focus navigation
/** Panels a pad can drive, most specific first. */
const PANELS = ['#pause', '#shop', '#worldmap', '#victory', '#start'];
const FOCUSABLE = '[data-act], .ware, input, select, .mpin.shrine[role=button], button, [data-pad]';

function shown(el: Element) {
  if (!(el as HTMLElement).isConnected || el.getClientRects().length === 0) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none';
}
/** The open menu panel, if any. */
export function openPanel(): HTMLElement | null {
  for (const s of PANELS) {
    const el = document.querySelector<HTMLElement>(s);
    if (el && !el.classList.contains('hidden') && shown(el)) return el;
  }
  return null;
}
function focusables(panel: HTMLElement): HTMLElement[] {
  const all = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
  return all.filter((el) => {
    if ((el as HTMLButtonElement).disabled || el.closest('.hidden') || !shown(el)) return false;
    // a [data-act] button inside a [data-act] wrapper: keep only the innermost
    return !all.some((o) => o !== el && el.contains(o) && o.matches(FOCUSABLE));
  });
}

let focused: HTMLElement | null = null;
let focusPanel: HTMLElement | null = null;
let lastRect: DOMRect | null = null;
let style: HTMLStyleElement | null = null;

function ensureStyle() {
  if (style) return;
  style = document.createElement('style');
  style.textContent = `
    body.pad-mode .pad-focus { outline: 2px solid #ffcf6a !important; outline-offset: 3px; box-shadow: 0 0 18px rgba(255, 170, 60, 0.55) !important; border-radius: 5px; }
    body.pad-mode .prow.pad-focus-row { background: rgba(255, 200, 110, 0.1); border-radius: 5px; }
    body.pad-mode .mpin.shrine.pad-focus i { transform: scale(1.5); }
  `;
  document.head.appendChild(style);
}
function clearFocus() {
  focused?.classList.remove('pad-focus');
  focused?.closest('.prow')?.classList.remove('pad-focus-row');
  focused = null;
}
function setFocus(el: HTMLElement | null) {
  if (el === focused) return;
  clearFocus();
  focused = el;
  if (!el) return;
  ensureStyle();
  el.classList.add('pad-focus');
  el.closest('.prow')?.classList.add('pad-focus-row');
  lastRect = el.getBoundingClientRect();
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** Best first focus in a freshly opened panel. */
function defaultFocus(list: HTMLElement[]) {
  return (
    list.find((e) => e.matches('[data-act="resume"], .primary, #play, #victory-close')) ??
    list.find((e) => e.matches('.ware:not(.off)')) ??
    list.find((e) => !e.matches('[id$="-close"]')) ??
    list[0] ??
    null
  );
}
function center(r: DOMRect) {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Spatial move: the nearest focusable in that direction, favouring ones that overlap it sideways. */
function moveFocus(dx: number, dy: number, list: HTMLElement[]) {
  if (!focused) {
    setFocus(defaultFocus(list));
    return;
  }
  // a control inside a settings row navigates as the whole row
  const box = (el: HTMLElement) => (el.closest('.prow') ?? el).getBoundingClientRect();
  const r = box(focused);
  const c = center(r);
  let best: HTMLElement | null = null,
    bestS = Infinity;
  for (const el of list) {
    if (el === focused) continue;
    const o = box(el);
    const oc = center(o);
    // must lie ahead: centre past ours along the move direction
    if ((oc.x - c.x) * dx + (oc.y - c.y) * dy < 4) continue;
    // edge-to-edge distance along the move, and the sideways gap between the two boxes (0 if they overlap)
    const along = dy ? (dy > 0 ? o.top - r.bottom : r.top - o.bottom) : dx > 0 ? o.left - r.right : r.left - o.right;
    const gap = dy ? Math.max(0, o.left - r.right, r.left - o.right) : Math.max(0, o.top - r.bottom, r.top - o.bottom);
    const off = dy ? Math.abs(oc.x - c.x) : Math.abs(oc.y - c.y);
    const s = Math.max(0, along) + gap * 4 + off * 0.05;
    if (s < bestS) {
      bestS = s;
      best = el;
    }
  }
  if (best) setFocus(best);
}

function fire(el: HTMLElement, type: string) {
  el.dispatchEvent(new Event(type, { bubbles: true }));
}
/** Left/right on a slider or dropdown changes its value instead of moving focus. Returns true if handled. */
function adjust(el: HTMLElement, dir: number) {
  if (el instanceof HTMLInputElement && el.type === 'range') {
    const step = parseFloat(el.step) || 1;
    const min = parseFloat(el.min),
      max = parseFloat(el.max);
    const v = Math.min(max, Math.max(min, parseFloat(el.value) + dir * step));
    el.value = String(Math.round(v / step) * step);
    fire(el, 'input');
    fire(el, 'change');
    return true;
  }
  if (el instanceof HTMLSelectElement) {
    const i = Math.min(el.options.length - 1, Math.max(0, el.selectedIndex + dir));
    if (i !== el.selectedIndex) {
      el.selectedIndex = i;
      fire(el, 'input');
      fire(el, 'change');
    }
    return true;
  }
  return false;
}
function activate(el: HTMLElement) {
  if (el instanceof HTMLSelectElement) {
    el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
    fire(el, 'input');
    fire(el, 'change');
    return;
  }
  if (el instanceof HTMLInputElement && el.type === 'range') return;
  el.click();
}

let navDir = '';
let navT = 0;
/**
 * Drive the open panel with the pad: d-pad / left stick move focus (or change a slider),
 * A activates, right stick scrolls. `ok(i)` says whether button i may act this frame.
 */
export function menuNav(pad: PadState, dt: number, ok: (i: number) => boolean) {
  const panel = openPanel();
  if (!panel) {
    if (focused) clearFocus();
    focusPanel = null;
    return;
  }
  const list = focusables(panel);
  if (panel !== focusPanel) {
    focusPanel = panel;
    clearFocus();
    lastRect = null;
  }
  if (focused && !list.includes(focused)) {
    // the panel re-rendered (shop after a purchase): land on whatever now sits where we were
    clearFocus();
    if (lastRect) {
      const c = center(lastRect);
      let best: HTMLElement | null = null,
        bd = Infinity;
      for (const el of list) {
        const o = center(el.getBoundingClientRect());
        const d = Math.hypot(o.x - c.x, o.y - c.y);
        if (d < bd) {
          bd = d;
          best = el;
        }
      }
      setFocus(best);
    }
  }
  if (device === 'pad' && !focused) setFocus(defaultFocus(list));

  // direction from the d-pad, or the left stick past a threshold
  let dx = 0,
    dy = 0;
  if (ok(BTN.UP) && pad.buttons[BTN.UP]) dy = -1;
  else if (ok(BTN.DOWN) && pad.buttons[BTN.DOWN]) dy = 1;
  else if (ok(BTN.LEFT) && pad.buttons[BTN.LEFT]) dx = -1;
  else if (ok(BTN.RIGHT) && pad.buttons[BTN.RIGHT]) dx = 1;
  else {
    const { x, y } = pad.lsRaw;
    if (Math.hypot(x, y) > 0.6) {
      if (Math.abs(x) > Math.abs(y)) dx = Math.sign(x);
      else dy = Math.sign(y);
    }
  }
  const dir = dx || dy ? `${dx},${dy}` : '';
  let step = false;
  if (dir !== navDir) {
    navDir = dir;
    navT = 0.38;
    step = !!dir;
  } else if (dir) {
    navT -= dt;
    if (navT <= 0) {
      navT = 0.1;
      step = true;
    }
  }
  if (step) {
    if (!(dx && focused && adjust(focused, dx))) moveFocus(dx, dy, list);
  }
  if (focused && ok(BTN.A) && pad.pressed[BTN.A]) activate(focused);

  // right stick scrolls a long panel (the pause card)
  if (Math.abs(pad.rs.y) > 0) {
    const sc = [panel, ...panel.querySelectorAll<HTMLElement>('*')].find(
      (e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY),
    );
    sc?.scrollBy(0, pad.rs.y * 900 * dt);
  }
}
/** Forget menu focus (called when play resumes). */
export function resetNav() {
  clearFocus();
  focusPanel = null;
  lastRect = null;
  navDir = '';
}
/** The element the pad currently has focused in a menu (for custom panels). */
export const padFocused = () => focused;
