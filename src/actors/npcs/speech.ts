// A word now and then: the watch calls the hour, villagers greet the evening.
import { bark, mayBark } from '../../game/schedule';
import { WATCH_LINES } from './lines';
import type { Npc } from './npc';

export function speak(npc: Npc, dt: number, dist: number) {
  if (npc.pendingBark && dist < 18) {
    bark(npc.model.head, npc.pendingBark, 0.55 * npc.model.scale + 0.35);
    npc.pendingBark = null;
  }
  if (npc.plan === 'patrol' && !npc.isTalking && (npc.watchCallTimer -= dt) <= 0) {
    npc.watchCallTimer = 22 + npc.random() * 20;
    if (dist < 26 && mayBark(5)) bark(npc.model.head, WATCH_LINES[Math.floor(npc.random() * WATCH_LINES.length)], 0.9);
  }
}
