// Shared types for animating a body: what the owner asks for each frame (AnimState), a gait personality,
// and the working values passed between the animation steps of one update.
import type { Pose } from './pose';

/** What the owner (player, villager, enemy) wants the body to do this frame. */
export interface AnimState {
  speed: number; // horizontal speed m/s
  grounded: boolean;
  action?: Pose | null; // attack pose override
  actionWeight?: number;
  roll?: number; // 0..1 progress, undefined when not rolling
  hurt?: number; // 0..1 flinch strength
  dead?: number; // seconds since death
  talk?: number; // >0 while talking: gestures
  combat?: boolean; // sword raised stance vs relaxed
  look?: number; // head yaw toward something interesting (radians, model space)
  block?: number; // 0..1 shield raised
  seated?: number; // 0..1 sitting astride a horse (root placed on the saddle)
  // --- optional life details (all default off, so existing callers are unchanged) ---
  lookPitch?: number; // head pitch toward the look target (+ = down)
  land?: number; // 0..1 landing squash: knees soak up the fall
  hurtDir?: number; // model-space angle the blow came from (0 front, +PI/2 the left/+X side): flinch away from it
  limp?: number; // 0..1 badly hurt: clutch the ribs, favour a leg
  fidget?: boolean; // allowed to break into idle fidgets after standing a while
  wave?: number; // 0..1 wave hello
  sit?: number; // 0..1 sitting on a bench or chair
  sitY?: number; // seat height above the root, metres (default 0.56)
  speak?: number; // 0..1 lips moving
  nod?: number; // extra head nod (+ = down), e.g. a listener agreeing
  sprint?: number; // 0..1 extra forward lean when sprinting
  // --- swimming (all optional) ---
  swim?: number; // 0..1 blend into the swimming body: pitched forward in the water, arms and legs stroking
  stroke?: number; // 0..1 breaststroke phase: 0 glide, ~0.3 outsweep, ~0.5 hands under the chin, ~0.65 kick, 0.8 reach
  swimMove?: number; // 0 treading water on the spot .. 1 stroking forward
}

/** Per-character gait personality. */
export interface GaitStyle {
  stoop: number;
  swing: number;
  bounce: number;
  cadence: number;
}

/** Where one foot is in the gait cycle: forward offset, lift, toe pitch, and whether it is on the ground. */
export interface FootPhase {
  z: number;
  lift: number;
  pitch: number;
  planted: boolean;
}

/** Working values for one Humanoid.update(), filled in step by step (see humanoid.ts for the order). */
export interface AnimFrame {
  state: AnimState;
  /** 0..1 how strongly an action pose overrides the body. */
  actionWeight: number;
  /** Smoothed speed in body-lengths (speed / scale), m/s. */
  speed: number;
  /** 0..1 walking vs standing. */
  walkAmount: number;
  /** 0..1 jogging into a full run. */
  runAmount: number;
  limp: number;
  /** 0..1 sitting on a bench (never while dead or rolling). */
  sitAmount: number;
  /** Fraction of the gait cycle a foot is on the ground. */
  stanceFraction: number;
  /** Right foot [0] and left foot [1]. */
  feet: FootPhase[];
  /** +1 when the left foot is forward, -1 when the right is. */
  strideSwing: number;
  /** Holding a longsword (iron or rusty). */
  hasBlade: boolean;
  /** Holding a longsword or a staff. */
  isArmed: boolean;
  /** 0..1 shield raised. */
  blockAmount: number;
  /** 0..1 waving hello. */
  waveAmount: number;
  /** Extra head nod (+ = down) built up by talking, limping, hurting, speaking. */
  nod: number;
  /** The upper-body pose the body is easing toward this frame. */
  target: Pose;
  /** Breathing offset added to the chest and arms. */
  breathe: number;
  /** Vertical speed of the hips (drives the carried blade's bounce and the plume). */
  hipVelocity: number;
  /** 0..1 sitting astride a horse. */
  seatAmount: number;
}
