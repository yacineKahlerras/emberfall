// Dying: the death blow's effects and rewards, then the corpse lying still and crumbling to ash.
import { music, sfx } from '../../core/audio';
import { rumble } from '../../core/input';
import { angleDelta, damp, range, rng } from '../../core/math';
import { world } from '../../core/physics';
import { dropGold, dropOrb } from '../../game/combat';
import { FIRE, FROST, VENOM, damageNumber, feel, flashLight, fx, shockwave } from '../../game/fx';
import { BOUNTY, gainXp } from '../../game/progress';
import { game, type HitInfo } from '../../game/state';
import { heightAt } from '../../world/layout';
import { leaveSeat } from './camp/activities';
import type { Enemy } from './enemy';
import { onKillHandler } from './events';
import * as THREE from 'three';

let killsThisFight = 0; // kills in the current skirmish

export function killEnemy(enemy: Enemy, info: HitInfo) {
  enemy.setState('dead');
  leaveSeat(enemy);
  enemy.campActivity = null;
  enemy.timeDead = 0;
  enemy.healthBar.visible = false;
  world.removeCollider(enemy.collider, false);
  const center = enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.5, 0));
  const k = enemy.kind;
  if (k === 'slime') {
    fx.burst(center, enemy.slimeParts!.color.clone().multiplyScalar(3), 40, 7, 0.2);
    sfx.squish();
  } else if (k === 'bandit' || k === 'banditArcher') {
    fx.burst(center, new THREE.Color(1.5, 0.15, 0.1), 20, 5, 0.1, 10);
    sfx.death();
  } else if (k === 'ghoul') {
    fx.burst(center, new THREE.Color(0.6, 1.0, 0.25), 26, 5, 0.12, 8);
    fx.debris(center, new THREE.Color(0x7d8a6a), 10, 5, 0.16);
  } else if (k === 'wraith') {
    fx.burst(center, FROST[2], 50, 6, 0.14, -2);
    shockwave(enemy.position, 5, FROST[0].clone());
    sfx.hiss();
  } else if (enemy.humanoid && !enemy.isBoss) {
    fx.debris(center, new THREE.Color(0xe8e2d0), 16, 6, 0.22);
    fx.burst(center, new THREE.Color(3, 0.6, 0.3), 16, 4, 0.1);
  } else if (!enemy.isBoss) {
    fx.burst(center, k === 'wolf' ? new THREE.Color(1.6, 0.2, 0.15) : VENOM[0], 24, 5, 0.12, 8);
    if (k === 'wolf') sfx.howl();
  } else {
    const c = enemy.bossPalette();
    fx.debris(center, new THREE.Color(k === 'treant' ? 0x5a4030 : k === 'chief' ? 0x6a4a30 : 0x7c7770), 40, 10, 0.6);
    fx.burst(center, c[0], 140, 12, 0.25);
    fx.explosion(center, 4, c);
    shockwave(enemy.position, 18, c[1].clone());
    flashLight(center, c[1], 40, 1.2);
    feel.addShake(1.2);
    sfx.slam();
    (sfx.roar(), rumble(0.6, 0.2, 600));
  }
  // killing blow: knocked back along the hit and falls away from it
  enemy.knockback.addScaledVector(info.dir, Math.min(6, info.knock * 0.6) + 2);
  enemy.deathYaw = Math.atan2(-info.dir.x, -info.dir.z);
  enemy.root.scale.set(1, 1, 1);
  enemy.root.rotation.x = enemy.root.rotation.z = 0;
  enemy.recoilSquash = enemy.recoilVelocity = 0;
  if (enemy.elite) {
    // elites go down with a moment of their own
    feel.slowmo(0.5);
    feel.addShake(0.6);
    shockwave(enemy.position, 7, new THREE.Color(3.2, 2, 0.5));
    flashLight(center, new THREE.Color(1, 0.7, 0.3), 16, 0.5);
    fx.burst(center, new THREE.Color(4, 2.6, 0.6), 50, 7, 0.12);
    sfx.slam();
  }
  feel.freeze(enemy.isBoss ? 0.45 : enemy.elite ? 0.16 : info.crit ? 0.12 : 0.09);
  // the last foe of a fight falls in slow motion
  killsThisFight++;
  if (!game.enemies.some((o) => o !== enemy && o.engaged && o.position.distanceTo(enemy.position) < 25)) {
    if (killsThisFight >= 3 && !enemy.isBoss) feel.slowmo(0.45);
    killsThisFight = 0;
  }
  if (enemy.isBoss) {
    feel.slowmo(1.4);
    music.stinger('victory');
  }
  if (rng() < (k === 'slime' ? 0.3 : 0.45)) dropOrb(enemy.position);
  if (enemy.isBoss) for (let i = 0; i < 6; i++) dropOrb(enemy.position);
  // bounty: experience straight away, gold and the odd flask charge on the ground
  const [xp, [g0, g1]] = BOUNTY[k] ?? [10, [1, 3]];
  const xpGain = Math.round(xp * (enemy.elite ? 3 : 1));
  gainXp(xpGain);
  damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.9, 0)), `+${xpGain} xp`, 'xp');
  dropGold(
    enemy.position,
    Math.round(range(g0, g1 + 0.99) * (enemy.elite ? 4 : 1)) | 0,
    enemy.isBoss ? 2.6 : enemy.elite ? 1.8 : 1,
  );
  if (enemy.elite || enemy.isBoss || (k !== 'spiderling' && rng() < 0.08)) dropOrb(enemy.position, 'potion');
  enemy.dizzyStars && (enemy.dizzyStars.visible = false);
  onKillHandler?.(enemy.kind, enemy);
}

