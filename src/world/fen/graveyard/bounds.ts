/** Where Hollow Rest lies: its centre, its fence line and its two gateways. */

import { GRAVEYARD } from '../../layout';

export const CENTER_X = GRAVEYARD.x,
  CENTER_Z = GRAVEYARD.z;
/** The fence line: west (road side, main gate), east (back gate to the boardwalk), north and south. */
export const WEST_X = CENTER_X - 13,
  EAST_X = CENTER_X + 13,
  NORTH_Z = CENTER_Z - 12,
  SOUTH_Z = CENTER_Z + 12;
/** The gateways' z extent: the main gate in the west fence, the back gate in the east fence. */
export const WEST_GATE: [number, number] = [CENTER_Z - 1.6, CENTER_Z + 1.6];
export const EAST_GATE: [number, number] = [CENTER_Z - 3.5, CENTER_Z - 0.5];
