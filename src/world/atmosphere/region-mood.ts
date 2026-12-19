/** Where the region moods apply: the haunted fen (and castle, ruins) and the dark western pines. */
import { smoothstep } from '../../core/math';
import { CASTLE, GRAVEYARD, MARSH, PINES_W, RUINS, distanceToCastle } from '../layout';

/** Target mood weights at a spot: 1 deep in the haunted fen, fading out over ~45 m (no popping). */
export function hauntedMoodAt(x: number, z: number) {
  const graveyard = 1 - smoothstep(GRAVEYARD.r + 4, GRAVEYARD.r + 50, Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z));
  const marsh = 1 - smoothstep(MARSH.r * 0.75, MARSH.r + 45, Math.hypot(x - MARSH.x, z - MARSH.z));
  const castle = (1 - smoothstep(CASTLE.half - 4, CASTLE.half + 36, distanceToCastle(x, z))) * 0.35;
  const ruins = (1 - smoothstep(RUINS.r, RUINS.r + 40, Math.hypot(x - RUINS.x, z - RUINS.z))) * 0.45;
  return Math.max(graveyard, marsh, castle, ruins);
}
export const pinesMoodAt = (x: number, z: number) =>
  1 - smoothstep(PINES_W.r - 12, PINES_W.r + 32, Math.hypot(x - PINES_W.x, z - PINES_W.z));
