// The killing blow: death effects for each kind, slow motion for the last foe, and the loot and experience.
import * as THREE from 'three';
import { music, sfx } from '../../core/audio';
import { rumble } from '../../core/input';
import { range, rng } from '../../core/math';
import { world } from '../../core/physics';
import { dropGold, dropPickup } from '../../game/combat';
import { FROST, VENOM, damageNumber, feel, flashLight, fx, shockwave } from '../../game/fx';
import { ENEMY_REWARDS, gainXp } from '../../game/progress';
import { game, type HitInfo } from '../../game/state';
import { leaveSeat } from './camp/activities';
import type { Enemy } from './enemy';
import { onKillHandler } from './events';

let killsThisFight = 0; // kills in the current skirmish

export function killEnemy(enemy: Enemy, info: HitInfo) {
  enemy.setState('dead');
  leaveSeat(enemy);
  enemy.campActivity = null;
  enemy.timeDead = 0;
  enemy.healthBar.visible = false;
  world.removeCollider(enemy.collider, false);
  const center = enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.5, 0));
  playDeathEffects(enemy, center);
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
  if (
    !game.enemies.some((other) => other !== enemy && other.engaged && other.position.distanceTo(enemy.position) < 25)
  ) {
    if (killsThisFight >= 3 && !enemy.isBoss) feel.slowmo(0.45);
    killsThisFight = 0;
  }
  if (enemy.isBoss) {
    feel.slowmo(1.4);
    music.stinger('victory');
  }
  dropRewards(enemy);
  enemy.dizzyStars && (enemy.dizzyStars.visible = false);
  onKillHandler?.(enemy.kind, enemy);
}

/** Burst of the right stuff for the kind (slime, blood, bone, frost, ichor) and a big finale for bosses. */
function playDeathEffects(enemy: Enemy, center: THREE.Vector3) {
  const kind = enemy.kind;
  if (kind === 'slime') {
    fx.burst(center, enemy.slimeParts!.color.clone().multiplyScalar(3), 40, 7, 0.2);
    sfx.squish();
  } else if (kind === 'bandit' || kind === 'banditArcher') {
    fx.burst(center, new THREE.Color(1.5, 0.15, 0.1), 20, 5, 0.1, 10);
    sfx.death();
  } else if (kind === 'ghoul') {
    fx.burst(center, new THREE.Color(0.6, 1.0, 0.25), 26, 5, 0.12, 8);
    fx.debris(center, new THREE.Color(0x7d8a6a), 10, 5, 0.16);
  } else if (kind === 'wraith') {
    fx.burst(center, FROST[2], 50, 6, 0.14, -2);
    shockwave(enemy.position, 5, FROST[0].clone());
    sfx.hiss();
  } else if (enemy.humanoid && !enemy.isBoss) {
    fx.debris(center, new THREE.Color(0xe8e2d0), 16, 6, 0.22);
    fx.burst(center, new THREE.Color(3, 0.6, 0.3), 16, 4, 0.1);
  } else if (!enemy.isBoss) {
    fx.burst(center, kind === 'wolf' ? new THREE.Color(1.6, 0.2, 0.15) : VENOM[0], 24, 5, 0.12, 8);
    if (kind === 'wolf') sfx.howl();
  } else {
    const palette = enemy.bossPalette();
    fx.debris(
      center,
      new THREE.Color(kind === 'treant' ? 0x5a4030 : kind === 'chief' ? 0x6a4a30 : 0x7c7770),
      40,
      10,
      0.6,
    );
    fx.burst(center, palette[0], 140, 12, 0.25);
    fx.explosion(center, 4, palette);
    shockwave(enemy.position, 18, palette[1].clone());
    flashLight(center, palette[1], 40, 1.2);
    feel.addShake(1.2);
    sfx.slam();
    (sfx.roar(), rumble(0.6, 0.2, 600));
  }
}

/** Health orbs, experience straight away, gold and the odd flask charge on the ground. */
function dropRewards(enemy: Enemy) {
  const kind = enemy.kind;
  if (rng() < (kind === 'slime' ? 0.3 : 0.45)) dropPickup(enemy.position);
  if (enemy.isBoss) for (let i = 0; i < 6; i++) dropPickup(enemy.position);
  // bounty: experience straight away, gold and the odd flask charge on the ground
  const [xp, [minGold, maxGold]] = ENEMY_REWARDS[kind] ?? [10, [1, 3]];
  const xpGain = Math.round(xp * (enemy.elite ? 3 : 1));
  gainXp(xpGain);
  damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.9, 0)), `+${xpGain} xp`, 'xp');
  dropGold(
    enemy.position,
    Math.round(range(minGold, maxGold + 0.99) * (enemy.elite ? 4 : 1)) | 0,
    enemy.isBoss ? 2.6 : enemy.elite ? 1.8 : 1,
  );
  if (enemy.elite || enemy.isBoss || (kind !== 'spiderling' && rng() < 0.08)) dropPickup(enemy.position, 'potion');
}
