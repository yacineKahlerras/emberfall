/** The side walls' window bays, west to east: whole with stained glass, or broken down to the sill. */

/** A whole bay loses `glassLoss` of its panes; a broken one keeps piers of height hL/hR and glass up to glassUp. */
export type Bay = { broken: false; glassLoss: number } | { broken: true; hL: number; hR: number; glassUp: number };

export const WINDOW_WIDTH = 1.5,
  WINDOW_SILL = 1.4,
  WINDOW_SPRING = 3.7;

export const NORTH_BAYS: Bay[] = [
  { broken: true, hL: 3.6, hR: 5.4, glassUp: 0.7 },
  { broken: false, glassLoss: 0.1 },
  { broken: false, glassLoss: 0.35 },
  { broken: false, glassLoss: 0.05 },
  { broken: true, hL: 6.3, hR: 4.6, glassUp: 1.3 },
];
export const SOUTH_BAYS: Bay[] = [
  { broken: false, glassLoss: 0.2 },
  { broken: true, hL: 4.4, hR: 2.9, glassUp: 0 },
  { broken: false, glassLoss: 0.15 },
  { broken: false, glassLoss: 0.4 },
  { broken: false, glassLoss: 0.05 },
];
