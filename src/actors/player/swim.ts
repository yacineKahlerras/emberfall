// Swimming in deep water: going in and out, the breaststroke (surging with each pull and kick), the wake and splashes.
import { sfx } from '../../core/audio';
import { rumble } from '../../core/input';
import { clamp, damp, lerp } from '../../core/math';
import { waterDepthAt } from '../../core/surface';
import { fx } from '../../game/fx';
import { swimSurge } from '../../game/traversal';
import { MARSH_WATER } from '../../world/layout';
import { waterRing } from '../../world/reactive';
import {
  SWIM_FAST_SPEED,
  SWIM_FLOAT_DEPTH,
  SWIM_SPEED,
  SWIM_START_DEPTH,
  SWIM_STOP_DEPTH,
  scratchPoint,
} from './constants';
import type { PlayerFrame } from './types';
import type { Player } from './player';

/** Into deep water and out again. Entering drops whatever the hands were doing; a fall in throws up a splash. */
export function updateSwimState(player: Player, isRiding: boolean) {
  const position = player.position;
  if (isRiding || !player.alive || player.mantleState) {
    if (player.isSwimming && (isRiding || player.mantleState)) player.isSwimming = false;
    return;
  }
  const depth = waterDepthAt(position.x, position.z);
  if (!player.isSwimming && depth > SWIM_START_DEPTH && position.y < MARSH_WATER - SWIM_FLOAT_DEPTH + 0.25) {
    player.isSwimming = true;
    player.attackState = player.rollState = player.leapState = player.drinkState = null;
    player.isPlunging = false;
    player.attackHeldTime = -1;
    player.charge = 0;
    player.isChargeFull = false;
    player.blockAmount = 0;
    player.landingSquash = 0;
    player.strokePhase = 0.85;
    // a jump or fall in: a plunge and a splash, deeper and louder the harder you hit the water
    const impact = clamp(-player.verticalVelocity / 12, 0, 1);
    scratchPoint.set(position.x, MARSH_WATER + 0.05, position.z);
    for (let i = 0; i < 6 + impact * 18; i++) fx.splash(scratchPoint);
    for (let i = 0; i < 2 + impact * 12; i++) fx.water(scratchPoint);
    waterRing(position.x, position.z, 0.3, 1.6 + impact * 1.4, 1.6);
    if (impact > 0.3) waterRing(position.x, position.z, 0.2, 2.6 + impact, 2.2);
    if (impact > 0.15) sfx.plunge(impact);
    else sfx.wade(1.2, 0.6);
    if (impact > 0.5) rumble(0.3 * impact, 0.15, 120);
  } else if (player.isSwimming && (depth < SWIM_STOP_DEPTH || position.y > MARSH_WATER - 0.4)) {
    player.isSwimming = false;
    player.verticalVelocity = Math.min(player.verticalVelocity, 0);
  }
}

/** Breaststroke: a surge with each pull and kick, gliding in between; Shift strokes faster (nothing drains). */
export function updateSwimStroke(player: Player, frame: PlayerFrame, dt: number) {
  const moveAmount = frame.moveAmount;
  const isFast = frame.isRunHeld && moveAmount > 0.1;
  const isMoving = moveAmount > 0.1 && frame.canAct;
  player.strokeEffort = lerp(player.strokeEffort, isMoving ? 1 : 0, damp(isMoving ? 4 : 2.5, dt));
  const before = player.strokePhase;
  player.strokePhase = (player.strokePhase + dt * (isMoving ? (isFast ? 1 / 0.85 : 1 / 1.3) : 0.5)) % 1;
  const crossed = (at: number) =>
    (before < at && player.strokePhase >= at) ||
    (player.strokePhase < before && (before < at || player.strokePhase >= at));
  const surge = swimSurge(player.strokePhase);
  frame.targetVelocity = frame.wishDirection
    .clone()
    .multiplyScalar((isFast ? SWIM_FAST_SPEED : SWIM_SPEED) * moveAmount * lerp(1, surge, player.strokeEffort));
  frame.acceleration = isMoving ? 3.2 : 1.4; // water drag: no sudden starts or stops
  if (crossed(0.66)) playStrokeSplash(player, isMoving ? (isFast ? 1 : 0.75) : 0.3, true);
  else if (crossed(0.08) && isMoving) playStrokeSplash(player, isFast ? 0.6 : 0.4, false);
  // a wake trailing off the shoulders while moving
  const speed = Math.hypot(player.velocity.x, player.velocity.z);
  if ((player.wakeTimer -= dt) <= 0 && speed > 0.8) {
    player.wakeTimer = 0.16;
    const travelYaw = Math.atan2(player.velocity.x, player.velocity.z);
    waterRing(
      player.position.x + Math.sin(travelYaw) * 0.55,
      player.position.z + Math.cos(travelYaw) * 0.55,
      0.3,
      0.9 + speed * 0.12,
      0.8,
      travelYaw,
      0.5,
    );
  }
}

/** One stroke's splash: rings and droplets at the hands (pull) or a ring and churn off the kick. */
function playStrokeSplash(player: Player, strength: number, isKick: boolean) {
  const position = player.position,
    sinYaw = Math.sin(player.yaw),
    cosYaw = Math.cos(player.yaw);
  if (isKick) {
    waterRing(position.x - sinYaw * 0.5, position.z - cosYaw * 0.5, 0.2, 0.9 + strength * 0.7, 1.4);
    scratchPoint.set(position.x - sinYaw * 0.7, MARSH_WATER + 0.03, position.z - cosYaw * 0.7);
    for (let i = 0; i < 2 + strength * 5; i++) fx.splash(scratchPoint);
    sfx.swimStroke(true, strength);
  } else {
    for (const side of [-0.35, 0.35]) {
      const x = position.x + sinYaw * 0.75 + cosYaw * side,
        z = position.z + cosYaw * 0.75 - sinYaw * side;
      waterRing(x, z, 0.08, 0.55 + strength * 0.3, 1.1);
      scratchPoint.set(x, MARSH_WATER + 0.03, z);
      for (let i = 0; i < 1 + strength * 3; i++) fx.splash(scratchPoint);
    }
    sfx.swimStroke(false, Math.min(1, strength * 1.6));
  }
}
