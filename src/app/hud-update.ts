// Per-frame HUD and menu work: health and the low-health heartbeat, ability cooldowns, menus, tips, and the
// collectibles and trial that only tick during play.
import { grade } from '../core/engine';
import { sfx } from '../core/audio';
import { ABILITIES } from '../actors/player';
import { updateTips } from '../game/tips';
import { updateShards } from '../game/shards';
import { updatePurse } from '../game/purse';
import { updatePause } from '../game/pause';
import { updateHunts } from '../game/hunts';
import { updateSecrets } from '../game/secrets';
import { updateTrial } from '../game/trials';
import { updateMenus } from '../game/menus';
import { feel } from '../game/fx';
import { game } from '../game/state';
import { ui } from '../game/ui';

let heartbeatTimer = 0;
/** Each ability's remaining cooldown as a fraction (reused every frame). */
const cooldownFractions: number[] = [];

export function updateHealthDisplay(realDt: number) {
  ui.health(game.player.hp, game.player.maxHp);
  // low health: the edges pulse red with a heartbeat
  const lowHealthAmount = game.player.alive ? 1 - game.player.hp / (game.player.maxHp * 0.25) : 0;
  if (lowHealthAmount > 0 && game.mode === 'play') {
    heartbeatTimer -= realDt;
    if (heartbeatTimer <= 0) {
      heartbeatTimer = 1.05 - lowHealthAmount * 0.35;
      sfx.heartbeat();
      grade.uniforms.uHurt.value = Math.max(grade.uniforms.uHurt.value, 0.35 + lowHealthAmount * 0.35);
    }
  }
  // comfort setting: soften the red damage flash
  if (feel.flashScale < 1)
    grade.uniforms.uHurt.value = Math.min(grade.uniforms.uHurt.value, 0.2 + 0.8 * feel.flashScale);
}

export function updateHudAndMenus(dt: number, realDt: number) {
  const cooldowns = game.player.cooldowns;
  cooldownFractions.length = cooldowns.length;
  for (let i = 0; i < cooldowns.length; i++) cooldownFractions[i] = cooldowns[i] / ABILITIES[i].cd;
  ui.abilities(cooldownFractions, game.player.charge, game.player.blocking);
  ui.combo(game.player.comboHits);
  ui.update(realDt);
  updatePause(); // before menus: Esc that closes the map must not also open the pause card
  updateMenus(realDt);
  updateHunts();
  updateTips(realDt);
  updatePurse(realDt);
  if (game.mode === 'play') updateShards(dt);
  if (game.mode === 'play') updateSecrets(dt);
  if (game.mode === 'play') updateTrial(dt);
}
