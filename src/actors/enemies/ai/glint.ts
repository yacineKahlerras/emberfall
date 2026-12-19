// The warning flare before a blow lands: gold means "parry this", red means "get out of the way".
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { feel, glint } from '../../../game/fx';
import type { Enemy } from '../enemy';
import type { EnemyAttack } from '../types';

const _glintPosition = new THREE.Vector3();

/** The flare that tells you when to parry (gold) or to get away (red). */
export function showGlintCue(enemy: Enemy, attack: EnemyAttack) {
  const kind = enemy.kind;
  if (kind === 'slime' || kind === 'spiderling') return;
  if (attack.windup < 0.3 && !attack.isUnblockable) return; // quick follow-ups in a chain: the opener already warned you
  const color = attack.isUnblockable ? feel.glintDanger : feel.glintParry; // [a11y] palette: fx.ts setGlintPalette
  if (enemy.distanceToPlayer < 25) sfx.glint(!!attack.isUnblockable);
  const size = (attack.isUnblockable ? 1.6 : 1.05) * (enemy.isBoss ? 1.9 : enemy.elite ? 1.25 : 1);
  const humanoid = enemy.humanoid;
  if (humanoid) {
    const anchor = attack.isUnblockable
      ? humanoid.head
      : humanoid.blade
        ? humanoid.bladeTip
        : (humanoid.staffOrb ?? (kind === 'archer' || kind === 'banditArcher' ? humanoid.rig.handL : humanoid.head));
    humanoid.root.updateMatrixWorld(true);
    glint(anchor.getWorldPosition(_glintPosition), color, size, attack.isUnblockable ? 0.45 : 0.32, anchor);
  } else {
    // beasts: a flash in the eyes
    _glintPosition
      .set(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw))
      .multiplyScalar(enemy.radius * 1.05)
      .add(enemy.position);
    _glintPosition.y += enemy.height * 0.6;
    glint(_glintPosition, color, size, 0.3);
  }
}
