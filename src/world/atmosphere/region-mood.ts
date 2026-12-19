/** Where the region moods apply: the haunted fen (and castle, ruins) and the dark western pines. */
import * as THREE from 'three';
import { CASTLE, GRAVEYARD, MARSH, PINES_W, RUINS, distanceToCastle } from '../layout';

const smoothstep = THREE.MathUtils.smoothstep;

/** Target mood weights at a spot: 1 deep in the haunted fen, fading out over ~45 m (no popping). */
export function hauntedMoodAt(x: number, z: number) {
  const graveyard = 1 - smoothstep(Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z), GRAVEYARD.r + 4, GRAVEYARD.r + 50);
  const marsh = 1 - smoothstep(Math.hypot(x - MARSH.x, z - MARSH.z), MARSH.r * 0.75, MARSH.r + 45);
  const castle = (1 - smoothstep(distanceToCastle(x, z), CASTLE.half - 4, CASTLE.half + 36)) * 0.35;
  const ruins = (1 - smoothstep(Math.hypot(x - RUINS.x, z - RUINS.z), RUINS.r, RUINS.r + 40)) * 0.45;
  return Math.max(graveyard, marsh, castle, ruins);
}
export const pinesMoodAt = (x: number, z: number) =>
  1 - smoothstep(Math.hypot(x - PINES_W.x, z - PINES_W.z), PINES_W.r - 12, PINES_W.r + 32);
