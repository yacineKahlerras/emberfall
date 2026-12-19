// Creating enemies and putting them in the world's lists; also refilling fallen camps.
import { rng } from '../../core/math';
import { game } from '../../game/state';
import { Enemy } from './enemy';
import { ENEMY_STATS } from './stats';
import { setSummonSpawner } from './summon';
import type { Kind, SpawnOpts } from './types';

export function spawnEnemy(kind: Kind, x: number, z: number, opts: SpawnOpts = {}) {
  if (opts.elite === undefined)
    opts.elite = !ENEMY_STATS[kind].boss && kind !== 'spiderling' && !opts.sentry && rng() < 0.1;
  const enemy = new Enemy(kind, x, z, opts);
  game.enemies.push(enemy);
  game.targets.push(enemy);
  return enemy;
}
setSummonSpawner(spawnEnemy);

/** Praying at a shrine wakes the fallen: every camp refills once the player is away from it. */
export function resetCamps() {
  for (const enemy of game.enemies) enemy.markForReset();
}
