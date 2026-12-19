// Where the knight's head turns: toward whoever is talking, a foe, a villager or something usable,
// otherwise roughly where the camera looks.
import type * as THREE from 'three';
import { angleDelta, clamp, damp, lerp } from '../../core/math';
import { interactables } from '../../game/interact';
import { lockOn } from '../../game/lockon';
import { game } from '../../game/state';
import type { Player } from './player';

/**
 * Where the knight's eyes go: whoever is talking to them, a foe nearby, a villager close by,
 * something to pick up or use; otherwise roughly where the camera is looking. Angles are clamped
 * so the head never turns further than a neck can.
 */
export function updateLook(player: Player, dt: number, isRiding: boolean) {
  const position = player.position;
  if ((player.lookRetargetTimer -= dt) <= 0) {
    player.lookRetargetTimer = 0.25;
    player.lookTarget = null;
    let bestScore = Infinity;
    const consider = (point: THREE.Vector3, maxDistance: number, bias: number, height: number) => {
      const dx = point.x - position.x,
        dz = point.z - position.z,
        distanceSq = dx * dx + dz * dz;
      if (distanceSq > maxDistance * maxDistance || distanceSq < 0.04) return;
      const relativeAngle = Math.abs(angleDelta(player.yaw, Math.atan2(dx, dz)));
      if (relativeAngle > 2.0) return; // behind: don't crane round
      const score = Math.sqrt(distanceSq) * (1 + relativeAngle * 0.5) + bias;
      if (score < bestScore) {
        bestScore = score;
        player.lookTarget = point;
        player.lookTargetHeight = height;
      }
    };
    const talking = game.npcs.find((n) => n.isTalking);
    if (talking) {
      player.lookTarget = talking.position;
      player.lookTargetHeight = 1.55 * talking.model.scale;
      bestScore = -Infinity;
    } else {
      const lockTarget = lockOn.target;
      if (lockTarget) {
        player.lookTarget = lockTarget.position;
        player.lookTargetHeight = lockTarget.height * 0.75;
        bestScore = -Infinity;
      } else {
        for (const e of game.enemies) if (e.engaged) consider(e.position, 14, -4, e.height * 0.75);
        if (!isRiding) {
          for (const n of game.npcs) consider(n.position, 5.5, 1, 1.55 * n.model.scale);
          for (const it of interactables) if (it.enabled) consider(it.pos, 3.2, 1.5, 0.4);
        }
      }
    }
  }
  let targetYaw = 0,
    targetPitch = 0;
  if (player.lookTarget && player.alive) {
    const point = player.lookTarget;
    const dx = point.x - position.x,
      dz = point.z - position.z,
      flatDistance = Math.hypot(dx, dz);
    targetYaw = angleDelta(player.yaw, Math.atan2(dx, dz));
    targetPitch = -Math.atan2(point.y + player.lookTargetHeight - (position.y + 1.62), Math.max(flatDistance, 0.5));
    if (Math.abs(targetYaw) > 2.1) targetYaw = targetPitch = 0;
  } else if (player.alive && !player.attackState && !player.rollState) {
    // nothing in particular: glance where the camera looks (only when it's roughly ahead)
    const relativeAngle = angleDelta(player.yaw, game.cameraYaw);
    if (Math.abs(relativeAngle) < 1.9) targetYaw = relativeAngle * 0.7;
  }
  const turnScale = isRiding ? 0.6 : 1;
  player.lookYaw = lerp(player.lookYaw, clamp(targetYaw, -1.15, 1.15) * turnScale, damp(6, dt));
  player.lookPitch = lerp(player.lookPitch, clamp(targetPitch, -0.45, 0.4), damp(5, dt));
}
