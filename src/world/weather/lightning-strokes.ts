// The flash patterns of a lightning strike: each one a list of strokes [delay s, strength].

// ---------- the flash envelope: [delay s, strength] of the strokes in one strike ----------
export const STROKE_PATTERNS: [number, number][][] = [
  [
    [0, 1],
    [0.08, 0.45],
    [0.17, 0.85],
    [0.34, 0.3],
  ],
  [
    [0, 0.9],
    [0.11, 0.7],
    [0.21, 0.25],
  ],
  [
    [0, 1],
    [0.06, 0.3],
    [0.13, 0.95],
    [0.24, 0.55],
    [0.45, 0.25],
  ],
];
