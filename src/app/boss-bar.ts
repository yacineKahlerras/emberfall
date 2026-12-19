// Shows the health bar of the nearest boss that is fighting you, and switches the music to its boss theme.
import { music } from '../core/audio';
import { ui } from '../game/ui';
import { game } from '../game/state';

// boss bar for whichever boss is fighting you
export function updateBossBar() {
  let boss = null,
    bossDistance = 45;
  for (const enemy of game.enemies) {
    if (!enemy.isBoss || !enemy.engaged) continue;
    const distance = enemy.position.distanceTo(game.player.position);
    if (distance < bossDistance) {
      bossDistance = distance;
      boss = enemy;
    }
  }
  if (boss) ui.boss(boss.def.boss![0], Math.max(0, boss.hp / boss.maxHp));
  else ui.boss(null);
  music.setBoss(!!boss);
}
