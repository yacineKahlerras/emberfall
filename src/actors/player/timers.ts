// Counting down the knight's timers each frame: invulnerability, hurt, slow, blessing, combo counter and cooldowns.
import type { Player } from './player';

export function tickTimers(player: Player, dt: number) {
  player.invulnerableTime -= dt;
  player.hurtAmount = Math.max(0, player.hurtAmount - dt * 3.5);
  player.timeSinceDamage += dt;
  player.slowTimer -= dt;
  player.blessingTimeLeft -= dt;
  player.comboHitsTimer -= dt;
  if (player.comboHitsTimer <= 0) player.comboHits = 0;
  for (let i = 0; i < 3; i++) player.cooldowns[i] = Math.max(0, player.cooldowns[i] - dt);
  if (!player.attackState && !player.leapState) {
    player.comboResetTimer -= dt;
    if (player.comboResetTimer <= 0) player.comboIndex = 0;
  }
}
