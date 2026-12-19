// Mantling: run, jump or swim into a waist-to-head-high ledge and haul yourself up onto it.
import { rumble } from '../../core/input';
import { sfx, surfaceAt } from '../../core/audio';
import { angleDelta } from '../../core/math';
import { fx } from '../../game/fx';
import { findMantle, mantlePath, type MantlePlan } from '../../game/traversal';
import { MARSH_WATER } from '../../world/layout';
import { waterRing } from '../../world/reactive';
import { emitStep } from '../humanoid';
import { CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS, scratchPoint } from './constants';
import type { PlayerFrame } from './types';
import type { Player } from './player';

/** Look for a ledge ahead while pushing toward it, and start the haul up when there is one. */
export function tryStartMantle(player: Player, frame: PlayerFrame, dt: number) {
  // --- Mantle: run, jump or swim into a waist-to-head-high ledge and haul yourself up onto it ---
  const wish = frame.wishDirection;
  if (
    !player.mantleState &&
    frame.canAct &&
    !frame.isRiding &&
    !player.attackState &&
    !player.rollState &&
    !player.leapState &&
    !player.drinkState &&
    player.attackHeldTime < 0 &&
    player.blockAmount === 0 &&
    player.hurtAmount < 0.5 &&
    wish.lengthSq() > 0
  ) {
    const isFacingLedge = Math.cos(angleDelta(player.yaw, Math.atan2(wish.x, wish.z))) > 0.5;
    const mode = player.isSwimming ? 'swim' : player.isGrounded ? 'ground' : 'air';
    // on foot, lean on it for a moment first, so brushing past a crate doesn't vault you onto it
    const plan =
      isFacingLedge && (mode !== 'air' || player.verticalVelocity < 7)
        ? findMantle(player.position, wish, mode, player.collider)
        : null;
    player.ledgePushTime = plan && mode === 'ground' ? player.ledgePushTime + dt : 0;
    if (
      plan &&
      (mode !== 'ground' || player.ledgePushTime > 0.12 || Math.hypot(player.velocity.x, player.velocity.z) > 6.5)
    )
      startMantle(player, plan);
  } else player.ledgePushTime = 0;
}

function startMantle(player: Player, plan: MantlePlan) {
  player.mantleState = { ...plan, time: 0, from: player.position.clone(), hasPlantedHands: false };
  player.yaw = Math.atan2(plan.dir.x, plan.dir.z);
  player.attackState = player.rollState = player.leapState = player.drinkState = null;
  player.velocity.set(0, 0, 0);
  player.verticalVelocity = 0;
  player.ledgePushTime = 0;
  player.isSwimming = false;
  sfx.mantle();
  if (plan.fromWater) {
    scratchPoint.set(player.position.x, MARSH_WATER + 0.05, player.position.z);
    for (let i = 0; i < 10; i++) fx.splash(scratchPoint);
    waterRing(player.position.x, player.position.z, 0.3, 1.8, 1.6);
    sfx.wade(1.1, 0.8);
  }
}

/** The haul up: a scripted path (kinematic, the end spot was checked for room), then control comes back. */
export function updateMantle(player: Player, dt: number) {
  const mantle = player.mantleState!;
  mantle.time += dt;
  const progress = Math.min(1, mantle.time / mantle.duration);
  mantlePath(mantle.from, mantle.to, progress, player.position);
  // the hands land on the edge
  if (!mantle.hasPlantedHands && progress > 0.22) {
    mantle.hasPlantedHands = true;
    scratchPoint.copy(mantle.to).addScaledVector(mantle.dir, -0.25);
    sfx.ledgeGrab(surfaceAt(scratchPoint.x, scratchPoint.z));
    fx.dust(scratchPoint, 3);
    rumble(0.15, 0.25, 60);
  }
  player.isGrounded = false;
  player.verticalVelocity = 0;
  player.fallStartHeight = player.position.y;
  player.rigidBody.setNextKinematicTranslation({
    x: player.position.x,
    y: player.position.y + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS,
    z: player.position.z,
  });
  if (progress >= 1) {
    // feet on top: a step to finish, and a little carry forward into whatever comes next
    player.mantleState = null;
    player.isGrounded = true;
    player.verticalVelocity = -1;
    player.landingSquash = Math.max(player.landingSquash, 0.32);
    player.velocity.copy(mantle.dir).multiplyScalar(2.2);
    scratchPoint.set(player.position.x, player.position.y + 0.03, player.position.z);
    emitStep(scratchPoint, 0.7, 'player');
  }
}
