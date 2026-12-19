// Gamepad constants and tunables: standard-mapping button indices, their glyph names, and stick/rumble settings.

export type Device = 'kbm' | 'pad';

/** Standard-mapping button indices. */
export const PAD_BUTTON = {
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
/** How many buttons the standard mapping has. */
export const BUTTON_COUNT = 17;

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
