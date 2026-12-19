// The horse on its own: grazing, wandering, coming when whistled, and reappearing behind the player.
import { sfx } from '../../core/audio';
import { clamp } from '../../core/math';
import { isScenery, RAPIER } from '../../core/physics';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import { GALLOP_SPEED, TROT_SPEED, WALK_SPEED } from './constants';
import { rideController } from './controller';
import { driveHorse } from './drive';
import type { Horse } from './horse';
import { tempVector } from './scratch';
import { floorAt, hasStandingRoomAt } from './space-queries';

/** On its own: graze, wander a step now and then, come when whistled for. */
export function roamHorse(horse: Horse, dt: number) {
  const player = game.player;
  const toPlayer = tempVector.set(player.position.x - horse.position.x, 0, player.position.z - horse.position.z);
  const distance = toPlayer.length();
  let wantSpeed = 0,
    wantYaw = horse.yaw;
  if (horse.state === 'come') {
    if (distance < 3.4) {
      horse.state = 'idle';
      if (Math.random() < 0.6) sfx.snort();
    } else {
      wantYaw = Math.atan2(toPlayer.x, toPlayer.z);
      wantSpeed =
        distance > 26 ? GALLOP_SPEED : distance > 11 ? TROT_SPEED : clamp((distance - 3) * 0.8, 1.1, WALK_SPEED + 0.4);
      // stuck behind something: swing aside for a moment, or reappear close by out of sight
      if (horse.dodgeTime > 0) {
        horse.dodgeTime -= dt;
        wantYaw += 1.3;
      }
      if (wantSpeed > 2 && horse.groundSpeed < wantSpeed * 0.25) horse.stuckTime += dt;
      else horse.stuckTime = Math.max(0, horse.stuckTime - dt);
      if (horse.stuckTime > 1.2 && horse.dodgeTime <= 0) horse.dodgeTime = 0.9;
      if (horse.stuckTime > 5) {
        horse.stuckTime = 0;
        arriveBehind(horse, 12);
      }
    }
  }
  if (horse.treadmillSpeed !== null) {
    horse.speed = horse.treadmillSpeed;
    horse.groundSpeed = horse.treadmillSpeed;
    return;
  }
  driveHorse(horse, dt, wantYaw, wantSpeed);
  horse.verticalSpeed = Math.max(-20, horse.verticalSpeed - 25 * dt);
  const desired = {
    x: Math.sin(horse.yaw) * horse.speed * dt,
    y: horse.verticalSpeed * dt,
    z: Math.cos(horse.yaw) * horse.speed * dt,
  };
  rideController.computeColliderMovement(
    horse.probeCollider,
    desired,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    isScenery,
  );
  const movement = rideController.computedMovement();
  if (rideController.computedGrounded() && horse.verticalSpeed < 0) horse.verticalSpeed = -1;
  const translation = horse.rigidBody.translation();
  const next = { x: translation.x + movement.x, y: translation.y + movement.y, z: translation.z + movement.z };
  const floor = heightAt(next.x, next.z);
  if (next.y < floor - 1.5) next.y = floor + 0.8;
  horse.position.set(next.x, next.y - 0.8, next.z);
  horse.place();
}

/** Reappear dist metres behind the player (away from the camera's view) and run in. */
export function arriveBehind(horse: Horse, dist: number) {
  const playerPos = game.player.position;
  const back = Math.atan2(-Math.sin(game.cameraYaw), -Math.cos(game.cameraYaw));
  for (const angleOffset of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) {
    for (const radius of [dist, dist * 0.75, dist * 1.25]) {
      const angle = back + angleOffset,
        x = playerPos.x + Math.sin(angle) * radius,
        z = playerPos.z + Math.cos(angle) * radius;
      const y = floorAt(x, playerPos.y + 10, z, 25) ?? heightAt(x, z);
      if (y < -0.25 || Math.abs(y - playerPos.y) > 7 || !hasStandingRoomAt(x, y, z)) continue;
      horse.teleport(x, z, Math.atan2(playerPos.x - x, playerPos.z - z), y);
      return;
    }
  }
}
