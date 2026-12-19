// The corpse after death: slide back with the blow, lie still, then sink and crumble into embers and ash.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { angleDelta, damp, range, rng } from '../../core/math';
import { FIRE, FROST, VENOM, fx } from '../../game/fx';
import { heightAt } from '../../world/layout';
import type { Enemy } from './enemy';

const _ashPosition = new THREE.Vector3();

/** Death: slide back with the blow, lie still, then crumble into embers and ash. */
export function updateCorpse(enemy: Enemy, dt: number) {
  const timeDead = enemy.timeDead;
  if (timeDead < 0.7 && enemy.knockback.lengthSq() > 0.01) {
    const isOutdoors = Math.abs(enemy.position.y - heightAt(enemy.position.x, enemy.position.z)) < 0.4;
    enemy.position.addScaledVector(enemy.knockback, dt);
    enemy.knockback.multiplyScalar(Math.max(0, 1 - 7 * dt));
    if (isOutdoors) {
      enemy.position.y = heightAt(enemy.position.x, enemy.position.z);
      enemy.root.position.y = enemy.position.y;
    }
    enemy.root.position.x = enemy.position.x;
    enemy.root.position.z = enemy.position.z;
  }
  if (timeDead < 0.4 && !enemy.slimeParts) enemy.yaw += angleDelta(enemy.yaw, enemy.deathYaw) * damp(14, dt);
  if (enemy.slimeParts) {
    if (timeDead > 0.6) enemy.root.visible = false;
    return;
  }
  const lieStillTime = enemy.isBoss ? 3 : 1.1,
    meltTime = enemy.isBoss ? 2.2 : 1.1;
  if (timeDead < lieStillTime || !enemy.root.visible) return;
  const meltProgress = (timeDead - lieStillTime) / meltTime;
  const ashSize = enemy.isBoss ? 2.2 : enemy.modelScale * (enemy.elite ? 1.2 : 1);
  if (!enemy.isDissolving) {
    enemy.isDissolving = true;
    if (enemy.distanceToPlayer < 18) sfx.dissolve();
  }
  if (meltProgress < 1) {
    // embers lift off the body as it sinks
    const emberCount = (enemy.isBoss ? 120 : 45) * dt * (1 - meltProgress * 0.5);
    const emberColor = ashColor(enemy);
    for (let i = 0; i < emberCount + (rng() < emberCount % 1 ? 1 : 0) - (emberCount % 1); i++) {
      const angle = rng() * Math.PI * 2,
        radius = Math.sqrt(rng()) * enemy.radius * (enemy.humanoid ? 1.6 : 1.2);
      _ashPosition.set(
        enemy.position.x + Math.cos(angle) * radius,
        enemy.root.position.y + range(0.05, 0.35) * ashSize,
        enemy.position.z + Math.sin(angle) * radius,
      );
      fx.ash(_ashPosition, emberColor, ashSize);
    }
    enemy.root.position.y -= dt * (enemy.isBoss ? 0.5 : 0.35);
    if (meltProgress > 0.7) {
      const remaining = 1 - (meltProgress - 0.7) / 0.3;
      enemy.root.scale.set(1, Math.max(0.05, remaining), 1);
    }
  } else {
    enemy.root.visible = false;
    _ashPosition.copy(enemy.position).setY(enemy.root.position.y + 0.1);
    fx.ashPuff(_ashPosition, ashColor(enemy), enemy.isBoss ? 14 : 5, ashSize);
  }
}

/** The colour the body burns away in: frost for spirits, sickly green for the rotten and the forest, else fire. */
export function ashColor(enemy: Enemy) {
  const kind = enemy.kind;
  return kind === 'wraith' || kind === 'lich'
    ? FROST[2]
    : kind === 'ghoul' || kind === 'treant' || kind === 'brood' || kind === 'spider'
      ? VENOM[0]
      : FIRE[0];
}
