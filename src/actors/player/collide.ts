// Moving the knight's capsule through the world with the character controller: collisions, ground contact,
// and the landing squash after a fall.
import { RAPIER, characterController, isScenery } from '../../core/physics';
import { rumble } from '../../core/input';
import { clamp } from '../../core/math';
import { fx, feel } from '../../game/fx';
import { heightAt } from '../../world/layout';
import { emitStep } from '../humanoid';
import { rideController } from '../horse';
import { CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS, scratchPoint } from './constants';
import type { PlayerFrame } from './types';
import type { Player } from './player';

export function collideAndMove(player: Player, frame: PlayerFrame, dt: number) {
  // --- Collide & move ---
  const desired = { x: player.velocity.x * dt, y: player.verticalVelocity * dt, z: player.velocity.z * dt };
  // mounted: a gentler slope limit, and the horse shoulders through people rather than snagging on them
  const controller = frame.isRiding ? rideController : characterController;
  if (player.isSwimming) controller.disableSnapToGround(); // the controller is shared: restored right after
  controller.computeColliderMovement(
    player.collider,
    desired,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    frame.isRiding ? isScenery : undefined,
  );
  if (player.isSwimming) controller.enableSnapToGround(0.5);
  const movement = controller.computedMovement();
  const wasGrounded = player.isGrounded;
  player.isGrounded = controller.computedGrounded() && !player.isSwimming;
  if (player.isSwimming) player.fallStartHeight = player.position.y; // no landing thump when you wade out
  if (!player.isGrounded)
    player.fallStartHeight = wasGrounded ? player.position.y : Math.max(player.fallStartHeight, player.position.y);
  if (player.isGrounded && player.verticalVelocity < 0) {
    if (!wasGrounded && !frame.isRiding) {
      // landing squash and dust, scaled by the height of the fall
      const fallHeight = player.fallStartHeight - player.position.y;
      if (fallHeight > 0.35 && !player.isPlunging) {
        const impact = clamp(fallHeight / 3.5, 0.2, 1);
        player.landingSquash = Math.max(player.landingSquash, impact);
        if (impact > 0.5) rumble(0.5 * impact, 0.1, 120);
        scratchPoint.set(player.position.x, player.position.y + 0.03, player.position.z);
        fx.dust(scratchPoint, Math.round(2 + impact * 9));
        emitStep(scratchPoint, 0.5 + impact * 0.6, 'player');
        if (impact > 0.6) feel.addShake(0.1 * impact);
      }
    }
    player.verticalVelocity = -1;
  }
  player.landingSquash = Math.max(0, player.landingSquash - dt * 1.9);
  const current = player.rigidBody.translation();
  const next = { x: current.x + movement.x, y: current.y + movement.y, z: current.z + movement.z };
  if (next.y < heightAt(next.x, next.z) - 2) next.y = heightAt(next.x, next.z) + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS; // safety net
  player.rigidBody.setNextKinematicTranslation(next);
  player.position.set(next.x, next.y - CAPSULE_HALF_HEIGHT - CAPSULE_RADIUS, next.z);
}
