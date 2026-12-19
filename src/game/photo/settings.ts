// Photo mode settings tables: how far the camera may roam, the colour filters and the poses the knight can strike.

export const PHOTO_RANGE = 15; // metres from the knight
export const FILTERS = ['none', 'warm', 'cool', 'sepia', 'vivid', 'noir'] as const;
export type Filter = (typeof FILTERS)[number];
/** saturation multiplier (or absolute when `abs`), tint multiplier, extra exposure */
export const FILTER_LOOKS: Record<Filter, { sat: number; abs?: boolean; tint: [number, number, number]; exp: number }> =
  {
    none: { sat: 1, tint: [1, 1, 1], exp: 1 },
    warm: { sat: 1.06, tint: [1.08, 1.0, 0.84], exp: 1.02 },
    cool: { sat: 0.94, tint: [0.88, 0.98, 1.12], exp: 1 },
    sepia: { sat: 0, abs: true, tint: [1.14, 0.96, 0.72], exp: 1.04 },
    vivid: { sat: 1.38, tint: [1.02, 1.0, 0.98], exp: 1.04 },
    noir: { sat: 0, abs: true, tint: [1.02, 1.02, 1.04], exp: 0.94 },
  };
export const POSES = ['as is', 'stand', 'ready', 'wave', 'sit', 'victory'] as const;
export type PoseName = (typeof POSES)[number];
