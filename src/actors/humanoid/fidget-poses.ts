// Idle fidget animations (look around, roll the shoulders, stretch, check the blade, shift weight). Pure data.
import type { Pose } from './pose';

/** Idle fidget keys: partial poses over the base pose, plus head yaw / pitch / roll. */
export type FidgetKeyframe = { t: number; p: Partial<Pose>; headYaw?: number; headPitch?: number; headRoll?: number };
export const FIDGETS: Record<'look' | 'shoulders' | 'stretch' | 'sword' | 'shift', FidgetKeyframe[]> = {
  // a slow look around, the shoulders following the head
  look: [
    { t: 0, p: {} },
    { t: 0.16, p: { ty: 0.14 }, headYaw: 0.9, headPitch: 0.04 },
    { t: 0.4, p: { ty: 0.16 }, headYaw: 0.95, headPitch: -0.06 },
    { t: 0.6, p: { ty: -0.14 }, headYaw: -0.85, headPitch: 0 },
    { t: 0.84, p: { ty: -0.15 }, headYaw: -0.9, headPitch: 0.08 },
    { t: 1, p: {} },
  ],
  // shrug and roll the shoulders, a crick of the neck
  shoulders: [
    { t: 0, p: {} },
    {
      t: 0.22,
      p: { crouch: -0.03, sz: -0.32, lz: 0.42, tp: -0.07, sx: 0.1, lx: 0.1 },
      headRoll: 0.22,
      headPitch: -0.05,
    },
    {
      t: 0.45,
      p: { crouch: 0.012, sz: -0.06, lz: 0.08, tp: 0.07, sx: -0.15, lx: -0.15 },
      headRoll: -0.28,
      headPitch: 0.12,
    },
    { t: 0.68, p: { crouch: -0.02, sz: -0.26, lz: 0.36, tp: -0.03 }, headRoll: 0.12 },
    { t: 1, p: {} },
  ],
  // arms up over the head, back arched, up on the toes
  stretch: [
    { t: 0, p: {} },
    {
      t: 0.3,
      p: {
        sx: -2.85,
        sy: 0.1,
        sz: 0.18,
        el: -0.55,
        wr: 0.3,
        lx: -2.85,
        ly: -0.1,
        lz: -0.18,
        lel: -0.55,
        tp: -0.2,
        ty: 0,
        hy: 0,
        crouch: -0.045,
        stance: 0.25,
      },
      headPitch: -0.35,
    },
    {
      t: 0.62,
      p: {
        sx: -2.95,
        sz: 0.1,
        el: -0.35,
        lx: -2.95,
        lz: -0.1,
        lel: -0.35,
        tp: -0.24,
        ty: 0,
        hy: 0,
        crouch: -0.05,
        stance: 0.25,
      },
      headPitch: -0.42,
      headRoll: 0.1,
    },
    { t: 1, p: {} },
  ],
  // lift the blade to eye level, turn it to catch the light, check the edge
  sword: [
    { t: 0, p: {} },
    {
      t: 0.24,
      p: { sx: -1.0, sy: 0.55, sz: -0.05, el: -1.95, wr: 1.55, wt: 0, ty: 0.05, tp: 0.02 },
      headYaw: -0.3,
      headPitch: -0.12,
    },
    {
      t: 0.5,
      p: { sx: -1.05, sy: 0.6, el: -1.95, wr: 1.5, wt: 1.1 },
      headYaw: -0.32,
      headPitch: -0.18,
      headRoll: 0.12,
    },
    { t: 0.72, p: { sx: -1.0, sy: 0.55, el: -1.9, wr: 1.6, wt: -0.6 }, headYaw: -0.28, headPitch: -0.1 },
    { t: 1, p: {} },
  ],
  // shift the weight, swap the lead foot
  shift: [
    { t: 0, p: {} },
    { t: 0.3, p: { hy: -0.15, ty: -0.12, tr: 0.05, crouch: 0.02 }, headRoll: -0.08 },
    { t: 0.75, p: { hy: -0.18, ty: -0.1, tr: 0.06, crouch: 0.015 }, headYaw: 0.3 },
    { t: 1, p: {} },
  ],
};
/** How long each fidget lasts, in seconds (varied a little each time). */
export const FIDGET_DURATIONS = { look: 3.6, shoulders: 2.4, stretch: 3.2, sword: 3.4, shift: 3.0 };
