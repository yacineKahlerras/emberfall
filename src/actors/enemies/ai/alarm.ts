// Spotting the player: shout, and rouse nearby friends of the same kind or camp.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { pick, range, rng } from '../../../core/math';
import { damageNumber } from '../../../game/fx';
import { bark, mayBark } from '../../../game/schedule';
import { game } from '../../../game/state';
import { ALARM_LINES } from '../camp/lines';
import { CAMP_KINDS } from '../camp/types';
import type { Enemy } from '../enemy';
import { onAlertHandler } from '../events';

export function raiseAlarm(enemy: Enemy) {
  enemy.setState('alert');
  damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.4, 0)), '!', 'alert');
  if (enemy.kind === 'wolf' && rng() < 0.6) sfx.howl();
  else if (enemy.distanceToPlayer < 30) onAlertHandler?.(enemy);
  if (enemy.humanoid && CAMP_KINDS.includes(enemy.kind) && enemy.distanceToPlayer < 30 && mayBark(1.5))
    bark(enemy.humanoid.head, pick(ALARM_LINES), 0.5, 2.2);
  enemy.campActivity = null;
  // call nearby friends of the same kind (or camp) that can see this one; sleepers take a moment to wake
  for (const friend of game.enemies) {
    if (
      friend === enemy ||
      friend.state !== 'idle' ||
      (friend.kind !== enemy.kind && (!enemy.camp || friend.camp !== enemy.camp))
    )
      continue;
    if (friend.position.distanceTo(enemy.position) < 12) {
      if (friend.campActivity === 'sleep') friend.wake(range(1.3, 2.4));
      else if (friend.campActivity !== 'wake') {
        friend.setState('alert');
        friend.timeInState = -range(0.1, 0.5);
      }
    }
  }
}
