// The knight taking a blow: a perfect parry, a block, or a hit (flinch, knockback, spilled flask), and dying.
import * as THREE from 'three';
import { grade } from '../../core/engine';
import { rumble } from '../../core/input';
import { sfx, music } from '../../core/audio';
import { angleDelta } from '../../core/math';
import { fx, damageNumber, feel, flashLight } from '../../game/fx';
import { game } from '../../game/state';
import { damageTakenMultiplier } from '../../game/gearState';
import { ride, knockOff } from '../horse';
import { MOVES } from './moves';
import type { DamageOpts, DamageResult } from './types';
import type { Player } from './player';

export function takeDamage(player: Player, amount: number, from: THREE.Vector3, opts: DamageOpts = {}): DamageResult {
  if (!player.alive || player.invulnerableTime > 0 || game.mode !== 'play') return null;
  amount = Math.max(1, Math.round(amount * damageTakenMultiplier())); // Ember-forged Pauldrons
  const toAttacker = from.clone().sub(player.position).setY(0).normalize();
  const facing = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const isInFront = facing.dot(toAttacker) > 0.25;
  const chest = player.position
    .clone()
    .add(new THREE.Vector3(0, 1.2, 0))
    .addScaledVector(toAttacker, 0.5);
  if (player.blockAmount > 0.5 && isInFront && !opts.unblockable) {
    if (player.timeSinceBlockRaised < 0.25) {
      // perfect parry: no damage, attacker reels, time stutters
      sfx.parry();
      rumble(0.15, 0.9, 90);
      fx.sparks(chest, new THREE.Color(6, 4.5, 1.5), 36, 12);
      flashLight(chest, new THREE.Color(1, 0.8, 0.4), 14, 0.25);
      damageNumber(chest.clone().add(new THREE.Vector3(0, 0.9, 0)), 'PARRY!', 'crit');
      feel.freeze(0.16);
      feel.addShake(0.25);
      opts.attacker?.stagger(1.8, true);
      player.invulnerableTime = 0.25;
      return 'parried';
    }
    const blockedDamage = Math.max(1, Math.round(amount * 0.12));
    player.hp -= blockedDamage;
    player.velocity.addScaledVector(toAttacker, -3.5);
    sfx.block();
    fx.sparks(chest, undefined, 16, 7);
    feel.addShake(0.15);
    damageNumber(chest.clone().add(new THREE.Vector3(0, 0.8, 0)), 'Blocked', 'info');
    if (player.hp <= 0) killPlayer(player);
    return 'blocked';
  }
  player.hp -= amount;
  player.timeSinceDamage = 0;
  player.hurtAmount = 1;
  player.hurtDirection = angleDelta(player.yaw, Math.atan2(toAttacker.x, toAttacker.z)); // flinch away from the blow
  player.timeSinceCombat = 0;
  player.invulnerableTime = 0.45;
  player.velocity.addScaledVector(toAttacker, -7);
  // getting hit interrupts light attacks, not heavy ones
  if (player.attackState && !MOVES[player.attackState.move].heavy && player.attackState.move !== 'whirl')
    player.attackState = null;
  if (player.drinkState) {
    player.drinkState = null;
    damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'Spilled!', 'info');
  }
  player.charge = 0;
  player.attackHeldTime = -1;
  damageNumber(player.position.clone().add(new THREE.Vector3(0, 2, 0)), `-${amount}`, 'hurt');
  fx.sparks(player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), new THREE.Color(4, 0.6, 0.4), 10, 5);
  feel.addShake(0.4);
  feel.freeze(0.05);
  sfx.hurt();
  if (amount >= 20) rumble(0.9, 0.6, 280);
  else rumble(0.45, 0.35, 140);
  grade.uniforms.uHurt.value = 1;
  // a heavy blow throws a rider from the saddle
  if (ride.isRiding && amount >= 20 && player.hp > 0) {
    knockOff(toAttacker.clone().negate());
    player.rollState = { progress: 0.2, direction: toAttacker.clone().negate() };
  }
  if (player.hp <= 0) killPlayer(player);
  return 'hit';
}

function killPlayer(player: Player) {
  player.hp = 0;
  player.timeDead = 0;
  player.attackState = player.rollState = player.leapState = player.drinkState = player.mantleState = null;
  game.mode = 'dead'; // first: a failing sound must never leave the knight dead without a respawn
  try {
    sfx.death();
    music.stinger('death');
  } catch (err) {
    console.error(err);
  }
}
