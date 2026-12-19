// Choosing and starting attacks, and the warning glint before a blow lands.
import { sfx } from '../../../core/audio';
import { rng } from '../../../core/math';
import { feel, glint } from '../../../game/fx';
import { ATTACKS_BY_KIND } from '../attacks';
import type { Enemy } from '../enemy';
import type { EnemyAttack } from '../types';
import * as THREE from 'three';

const _glintPosition = new THREE.Vector3();

export function pickAttack(enemy: Enemy, dist: number): EnemyAttack | null {
  const list = ATTACKS_BY_KIND[enemy.kind].filter(
    (a) =>
      a.weight > 0 &&
      dist >= a.minRange &&
      dist <= a.maxRange &&
      (enemy.attackCooldowns.get(a.id) ?? 0) <= 0 &&
      (!a.isPhase2Only || enemy.isEnraged),
  );
  if (!list.length) return null;
  let r = rng() * list.reduce((s, a) => s + a.weight, 0);
  for (const a of list) if ((r -= a.weight) <= 0) return a;
  return list[0];
}

export function startAttack(enemy: Enemy, a: EnemyAttack) {
  enemy.currentAttack = a;
  enemy.attackCooldowns.set(a.id, a.cooldown * (enemy.isEnraged ? 0.7 : 1));
  enemy.hasHitLanded = false;
  enemy.hasGlinted = false;
  enemy.setState('windup');
  a.onStart?.(enemy);
  if (enemy.kind === 'slime') enemy.currentAttack = { ...a };
}

/** The flare that tells you when to parry (gold) or to get away (red). */
export function showGlintCue(enemy: Enemy, a: EnemyAttack) {
  const k = enemy.kind;
  if (k === 'slime' || k === 'spiderling') return;
  if (a.windup < 0.3 && !a.isUnblockable) return; // quick follow-ups in a chain: the opener already warned you
  const color = a.isUnblockable ? feel.glintDanger : feel.glintParry; // [a11y] palette: fx.ts setGlintPalette
  if (enemy.distanceToPlayer < 25) sfx.glint(!!a.isUnblockable);
  const size = (a.isUnblockable ? 1.6 : 1.05) * (enemy.isBoss ? 1.9 : enemy.elite ? 1.25 : 1);
  const h = enemy.humanoid;
  if (h) {
    const anchor = a.isUnblockable
      ? h.head
      : h.blade
        ? h.bladeTip
        : (h.staffOrb ?? (k === 'archer' || k === 'banditArcher' ? h.rig.handL : h.head));
    h.root.updateMatrixWorld(true);
    glint(anchor.getWorldPosition(_glintPosition), color, size, a.isUnblockable ? 0.45 : 0.32, anchor);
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
