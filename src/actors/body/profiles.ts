// Lathe profiles for body parts ([y, radius] pairs, bone-local, bottom to top). Pure data.

export const THIGH_PROFILE: [number, number][] = [
  [-0.47, 0],
  [-0.455, 0.05],
  [-0.42, 0.064],
  [-0.3, 0.079],
  [-0.14, 0.094],
  [-0.02, 0.1],
  [0.05, 0.08],
  [0.08, 0],
];
export const CALF_PROFILE: [number, number][] = [
  [-0.42, 0],
  [-0.41, 0.046],
  [-0.36, 0.048],
  [-0.24, 0.062],
  [-0.12, 0.074],
  [-0.03, 0.068],
  [0.03, 0.06],
  [0.06, 0],
];
export const UPPER_ARM_PROFILE: [number, number][] = [
  [-0.4, 0],
  [-0.385, 0.047],
  [-0.32, 0.054],
  [-0.18, 0.062],
  [-0.05, 0.072],
  [0.03, 0.068],
  [0.075, 0],
];
export const FOREARM_PROFILE: [number, number][] = [
  [-0.33, 0],
  [-0.32, 0.036],
  [-0.27, 0.04],
  [-0.15, 0.054],
  [-0.04, 0.056],
  [0.03, 0.048],
  [0.06, 0],
];
export const TORSO_PROFILE: [number, number][] = [
  [-0.06, 0],
  [-0.02, 0.15],
  [0.08, 0.158],
  [0.2, 0.15],
  [0.32, 0.168],
  [0.44, 0.188],
  [0.53, 0.176],
  [0.59, 0.12],
  [0.62, 0.065],
  [0.64, 0],
];
export const HEAD_PROFILE: [number, number][] = [
  [0.02, 0],
  [0.04, 0.07],
  [0.09, 0.13],
  [0.16, 0.172],
  [0.25, 0.186],
  [0.33, 0.168],
  [0.39, 0.12],
  [0.425, 0.05],
  [0.43, 0],
];
export const skirtProfile = (length: number, flare: number): [number, number][] => [
  [-length, 0],
  [-length + 0.001, 0.19 + flare],
  [-length * 0.6, 0.19 + flare * 0.7],
  [-length * 0.25, 0.185 + flare * 0.3],
  [0.04, 0.17],
  [0.08, 0],
];
