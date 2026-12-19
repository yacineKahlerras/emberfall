// Taking a hit: blocks, ripostes, sneak attacks, flinching, hit effects, and a boss's enrage.
import { sfx } from '../../core/audio';
import { rumble } from '../../core/input';
import { rng } from '../../core/math';
import { FROST, VENOM, damageNumber, feel, flashLight, fx, shockwave } from '../../game/fx';
import { game, type HitInfo } from '../../game/state';
import { killEnemy } from './death';
import type { Enemy } from './enemy';
import { areaHit } from './hits';
import * as THREE from 'three';

export function takeHit(enemy: Enemy, info: HitInfo) {
  if (!enemy.canBeHit()) return;
  if (enemy.state === 'dormant') {
    enemy.awaken();
    return;
  }
  let dmg = info.damage;
  // caught asleep: the first blow lands as a sneak attack
  const sneak = enemy.state === 'idle' && (enemy.campActivity === 'sleep' || enemy.campActivity === 'wake');
  if (sneak) {
    dmg = Math.round(dmg * 2.5);
    enemy.campActivity = null;
    feel.freeze(0.12);
    damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.9, 0)), 'SNEAK ATTACK', 'crit');
  }
  const hitPos = enemy.position
    .clone()
    .add(new THREE.Vector3(0, enemy.height * 0.55, 0))
    .addScaledVector(info.dir, -enemy.radius * 0.8);
  // shield skeletons block frontal blows unless they are mid-swing or the hit is heavy
  if (
    enemy.kind === 'shieldSkel' &&
    !info.heavy &&
    enemy.state !== 'windup' &&
    enemy.state !== 'strike' &&
    enemy.state !== 'stagger'
  ) {
    const fwd = new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
    if (fwd.dot(info.dir) < -0.35) {
      dmg = Math.round(dmg * 0.15);
      fx.sparks(hitPos, undefined, 14, 6);
      sfx.block();
      damageNumber(hitPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 'Blocked', 'info');
      enemy.hp -= dmg;
      enemy.humanoid && (enemy.hitFlashTimer = 0.05);
      kickRecoil(enemy, info.dir, 0.35);
      if (enemy.state === 'idle' || enemy.state === 'return') enemy.setState('chase');
      return;
    }
  }
  // the first blow after a parry is a riposte: a big, crunchy payoff for timing the shield
  const riposte = enemy.state === 'stagger' && enemy.isRiposteOpen;
  if (riposte) {
    enemy.isRiposteOpen = false;
    dmg = Math.round(dmg * 2.6);
    feel.freeze(0.2);
    feel.addShake(0.5);
    fx.sparks(hitPos, new THREE.Color(6, 3.5, 1.2), 30, 11);
    flashLight(hitPos, new THREE.Color(1, 0.7, 0.35), 10, 0.2);
    damageNumber(hitPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 'RIPOSTE', 'crit');
  } else if (enemy.state === 'stagger') dmg = Math.round(dmg * 1.5);
  enemy.hp -= dmg;
  enemy.hitFlashTimer = info.crit || riposte || sneak ? 0.16 : 0.1;
  kickRecoil(enemy, info.dir, (info.crit || riposte || sneak ? 1.5 : 1) * (info.heavy ? 1.3 : 1));
  enemy.chipDrainDelay = 0.45;
  enemy.healthBarPop = 1;
  damageNumber(
    hitPos.clone().add(new THREE.Vector3(0, 0.6, 0)),
    info.crit || riposte || sneak ? `${dmg}!` : `${dmg}`,
    info.crit || riposte || sneak ? 'crit' : 'hit',
    enemy,
  );
  const k = enemy.kind;
  if (k === 'slime') {
    fx.burst(hitPos, enemy.slimeParts!.color.clone().multiplyScalar(2.5), 14, 4, 0.12);
    sfx.squish();
    enemy.knockback.addScaledVector(info.dir, info.knock * 1.3);
    enemy.verticalSpeed = 4;
  } else if (k === 'bandit' || k === 'banditArcher' || k === 'chief') {
    fx.burst(hitPos, new THREE.Color(1.5, 0.15, 0.1), 12, 4, 0.09, 10);
    if (k === 'chief') {
      fx.sparks(hitPos, undefined, 10);
      sfx.clang();
    } else sfx.hit();
    enemy.knockback.addScaledVector(info.dir, info.knock * (k === 'chief' ? 0.1 : 1));
  } else if (k === 'ghoul') {
    fx.burst(hitPos, new THREE.Color(0.6, 1.0, 0.25), 12, 4, 0.1, 10);
    fx.debris(hitPos, new THREE.Color(0x7d8a6a), 3, 4, 0.1);
    sfx.squish();
    enemy.knockback.addScaledVector(info.dir, info.knock * 1.1);
  } else if (k === 'wraith' || k === 'lich') {
    fx.burst(hitPos, FROST[2], 16, 5, 0.12, -1);
    sfx.clang();
    enemy.knockback.addScaledVector(info.dir, info.knock * (k === 'lich' ? 0.06 : 0.8));
  } else if (k === 'skeleton' || k === 'shieldSkel' || k === 'archer' || k === 'mage') {
    fx.sparks(hitPos, undefined, 16);
    fx.debris(hitPos, new THREE.Color(0xe8e2d0), 3, 4, 0.12);
    sfx.impact('bone', !!info.heavy);
    enemy.knockback.addScaledVector(info.dir, info.knock);
  } else if (k === 'wolf' || k === 'spider' || k === 'spiderling') {
    fx.burst(
      hitPos,
      k === 'wolf' ? new THREE.Color(1.6, 0.2, 0.15) : VENOM[1].clone().multiplyScalar(0.6),
      12,
      4,
      0.1,
      10,
    );
    sfx.hit();
    enemy.knockback.addScaledVector(info.dir, info.knock * 1.1);
  } else if (k === 'treant') {
    fx.debris(hitPos, new THREE.Color(0x5a4030), 5, 5, 0.18);
    fx.burst(hitPos, new THREE.Color(0.5, 1.6, 0.3), 10, 4, 0.1, 6);
    sfx.impact('wood', true);
    enemy.knockback.addScaledVector(info.dir, info.knock * 0.06);
  } else {
    fx.sparks(hitPos, k === 'brood' ? VENOM[0] : new THREE.Color(5, 2.5, 0.8), 22, 10);
    fx.debris(hitPos, new THREE.Color(k === 'brood' ? 0x2a1a2e : 0x7c7770), 4, 5, 0.25);
    sfx.clang();
    enemy.knockback.addScaledVector(info.dir, info.knock * 0.08);
  }
  if (enemy.hp <= 0) {
    killEnemy(enemy, info);
    return;
  }
  if (enemy.state === 'stagger') return;
  if (rng() >= enemy.def.poise && enemy.state !== 'strike') {
    enemy.setState('hurt');
    enemy.hurtAmount = 1;
    enemy.currentAttack = null;
    enemy.humanoid?.flash(0, 0);
  } else if (enemy.state === 'idle' || enemy.state === 'return' || enemy.state === 'search') {
    enemy.setState('chase');
  }
  enemy.lastSeenPlayerAt.copy(game.player.position);
  enemy.timeUnseen = 0;
  if (enemy.isBoss && !enemy.isEnraged && enemy.hp < enemy.maxHp * 0.5) enrageBoss(enemy);
}

