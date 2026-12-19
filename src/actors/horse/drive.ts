// Moving the horse: turn toward a heading in an arc and ease to a speed, braking for walls and deep water.
import { angleDelta, clamp, damp, lerp, smoothstep } from '../../core/math';
import { isScenery, RAPIER, world } from '../../core/physics';
import { waterDepthAt } from '../../core/surface';
import { GALLOP_SPEED, TROT_SPEED, WALK_SPEED } from './constants';
import type { Horse } from './horse';
import { tempVector2 } from './scratch';

/** Turn toward wantYaw in an arc and ease toward a target speed, braking for walls ahead. */
export function driveHorse(horse: Horse, dt: number, wantYaw: number, targetSpeed: number) {
  const delta = angleDelta(horse.yaw, wantYaw);
  // a sharp turn: ease off and swing round in a tighter arc
  targetSpeed *= lerp(1, 0.3, smoothstep(0.7, 2.4, Math.abs(delta)));
  const speedNow = horse.speed;
  const maxTurnRate =
    lerp(2.3, 1.35, clamp((speedNow - WALK_SPEED) / (GALLOP_SPEED - WALK_SPEED), 0, 1)) *
    clamp(0.3 + speedNow / 2, 0, 1);
  horse.turnRate = lerp(horse.turnRate, clamp(delta * 3.2, -maxTurnRate, maxTurnRate), damp(7, dt));
  horse.yaw += horse.turnRate * dt;
  const acceleration = targetSpeed > speedNow ? (speedNow < TROT_SPEED ? 4.2 : 3.4) : targetSpeed === 0 ? 9 : 5;
  horse.speed = speedNow + clamp(targetSpeed - speedNow, -acceleration * dt, acceleration * dt);
  // walls, fences and trunks ahead: rein in before running into them (ground slopes don't count)
  const forward = tempVector2.set(Math.sin(horse.yaw), 0, Math.cos(horse.yaw));
  let clearance = Infinity;
  for (const rayHeight of [0.6, 1.35]) {
    const ray = new RAPIER.Ray(
      { x: horse.position.x, y: horse.position.y + rayHeight, z: horse.position.z },
      { x: forward.x, y: 0, z: forward.z },
    );
    const hit = world.castRayAndGetNormal(
      ray,
      1.4 + horse.speed * 0.22,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      undefined,
      undefined,
      isScenery,
    );
    if (hit && hit.normal.y < 0.55) clearance = Math.min(clearance, hit.timeOfImpact - 1.25);
  }
  if (clearance < Infinity)
    horse.speed = Math.min(horse.speed, Math.max(Math.max(0, clearance) * 4, horse.speed - 28 * dt));
  // horses wade but won't swim: pull up short of deep water (turning away is still free)
  const lookAhead = 1.6 + Math.max(horse.speed, horse.isBalking ? 3 : 0) * 0.3; // once balked, stay put until turned away
  const depthAhead = waterDepthAt(horse.position.x + forward.x * lookAhead, horse.position.z + forward.z * lookAhead);
  horse.isBalking = depthAhead > 1.45 && depthAhead > waterDepthAt(horse.position.x, horse.position.z);
  if (horse.isBalking) horse.speed = Math.max(0, horse.speed - 32 * dt);
}
