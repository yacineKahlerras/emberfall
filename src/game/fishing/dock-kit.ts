// Building kit shared by the jetties and their props: the batcher that merges them, wood and iron colours,
// and the seeded random numbers that place every plank the same way each visit.
import { Batcher } from '../../core/batch';

/** internal: swapped for a fresh one per water by startNextDock() */
export let dockBatcher = new Batcher(); // one merged mesh per water, so each can be frustum-culled on its own
/** Finish the current water's merged mesh and start a new batcher for the next water. */
export function startNextDock() {
  dockBatcher = new Batcher();
}

export const PLANK_COLORS = [0x7a5a3a, 0x6e5034, 0x86643f, 0x5f4630, 0x735536];
export const PLANK_COLORS_FEN = [0x5e5040, 0x564a3c, 0x665846, 0x4e4236, 0x6b5a48];
export const POST_COLOR = 0x4a3826,
  POST_COLOR_FEN = 0x3e342a,
  ROPE_COLOR = 0x9a8460,
  IRON_COLOR = 0x2a2a2e;
let dockSeed = 0x51f15e;
export const dockRandom = () => {
  dockSeed = (dockSeed * 16807) % 2147483647;
  return dockSeed / 2147483647;
};
export const dockRandomRange = (min: number, max: number) => min + dockRandom() * (max - min);
export const pickDockColor = (min: number[]) => min[Math.floor(dockRandom() * min.length)];
