// Where an incidental sound happens: a random spot around the listener.
import type { Vec } from '../engine';
import { randomBetween, listener } from '../engine';

/** Where an incidental sound happens: around the listener at some distance. */
export function randomSpotAroundListener(minDistance: number, maxDistance: number, y = 2): Vec {
  const angle = Math.random() * Math.PI * 2,
    distance = randomBetween(minDistance, maxDistance);
  return { x: listener.x + Math.cos(angle) * distance, y: listener.y + y, z: listener.z + Math.sin(angle) * distance };
}
