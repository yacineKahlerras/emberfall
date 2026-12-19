// Soft lock: which enemy a swing or spell should turn toward (the locked-on target first, else the best one in front).
import type * as THREE from 'three';
import { clamp } from '../../core/math';
import { lockOn } from '../../game/lockon';
import { game, type Hittable } from '../../game/state';
import type { Player } from './player';

/** Soft lock: the closest enemy roughly in front, if any. */
export function findSoftTarget(player: Player, direction: THREE.Vector3, range = 6, cone = 1.4): Hittable | null {
  const lockTarget = lockOn.target;
  if (
    lockTarget &&
    lockTarget.canBeHit() &&
    lockTarget.position.distanceTo(player.position) < Math.max(range, 8) + lockTarget.radius
  )
    return lockTarget;
  let best: Hittable | null = null,
    bestScore = Infinity;
  for (const enemy of game.enemies) {
    if (!enemy.canBeHit()) continue;
    const toEnemy = enemy.position.clone().sub(player.position).setY(0);
    const distance = toEnemy.length();
    if (distance > range + enemy.radius) continue;
    const angle = Math.acos(clamp(toEnemy.normalize().dot(direction), -1, 1));
    if (angle > cone) continue;
    const score = distance + angle * 3;
    if (score < bestScore) {
      bestScore = score;
      best = enemy;
    }
  }
  return best;
}