export function enrageBoss(enemy: Enemy) {
  enemy.isEnraged = true;
  damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.6, 0)), 'ENRAGED', 'crit');
  const c = enemy.bossPalette()[1];
  fx.burst(enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.6, 0)), c, 70, 9, 0.2);
  shockwave(enemy.position, 14, c.clone());
  flashLight(enemy.position.clone().setY(enemy.position.y + 3), c, 30, 0.8);
  feel.addShake(0.8);
  (sfx.roar(), rumble(0.6, 0.2, 600));
  if (enemy.humanoid) enemy.humanoid.setGlow(1.8);
  // roar before going all out
  enemy.currentAttack = {
    id: 'roar',
    isUnblockable: true,
    swing: 'roar',
    minRange: 0,
    maxRange: 99,
    weight: 0,
    cooldown: 0,
    windup: 0.3,
    strike: 0.9,
    recover: 0.4,
    swingPeak: 0.25,
    swingHitPoint: 0.4,
    onLand: (e) => areaHit(e.position, 4.5, 10, e),
  };
  enemy.setState('windup');
}

/** Kick the recoil spring; `dir` is the direction the blow travels. */
export function kickRecoil(enemy: Enemy, dir: THREE.Vector3, amount: number) {
  const sy = Math.sin(enemy.yaw),
    cy = Math.cos(enemy.yaw);
  // the blow's direction in the body's own frame (x right, z forward)
  enemy.recoilLeanX = dir.x * cy - dir.z * sy;
  enemy.recoilLeanZ = dir.x * sy + dir.z * cy;
  const heft = enemy.isBoss ? 0.25 : enemy.elite ? 0.7 : 1;
  enemy.recoilVelocity += 3.2 * amount * heft;
}
