/**
 * Projectiles: fire bolts, arrows, thrown bones and boulders, webs and seeds, from the player or
 * enemies. `spawnProjectile` launches one; `updateProjectiles` flies, collides and lands them every
 * frame (including parries and shield blocks). `lob` and `leadTarget` help enemies aim.
 */
export type { ProjKind, ProjOpts } from './types';
export { spawnProjectile } from './spawn';
export { lob, leadTarget } from './aiming';
export { updateProjectiles } from './update';
