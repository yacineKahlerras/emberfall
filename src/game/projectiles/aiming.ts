// Aiming helpers for enemy throwers and archers: lobbed arcs and leading a moving player.
import * as THREE from 'three';
import { game } from '../state';

/** Velocity that lobs a projectile from a to b under gravity g, arriving after time t. */
export function lobVelocity(a: THREE.Vector3, b: THREE.Vector3, g: number, t: number) {
  return new THREE.Vector3((b.x - a.x) / t, (b.y - a.y) / t + 0.5 * g * t, (b.z - a.z) / t);
}

/** Where to aim at a moving player so a projectile of the given speed meets them. */
export function aimAtMovingPlayer(from: THREE.Vector3, speed: number, lead = 1) {
  const player = game.player;
  const target = player.position.clone().add(new THREE.Vector3(0, 1.1, 0));
  const flightTime = from.distanceTo(target) / speed;
  return target.addScaledVector(player.velocity, flightTime * lead);
}
