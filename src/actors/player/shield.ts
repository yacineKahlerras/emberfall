// The shield (hold right mouse): raise or drop the guard, and time it for a parry.
import { input } from '../../core/input';
import { MOVES } from './moves';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function updateShield(player: Player, frame: PlayerFrame, dt: number) {
  // --- Shield (hold right mouse) ---
  const wantsBlock =
    input.blockHeld() &&
    frame.canFight &&
    !player.rollState &&
    !player.leapState &&
    !player.drinkState &&
    (!player.attackState || player.attackState.time / MOVES[player.attackState.move].duration > 0.55);
  if (wantsBlock && player.attackState) player.attackState = null;
  if (wantsBlock && player.blockAmount < 0.5) player.timeSinceBlockRaised = 0;
  player.timeSinceBlockRaised += dt;
  player.blockAmount = wantsBlock ? 1 : 0;
}
