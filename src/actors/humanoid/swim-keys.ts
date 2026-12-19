// Breaststroke keyframes for the arms and legs over one stroke (0..1). Pure data.

/** Arms: shoulder pitch (sx) and spread (sz), elbow bend (el). */
export const SWIM_ARM_KEYS: { time: number; shoulderX: number; shoulderZ: number; elbow: number }[] = [
  { time: 0, shoulderX: -2.35, shoulderZ: -0.12, elbow: -0.1 }, // glide: arms reaching out ahead
  { time: 0.3, shoulderX: -1.75, shoulderZ: -1.05, elbow: -0.5 }, // outsweep: hands part wide
  { time: 0.48, shoulderX: -0.95, shoulderZ: -0.4, elbow: -2.05 }, // insweep: elbows in, hands under the chest
  { time: 0.62, shoulderX: -1.45, shoulderZ: -0.12, elbow: -1.75 }, // hands together under the chin
  { time: 0.8, shoulderX: -2.35, shoulderZ: -0.12, elbow: -0.1 }, // shoot forward
  { time: 1, shoulderX: -2.35, shoulderZ: -0.12, elbow: -0.1 },
];
/** Legs: hip pitch (x) and spread (z), knee bend (k), foot pitch (f). */
export const SWIM_LEG_KEYS: { time: number; x: number; z: number; k: number; f: number }[] = [
  { time: 0, x: 0.12, z: 0.05, k: 0.12, f: 0.7 }, // legs long and together, toes pointed
  { time: 0.42, x: 0.1, z: 0.07, k: 0.25, f: 0.6 },
  { time: 0.6, x: -0.6, z: 0.32, k: 1.95, f: -0.35 }, // heels drawn up, knees out
  { time: 0.72, x: 0.0, z: 0.55, k: 0.45, f: 0.2 }, // the whip kick: feet sweep out and back
  { time: 0.86, x: 0.15, z: 0.04, k: 0.1, f: 0.75 }, // and snap together
  { time: 1, x: 0.12, z: 0.05, k: 0.12, f: 0.7 },
];
