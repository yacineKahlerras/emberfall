// States the enemy doesn't choose: flinching from a hit, reeling from a stagger, and lying dead.
import type { Enemy } from '../enemy';
import { updateCorpse } from '../corpse';
import { isReadyToRespawn, removeFromWorld, respawn } from '../respawn';
import type { AiFrame } from './frame';

export function updateHurt(enemy: Enemy) {
  if (enemy.timeInState > 0.35) enemy.setState('chase');
}

export function updateStagger(enemy: Enemy) {
  if (enemy.timeInState > enemy.staggerDuration) enemy.setState('chase');
}

/** The corpse crumbles; later the enemy respawns at home, or (summons, spiderlings) leaves for good. */
export function updateDead(enemy: Enemy, frame: AiFrame) {
  enemy.timeDead += frame.dt;
  updateCorpse(enemy, frame.dt);
  if (isReadyToRespawn(enemy)) respawn(enemy);
  if ((enemy.summoned || (!enemy.def.respawn && enemy.kind === 'spiderling')) && enemy.timeDead > 4)
    removeFromWorld(enemy);
}
