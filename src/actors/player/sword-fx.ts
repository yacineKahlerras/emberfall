// The sword's visual effects each frame: the swing trail, the glow while charging or blessed, and flames on fiery moves.
import { rng } from '../../core/math';
import { fx } from '../../game/fx';
import { MOVES } from './moves';
import type { Player } from './player';

export function updateSwordEffects(player: Player, dt: number) {
  // --- Sword trail, charge glow ---
  if (player.model.sword) {
    player.model.root.updateMatrixWorld(true);
    player.model.bladeTip.getWorldPosition(player.bladeTipWorld);
    player.model.bladeBase.getWorldPosition(player.bladeBaseWorld);
    let isTrailActive = false;
    let isOnFire = false;
    if (player.attackState) {
      const move = MOVES[player.attackState.move];
      const progress = player.attackState.time / move.duration;
      isTrailActive = progress > move.trailWindow[0] && progress < move.trailWindow[1];
      isOnFire = !!move.isFiery && isTrailActive;
    }
    if (player.leapState) isTrailActive = player.leapState.time > 0.45;
    player.swordTrail.update(dt, player.bladeBaseWorld, player.bladeTipWorld, isTrailActive);
    const glow = player.charge > 0 ? player.charge : isOnFire ? 0.8 : player.blessingTimeLeft > 0 ? 0.35 : 0;
    player.setBladeGlow(glow);
    if (player.charge > 0.05) {
      const point = player.bladeBaseWorld.clone().lerp(player.bladeTipWorld, rng());
      if (rng() < 0.5) fx.fire(point, player.charge >= 1 ? 2 : 1, 0.04, 0.05 + player.charge * 0.06);
    }
    if (isOnFire) fx.fire(player.bladeBaseWorld.clone().lerp(player.bladeTipWorld, rng()), 1, 0.04, 0.1);
  }
}
