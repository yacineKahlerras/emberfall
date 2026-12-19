// Lets an attack raise new enemies mid-fight (spiderlings, bandit reinforcements, risen ghouls).
// spawn.ts plugs spawnEnemy in here, so attack files need not import spawn.ts (that would be an import cycle).
import type { Enemy } from './enemy';
import type { Kind, SpawnOpts } from './types';

type SpawnFunction = (kind: Kind, x: number, z: number, opts?: SpawnOpts) => Enemy;
let spawnFunction: SpawnFunction | null = null;

/** Called once by spawn.ts. */
export function setSummonSpawner(spawn: SpawnFunction) {
  spawnFunction = spawn;
}

/** Spawn an enemy from inside an attack (same as spawnEnemy). */
export function summonEnemy(kind: Kind, x: number, z: number, opts?: SpawnOpts) {
  return spawnFunction!(kind, x, z, opts);
}
