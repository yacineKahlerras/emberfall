// Posing the knight's body each frame: pick the action pose (swing, leap, charge, drink, mantle, riding),
// keep the guard up near a fight, and hand everything to the Humanoid animator.
import { clamp, damp, lerp } from '../../core/math';
import { lockOn } from '../../game/lockon';
import { game } from '../../game/state';
import { IDLE_POSE, SWINGS, samplePose, type Pose } from '../humanoid';
import { ride, riderAction } from '../horse';
import { MOVES } from './moves';
import { updateLook } from './look';
import type { PlayerFrame } from './types';
import type { Player } from './player';

/** The keyframed pose layered over walking, and how strongly (0..1). */
function pickActionPose(player: Player): { action: Pose | null; weight: number } {
  let action = null,
    weight = 0;
  if (player.attackState) {
    const move = MOVES[player.attackState.move];
    const progress = player.isPlunging ? 0.36 : player.attackState.time / move.duration;
    action = samplePose(SWINGS[move.swing], progress, IDLE_POSE);
    weight = progress > 0.85 ? (1 - progress) / 0.15 : 1;
    if (player.attackState.move === 'whirl') weight = progress > 0.9 ? (1 - progress) / 0.1 : 1;
  } else if (player.leapState) {
    const leap = player.leapState;
    const progress =
      leap.landedAt < 0
        ? Math.min(0.7, (leap.time / 0.86) * 0.7)
        : 0.8 + Math.min(1, (leap.time - leap.landedAt) / 0.42) * 0.2;
    action = samplePose(SWINGS.leap, progress, IDLE_POSE);
    weight = progress > 0.92 ? (1 - progress) / 0.08 : 1;
  } else if (player.charge > 0) {
    action = samplePose(SWINGS.charge, 0, IDLE_POSE);
    weight = Math.min(1, player.charge * 3);
  } else if (player.drinkState) {
    const progress = Math.min(1, player.drinkState.time / 1.05);
    action = samplePose(SWINGS.drink, progress, IDLE_POSE);
    weight = 1;
  }
  if (player.mantleState) {
    const progress = Math.min(1, player.mantleState.time / player.mantleState.duration);
    action = samplePose(SWINGS.mantle, progress, IDLE_POSE);
    weight = progress > 0.85 ? 0.4 + (0.6 * (1 - progress)) / 0.15 : 1;
  }
  if (ride.seatedBlend > 0 && !player.rollState && player.alive) {
    action = riderAction();
    weight = ride.seatedBlend;
  }
  return { action, weight };
}

export function animateKnight(player: Player, frame: PlayerFrame, dt: number) {
  const horizontalSpeed = Math.hypot(player.velocity.x, player.velocity.z);
  // --- Animate ---
  const { action, weight } = pickActionPose(player);
  // guard up while there's a fight about (and a few seconds after); at ease in town
  const isFighting =
    !!(player.attackState || player.leapState || player.charge > 0 || player.blockAmount > 0 || lockOn.target) ||
    game.enemies.some((e) => e.engaged && e.position.distanceToSquared(player.position) < 22 * 22);
  player.timeSinceCombat =
    isFighting && !player.isSwimming
      ? 0
      : player.isSwimming
        ? Math.max(player.timeSinceCombat, 4) + dt
        : player.timeSinceCombat + dt;
  const isIdle =
    player.alive &&
    !frame.isBusy &&
    !player.isHandsBusy &&
    player.isGrounded &&
    horizontalSpeed < 0.3 &&
    !frame.isRiding &&
    game.mode === 'play';
  updateLook(player, dt, frame.isRiding);
  const lowHealth = player.alive ? clamp((0.25 - player.hp / player.maxHp) / 0.15, 0, 1) : 0;
  player.syncModelTransform(); // place the root first so foot-plant events read this frame's position
  player.swimBlend = lerp(player.swimBlend, player.isSwimming ? 1 : 0, damp(player.isSwimming ? 5 : 7, dt));
  if (player.swimBlend < 0.02) player.swimBlend = 0;
  // the blade goes on the back for the swim, and back to hand once out of the water
  if (player.isSwimming) player.model.stowSword(true);
  else if (player.swimBlend < 0.35) player.model.stowSword(false);
  const mantleProgress = player.mantleState ? player.mantleState.time / player.mantleState.duration : -1;
  player.model.update(dt, {
    speed: player.rollState || player.swimBlend > 0.3 || player.mantleState ? 0 : horizontalSpeed,
    grounded:
      (player.isGrounded || !!player.attackState) &&
      player.swimBlend < 0.3 &&
      (mantleProgress < 0 || mantleProgress > 0.8),
    action,
    actionWeight: weight,
    roll: player.rollState ? player.rollState.progress : undefined,
    hurt: player.hurtAmount,
    hurtDir: player.hurtDirection,
    dead: player.timeDead !== null ? player.timeDead : undefined,
    combat: player.timeSinceCombat < 4,
    block: player.blockAmount,
    seated: ride.seatedBlend,
    look: player.isHandsBusy ? undefined : player.lookYaw,
    lookPitch: player.isHandsBusy ? 0 : player.lookPitch,
    land: Math.max(
      Math.min(1, player.landingSquash * 1.3),
      player.pivotTimer > 0 ? 0.45 * (player.pivotTimer / 0.26) : 0,
    ),
    limp: frame.isRiding ? 0 : lowHealth,
    fidget: isIdle && player.timeSinceCombat > 4,
    sprint: player.isSprinting ? 1 : 0,
    swim: player.swimBlend,
    stroke: player.strokePhase,
    swimMove: player.strokeEffort,
    sit: player.restSitAmount,
    sitY: 0.12, // ---- rest: sitting by the fire
  });
  player.syncModelTransform();
}
