/**
 * The layout of the graves: which kind of headstone goes where, which graves are open, which are
 * tombs, which are still visited, and where the paupers lie. Plots are keyed "column,row".
 */

import { CENTER_X, CENTER_Z, EAST_X, NORTH_Z, WEST_X } from './bounds';
import type { OpenGraveExtra } from './graves';
import type { StoneKind } from './stones';

/** The headstone kinds for an ordinary grave, roughly in proportion. */
export const HEAD_KINDS: StoneKind[] = [
  'round',
  'gothic',
  'cross',
  'tablet',
  'small',
  'celtic',
  'broken',
  'round',
  'scroll',
  'gothic',
  'column',
  'cross',
  'tablet',
  'broken',
  'celtic',
  'round',
  'obelisk',
  'scroll',
  'small',
];

/** The x of each column of graves, three either side of the path. */
export const GRAVE_COLUMNS = [
  CENTER_X - 9.8,
  CENTER_X - 6.4,
  CENTER_X - 3,
  CENTER_X + 3,
  CENTER_X + 6.4,
  CENTER_X + 9.8,
];
/** The z of the rows north of the path (rows 0, 1, facing south) and south of it (rows 2, 3, facing north). */
export const NORTH_ROWS = [CENTER_Z - 9.4, CENTER_Z - 5.2];
export const SOUTH_ROWS = [CENTER_Z + 5.4, CENTER_Z + 9.6];

export const OPEN_GRAVES: Record<string, OpenGraveExtra> = { '1,1': 'shovel', '4,0': 'lid', '2,2': 'none' };
// the better-off lie under tombs: a family vault, chest tombs, an urn on a pedestal
export const TOMBS: Record<string, StoneKind> = { '0,0': 'vault', '3,1': 'chest', '3,2': 'chest', '2,3': 'pedestal' };
// and some are still visited: candles and flowers at their feet
export const VISITED_GRAVES = new Set(['0,1', '5,1', '3,0', '1,3', '0,2', '2,0']);

// paupers' graves: wooden crosses squeezed in along the fence
export const PAUPER_CROSSES = [
  [EAST_X - 1.4, NORTH_Z + 2.6, 0],
  [WEST_X + 1.6, CENTER_Z + 5.4, Math.PI],
  [EAST_X - 1.5, NORTH_Z + 6.8, 0.1],
];

/** How many spots the dead rise from. */
export const GRAVE_SPOT_COUNT = 8;
