// Pose data for camp life: a relaxed base pose and the stretch animation.
import type { Pose } from '../../humanoid';
import * as THREE from 'three';

/** A relaxed pose to build camp actions on (all channels; arms down, feet together). */
export const CAMP_REST_POSE: Pose = {
  sx: 0,
  sy: 0,
  sz: 0,
  el: 0,
  wr: 0,
  wt: 0,
  lx: 0,
  ly: 0,
  lz: 0,
  lel: 0,
  ty: 0,
  tp: 0,
  tr: 0,
  hy: 0,
  crouch: 0,
  stance: 0,
};
export const CAMP_STRETCH_TRACK = [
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
      crouch: -0.04,
    },
  },
  {
    t: 0.65,
    p: { sx: -2.95, sz: 0.1, el: -0.35, lx: -2.95, lz: -0.1, lel: -0.35, tp: -0.26, tr: 0.08, crouch: -0.05 },
  },
  { t: 1, p: {} },
];