const _ashPosition = new THREE.Vector3();

/** Death: slide back with the blow, lie still, then crumble into embers and ash. */
export function updateCorpse(enemy: Enemy, dt: number) {
  const t = enemy.timeDead;
  if (t < 0.7 && enemy.knockback.lengthSq() > 0.01) {
    const outdoors = Math.abs(enemy.position.y - heightAt(enemy.position.x, enemy.position.z)) < 0.4;
    enemy.position.addScaledVector(enemy.knockback, dt);
    enemy.knockback.multiplyScalar(Math.max(0, 1 - 7 * dt));
    if (outdoors) {
      enemy.position.y = heightAt(enemy.position.x, enemy.position.z);
      enemy.root.position.y = enemy.position.y;
    }
    enemy.root.position.x = enemy.position.x;
    enemy.root.position.z = enemy.position.z;
  }
  if (t < 0.4 && !enemy.slimeParts) enemy.yaw += angleDelta(enemy.yaw, enemy.deathYaw) * damp(14, dt);
  if (enemy.slimeParts) {
    if (t > 0.6) enemy.root.visible = false;
    return;
  }
  const lie = enemy.isBoss ? 3 : 1.1,
    melt = enemy.isBoss ? 2.2 : 1.1;
  if (t < lie || !enemy.root.visible) return;
  const k = (t - lie) / melt;
  const sz = enemy.isBoss ? 2.2 : enemy.modelScale * (enemy.elite ? 1.2 : 1);
  if (!enemy.isDissolving) {
    enemy.isDissolving = true;
    if (enemy.distanceToPlayer < 18) sfx.dissolve();
  }
  if (k < 1) {
    // embers lift off the body as it sinks
    const n = (enemy.isBoss ? 120 : 45) * dt * (1 - k * 0.5);
    const hot = ashColor(enemy);
    for (let i = 0; i < n + (rng() < n % 1 ? 1 : 0) - (n % 1); i++) {
      const a = rng() * Math.PI * 2,
        r = Math.sqrt(rng()) * enemy.radius * (enemy.humanoid ? 1.6 : 1.2);
      _ashPosition.set(
        enemy.position.x + Math.cos(a) * r,
        enemy.root.position.y + range(0.05, 0.35) * sz,
        enemy.position.z + Math.sin(a) * r,
      );
      fx.ash(_ashPosition, hot, sz);
    }
    enemy.root.position.y -= dt * (enemy.isBoss ? 0.5 : 0.35);
    if (k > 0.7) {
      const f = 1 - (k - 0.7) / 0.3;
      enemy.root.scale.set(1, Math.max(0.05, f), 1);
    }
  } else {
    enemy.root.visible = false;
    _ashPosition.copy(enemy.position).setY(enemy.root.position.y + 0.1);
    fx.ashPuff(_ashPosition, ashColor(enemy), enemy.isBoss ? 14 : 5, sz);
  }
}

export function ashColor(enemy: Enemy) {
  const k = enemy.kind;
  return k === 'wraith' || k === 'lich'
    ? FROST[2]
    : k === 'ghoul' || k === 'treant' || k === 'brood' || k === 'spider'
      ? VENOM[0]
      : FIRE[0];
}
