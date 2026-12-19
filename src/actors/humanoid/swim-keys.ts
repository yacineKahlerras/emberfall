// Breaststroke keyframes for the arms and legs over one stroke (0..1). Pure data.

/** Arms: shoulder pitch (sx) and spread (sz), elbow bend (el). */
export const SWIM_ARM_KEYS: { t: number; sx: number; sz: number; el: number }[] = [
  { t: 0, sx: -2.35, sz: -0.12, el: -0.1 }, // glide: arms reaching out ahead
  { t: 0.3, sx: -1.75, sz: -1.05, el: -0.5 }, // outsweep: hands part wide
  { t: 0.48, sx: -0.95, sz: -0.4, el: -2.05 }, // insweep: elbows in, hands under the chest
  { t: 0.62, sx: -1.45, sz: -0.12, el: -1.75 }, // hands together under the chin
  { t: 0.8, sx: -2.35, sz: -0.12, el: -0.1 }, // shoot forward
  { t: 1, sx: -2.35, sz: -0.12, el: -0.1 },
];
/** Legs: hip pitch (x) and spread (z), knee bend (k), foot pitch (f). */
export const SWIM_LEG_KEYS: { t: number; x: number; z: number; k: number; f: number }[] = [
  { t: 0, x: 0.12, z: 0.05, k: 0.12, f: 0.7 }, // legs long and together, toes pointed
  { t: 0.42, x: 0.1, z: 0.07, k: 0.25, f: 0.6 },
  { t: 0.6, x: -0.6, z: 0.32, k: 1.95, f: -0.35 }, // heels drawn up, knees out
  { t: 0.72, x: 0.0, z: 0.55, k: 0.45, f: 0.2 }, // the whip kick: feet sweep out and back
  { t: 0.86, x: 0.15, z: 0.04, k: 0.1, f: 0.75 }, // and snap together
  { t: 1, x: 0.12, z: 0.05, k: 0.12, f: 0.7 },
];
