// Taking a hit: sneak attacks, shield blocks, ripostes, the damage itself, then dying or flinching.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { rng } from '../../core/math';
import { damageNumber, feel, flashLight, fx } from '../../game/fx';
import { game, type HitInfo } from '../../game/state';
import { killEnemy } from './death';
import type { Enemy } from './enemy';
import { enrageBoss } from './enrage';
import { playHitEffects } from './hit-effects';

export function takeHit(enemy: Enemy, info: HitInfo) {
  if (!enemy.canBeHit()) return;
  if (enemy.state === 'dormant') {
    enemy.awaken();
    return;
  }
  let damage = info.damage;
  // caught asleep: the first blow lands as a sneak attack
  const isSneakAttack = enemy.state === 'idle' && (enemy.campActivity === 'sleep' || enemy.campActivity === 'wake');
  if (isSneakAttack) {
    damage = Math.round(damage * 2.5);
    enemy.campActivity = null;
    feel.freeze(0.12);
    damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.9, 0)), 'SNEAK ATTACK', 'crit');
  }
  const hitPosition = enemy.position
    .clone()
    .add(new THREE.Vector3(0, enemy.height * 0.55, 0))
    .addScaledVector(info.dir, -enemy.radius * 0.8);
  if (tryShieldBlock(enemy, info, hitPosition, damage)) return;
  // the first blow after a parry is a riposte: a big, crunchy payoff for timing the shield
  const isRiposte = enemy.state === 'stagger' && enemy.isRiposteOpen;
  if (isRiposte) {
    enemy.isRiposteOpen = false;
    damage = Math.round(damage * 2.6);
    feel.freeze(0.2);
    feel.addShake(0.5);
    fx.sparks(hitPosition, new THREE.Color(6, 3.5, 1.2), 30, 11);
    flashLight(hitPosition, new THREE.Color(1, 0.7, 0.35), 10, 0.2);
    damageNumber(hitPosition.clone().add(new THREE.Vector3(0, 1.3, 0)), 'RIPOSTE', 'crit');
  } else if (enemy.state === 'stagger') damage = Math.round(damage * 1.5);
  const isBigHit = info.crit || isRiposte || isSneakAttack;
  enemy.hp -= damage;
  enemy.hitFlashTimer = isBigHit ? 0.16 : 0.1;
  kickRecoil(enemy, info.dir, (isBigHit ? 1.5 : 1) * (info.heavy ? 1.3 : 1));
  enemy.chipDrainDelay = 0.45;
  enemy.healthBarPop = 1;
  damageNumber(
    hitPosition.clone().add(new THREE.Vector3(0, 0.6, 0)),
    isBigHit ? `${damage}!` : `${damage}`,
    isBigHit ? 'crit' : 'hit',
    enemy,
  );
  playHitEffects(enemy, hitPosition, info);
  if (enemy.hp <= 0) {
    killEnemy(enemy, info);
    return;
  }
  reactToHit(enemy);
}

/**
 * Shield skeletons block frontal blows unless they are mid-swing or the hit is heavy.
 * Returns true when the blow was blocked (it then does only a sliver of damage).
 */
function tryShieldBlock(enemy: Enemy, info: HitInfo, hitPosition: THREE.Vector3, damage: number) {
  if (
    enemy.kind === 'shieldSkel' &&
    !info.heavy &&
    enemy.state !== 'windup' &&
    enemy.state !== 'strike' &&
    enemy.state !== 'stagger'
  ) {
    const forward = new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
    if (forward.dot(info.dir) < -0.35) {
      damage = Math.round(damage * 0.15);
      fx.sparks(hitPosition, undefined, 14, 6);
      sfx.block();
      damageNumber(hitPosition.clone().add(new THREE.Vector3(0, 0.6, 0)), 'Blocked', 'info');
      enemy.hp -= damage;
      enemy.humanoid && (enemy.hitFlashTimer = 0.05);
      kickRecoil(enemy, info.dir, 0.35);
      if (enemy.state === 'idle' || enemy.state === 'return') enemy.setState('chase');
      return true;
    }
  }
  return false;
}

/** Survived the hit: flinch (unless poised or mid-strike) or at least turn on the player; bosses may enrage. */
function reactToHit(enemy: Enemy) {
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

/** Kick the recoil spring; `direction` is the direction the blow travels. */
export function kickRecoil(enemy: Enemy, direction: THREE.Vector3, amount: number) {
  const sinYaw = Math.sin(enemy.yaw),
    cosYaw = Math.cos(enemy.yaw);
  // the blow's direction in the body's own frame (x right, z forward)
  enemy.recoilLeanX = direction.x * cosYaw - direction.z * sinYaw;
  enemy.recoilLeanZ = direction.x * sinYaw + direction.z * cosYaw;
  const heft = enemy.isBoss ? 0.25 : enemy.elite ? 0.7 : 1;
  enemy.recoilVelocity += 3.2 * amount * heft;
}
