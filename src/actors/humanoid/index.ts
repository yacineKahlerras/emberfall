// Animated character bodies (the knight, villagers, skeletons...): the Humanoid class, its poses and keyframed
// swings, footstep events and the wind. Each step of the per-frame animation lives in its own file here.
export { swapGeometry } from './geometry';
export { footEvents, emitStep } from './footsteps';
export type { Look } from './appearance';
export { IDLE_POSE, samplePose, type Pose } from './pose';
export { SWINGS, type SwingName } from './swings';
export type { AnimState } from './types';
export { Humanoid } from './humanoid';
