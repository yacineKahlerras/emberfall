// Slow out-of-combat healing, and the clock that runs while the knight lies dead.
import { regenMultiplier } from '../../game/gearState';
import type { Player } from './player';

export function regenerateHealth(player: Player, dt: number) {
  // --- Regen ---
  // slow out-of-combat recovery up to 60%: the flask does the rest
  if (player.alive && player.timeSinceDamage > 8 && player.hp < player.maxHp * 0.6)
    player.hp = Math.min(player.maxHp * 0.6, player.hp + 1.2 * regenMultiplier() * dt);
  if (player.timeDead !== null) player.timeDead += dt;
}
