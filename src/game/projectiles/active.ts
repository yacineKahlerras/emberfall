// The list of projectiles currently in the world.
import { scene } from '../../core/engine';
import type { Projectile } from './types';

export const activeProjectiles: Projectile[] = [];

/** Take a projectile out of the scene and out of the list. */
export function removeProjectileAt(i: number) {
  scene.remove(activeProjectiles[i].model);
  activeProjectiles.splice(i, 1);
}
