// Steering the horse while ridden (called from the player's update).
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { input } from '../../core/input';
import { game } from '../../game/state';
import { ui } from '../../game/ui';
import { GALLOP_SPEED, HORSE_NAME, TROT_SPEED, WALK_SPEED } from './constants';
import { driveHorse } from './drive';
import { horse } from './instance';
import { mountState, ride } from './ride-state';

let refuseCooldown = 0;
export function rideSteer(
  dt: number,
  wishDir: THREE.Vector3,
  isRunning: boolean,
  rider: { yaw: number; velocity: THREE.Vector3 },
) {
  const activeHorse = horse;
  if (!activeHorse) return 0;
  const canControl = ride.isRiding && !mountState.transition && game.mode === 'play' && !ride.wantsToDismount;
  let wantYaw = activeHorse.yaw,
    targetSpeed = 0;
  if (canControl && wishDir.lengthSq() > 0) {
    wantYaw = Math.atan2(wishDir.x, wishDir.z);
    targetSpeed = isRunning
      ? GALLOP_SPEED
      : input.isDown('KeyC') || Math.hypot(input.moveAxis.x, input.moveAxis.y) < 0.6
        ? WALK_SPEED
        : TROT_SPEED;
  }
  driveHorse(activeHorse, dt, wantYaw, targetSpeed);
  if (activeHorse.isBalking && targetSpeed > 0 && (refuseCooldown -= dt) <= 0) {
    refuseCooldown = 4;
    sfx.whinny();
    ui.toast(`${HORSE_NAME} won't go any deeper`);
  }
  rider.yaw = activeHorse.yaw;
  rider.velocity.set(Math.sin(activeHorse.yaw) * activeHorse.speed, 0, Math.cos(activeHorse.yaw) * activeHorse.speed);
  return 0;
}
