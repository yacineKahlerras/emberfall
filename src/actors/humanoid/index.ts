// Animated character bodies (the knight, villagers, skeletons...): the Humanoid class, its poses and keyframed
// swings, footstep events and the wind. Each step of the per-frame animation lives in its own file here.
export { swapGeometry } from './geometry';
export { footEvents, emitStep, type StepWho } from './footsteps';
export { wind, windGust } from './wind';
export type { Look } from './appearance';
export { IDLE_POSE, samplePose, type Pose } from './pose';
export { SWINGS, type SwingName } from './swings';
export type { AnimState, GaitStyle } from './types';
export { Humanoid } from './humanoid';
