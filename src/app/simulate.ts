// One gameplay step: moves the player, enemies, townsfolk, animals and projectiles, then steps the physics world.
import { world } from '../core/physics';
import { updateCritters } from '../actors/critters';
import { updateDog } from '../actors/dog';
import { updateHorse } from '../actors/horse';
import { updateSpikes } from '../actors/enemies';
import { updateReactive } from '../world/reactive';
import { updateFishing } from '../game/fishing';
import { updateProjectiles } from '../game/projectiles';
import { updateInteractables } from '../game/interact';
import { updatePickups } from '../game/combat';
import { updateStory } from '../game/story';
import { game } from '../game/state';

/**
 * `dt` is gameplay time (slowed by hit-stop). `isFightFrozen` is true while talking or reading the victory card:
 * enemies and their projectiles hold still (no free hits either way, no free stalling).
 */
export function updateActors(dt: number, isFightFrozen: boolean) {
  const enemyDt = isFightFrozen ? 0 : dt;
  game.player.update(dt);
  for (const enemy of game.enemies) enemy.update(enemyDt);
  for (const npc of game.npcs) npc.update(dt);
  updateStory(dt);
  updateCritters(dt);
  updateDog(dt);
  updateHorse(dt);
  updatePickups(dt);
  updateReactive(dt);
  updateProjectiles(enemyDt);
  updateSpikes(enemyDt);
  updateInteractables(dt);
  updateFishing(dt);
}

export function stepPhysics(dt: number) {
  world.timestep = Math.max(dt, 1e-4);
  world.step();
}
