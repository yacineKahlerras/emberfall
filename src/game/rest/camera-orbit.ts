// The resting camera: a slow, low arc across the fire, on whichever side has the most open ground.
import * as THREE from 'three';
import { RAPIER, world, isScenery } from '../../core/physics';
import { game } from '../state';
import { camOverride } from '../camera';
import { heightAt } from '../../world/layout';
import { ray, restState, type Fire } from './state';

const ORBIT_RADIUS = 5.4,
  ORBIT_HEIGHT = 2.1,
  ORBIT_SWAY = 0.45;
const rayDirection = new THREE.Vector3();
/** How far a camera ray from the shot's centre gets toward the orbit at angle a (1 = all the way). */
function openness(fire: Fire, look: THREE.Vector3, angle: number) {
  rayDirection
    .set(
      fire.pos.x + Math.sin(angle) * ORBIT_RADIUS,
      fire.ground + ORBIT_HEIGHT,
      fire.pos.z + Math.cos(angle) * ORBIT_RADIUS,
    )
    .sub(look);
  const length = rayDirection.length();
  rayDirection.divideScalar(length);
  ray.origin = { x: look.x, y: look.y, z: look.z };
  ray.dir = { x: rayDirection.x, y: rayDirection.y, z: rayDirection.z };
  const hit = world.castRay(
    ray,
    length + 0.6,
    true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    game.player.collider,
    undefined,
    isScenery,
  );
  return hit ? hit.timeOfImpact / (length + 0.6) : 1;
}
/** The point the camera looks at: between the fire and the knight, at chest height. */
export function lookPoint(fire: Fire, out: THREE.Vector3) {
  return out.set((fire.pos.x + restState.spot.x) / 2, fire.ground + 0.75, (fire.pos.z + restState.spot.z) / 2);
}
/** The best centre for the camera's arc, near `want`: open ground, and never from behind the knight. */
export function pickOrbit(fire: Fire, want: number) {
  const look = lookPoint(fire, new THREE.Vector3());
  let bestAngle = want,
    bestScore = -Infinity;
  for (let i = 0; i < 24; i++) {
    const angle = want + (i / 24) * Math.PI * 2;
    // the whole arc the camera sways through must be open
    let open = 1;
    for (const offset of [-ORBIT_SWAY - 0.15, -ORBIT_SWAY / 2, 0, ORBIT_SWAY / 2, ORBIT_SWAY + 0.15])
      open = Math.min(open, openness(fire, look, angle + offset));
    const offWant = Math.abs(Math.atan2(Math.sin(angle - want), Math.cos(angle - want)));
    // facing the knight matters too: never from straight behind his back
    const fromBehind = Math.abs(
      Math.atan2(Math.sin(angle - (restState.yaw + Math.PI)), Math.cos(angle - (restState.yaw + Math.PI))),
    );
    const score = open * 3 - offWant * 0.5 - (fromBehind < 0.9 ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

/** Place the camera on its arc this frame, pulled in when something stands between it and the fire. */
export function orbitShot(fire: Fire, lookTarget: THREE.Vector3) {
  const look = lookPoint(fire, lookTarget);
  camOverride.look.copy(look);
  const angle = restState.orbitCenter + Math.sin(restState.orbitSway) * ORBIT_SWAY;
  const dir = new THREE.Vector3(
    fire.pos.x + Math.sin(angle) * ORBIT_RADIUS,
    fire.ground + ORBIT_HEIGHT,
    fire.pos.z + Math.cos(angle) * ORBIT_RADIUS,
  ).sub(look);
  let length = dir.length();
  dir.divideScalar(length);
  ray.origin = { x: look.x, y: look.y, z: look.z };
  ray.dir = { x: dir.x, y: dir.y, z: dir.z };
  const hit = world.castRay(
    ray,
    length,
    true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    game.player.collider,
    undefined,
    isScenery,
  );
  if (hit) length = Math.max(1.6, hit.timeOfImpact - 0.4);
  const pos = camOverride.pos.copy(look).addScaledVector(dir, length);
  pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 0.5);
}
