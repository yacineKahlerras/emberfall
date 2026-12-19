// tickLife: the town's once-a-frame upkeep (brazier fire, speech bubbles), whoever calls it first each frame.
import { game } from '../state';
import { updateBrazier } from './brazier';
import { updateBubbles } from './bubbles';
import { lifeTick } from './tick-state';

// ---------- once-a-frame upkeep (driven from Npc / Enemy updates, so main.ts needn't know) ----------
export function tickLife(dt: number) {
  if (game.time === lifeTick.frame) return;
  lifeTick.frame = game.time;
  updateBrazier(dt);
  updateBubbles(dt);
}
