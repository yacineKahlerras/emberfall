// Attacking: choosing an attack, then its three states (windup, strike, recover) and chaining into the next.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { range, rng } from '../../../core/math';
import { game } from '../../../game/state';
import { ATTACKS_BY_KIND } from '../attacks';
import type { Enemy } from '../enemy';
import type { EnemyAttack } from '../types';
import { faceToward, type AiFrame } from './frame';
import { showGlintCue } from './glint';

/** A random attack that fits the distance and is off cooldown, weighted by each attack's `weight`. */
export function pickAttack(enemy: Enemy, distance: number): EnemyAttack | null {
  const candidates = ATTACKS_BY_KIND[enemy.kind].filter(
    (attack) =>
      attack.weight > 0 &&
      distance >= attack.minRange &&
      distance <= attack.maxRange &&
      (enemy.attackCooldowns.get(attack.id) ?? 0) <= 0 &&
      (!attack.isPhase2Only || enemy.isEnraged),
  );
  if (!candidates.length) return null;
  let roll = rng() * candidates.reduce((sum, attack) => sum + attack.weight, 0);
  for (const attack of candidates) if ((roll -= attack.weight) <= 0) return attack;
  return candidates[0];
}

export function startAttack(enemy: Enemy, attack: EnemyAttack) {
  enemy.currentAttack = attack;
  enemy.attackCooldowns.set(attack.id, attack.cooldown * (enemy.isEnraged ? 0.7 : 1));
  enemy.hasHitLanded = false;
  enemy.hasGlinted = false;
  enemy.setState('windup');
  attack.onStart?.(enemy);
  if (enemy.kind === 'slime') enemy.currentAttack = { ...attack };
}

/** Charging the blow: track the player, glow red, flash the glint, then strike. */
export function updateWindup(enemy: Enemy, frame: AiFrame) {
  const dt = frame.dt;
  const attack = enemy.currentAttack!;
  const chargeProgress = Math.min(1, enemy.timeInState / attack.windup);
  faceToward(enemy, frame.toPlayer, attack.turnRate ?? (enemy.isBoss ? 3 : 6), dt);
  // telegraph: glow red as the attack charges
  if (enemy.humanoid) enemy.humanoid.flash(0xff2a10, chargeProgress * chargeProgress * (enemy.isBoss ? 0.8 : 1.6));
  if (enemy.slimeParts) enemy.slimeParts.material.emissiveIntensity = 0.25 + chargeProgress * 1.5;
  attack.onEachFrame?.(enemy, dt);
  // a beat before the blow: a star flares on the weapon (gold = parry it, red = get out)
  const windupTime = attack.windup / frame.speedFactor;
  if (!enemy.hasGlinted && enemy.timeInState >= windupTime - Math.min(0.3, attack.windup * 0.45)) {
    enemy.hasGlinted = true;
    showGlintCue(enemy, attack);
  }
  if (enemy.timeInState >= windupTime) {
    enemy.setState('strike');
    enemy.hasHitLanded = false;
    if (enemy.kind === 'slime') {
      enemy.verticalSpeed = 6;
      enemy.knockback.copy(frame.toPlayer.clone().normalize().multiplyScalar(9));
      sfx.squish();
    } else if (attack.swing || enemy.beast) sfx.swoosh(enemy.isBoss ? 0.5 : 0.85);
    if (attack.hopSpeed) {
      enemy.verticalSpeed = attack.hopSpeed;
      enemy.isGrounded = false;
    }
    enemy.humanoid?.flash(0, 0);
    if (enemy.slimeParts) enemy.slimeParts.material.emissiveIntensity = 0.25;
  }
}

/** The blow itself: lunge if the attack lunges, and land the hit at the right moment of the swing. */
export function updateStrike(enemy: Enemy, frame: AiFrame) {
  const attack = enemy.currentAttack!;
  if (attack.lungeSpeed) {
    frame.moveDirection = new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
    frame.moveSpeed = attack.lungeSpeed * (1 - (enemy.timeInState / attack.strike) * 0.5);
  }
  attack.onEachFrame?.(enemy, frame.dt);
  if (enemy.kind === 'slime') {
    // slimes hurt by body-slamming into you
    if (!enemy.hasHitLanded && frame.distanceToPlayer < 1.4) {
      enemy.hasHitLanded = true;
      if (game.player.takeDamage(8, enemy.position, { attacker: enemy }) === 'hit') sfx.hit();
    }
    if (enemy.timeInState > 0.45) enemy.setState('recover');
  } else {
    const strikeProgress = enemy.timeInState / attack.strike;
    const swingPeak = attack.swingPeak ?? 0.4,
      swingHitPoint = attack.swingHitPoint ?? 0.6;
    const landsAt = attack.swing ? (swingHitPoint - swingPeak) / (1 - swingPeak) : 0.3;
    if (!enemy.hasHitLanded && strikeProgress >= landsAt && attack.onLand) {
      enemy.hasHitLanded = true;
      attack.onLand(enemy);
    }
    if (strikeProgress >= 1) enemy.setState('recover');
  }
}

/** After the blow: wait out the recovery, then chain into a follow-up or go back to chasing. */
export function updateRecover(enemy: Enemy, frame: AiFrame) {
  const attack = enemy.currentAttack;
  if (enemy.timeInState > (attack?.recover ?? 0.7) / frame.speedFactor) {
    const followUp = attack?.chainsInto
      ? ATTACKS_BY_KIND[enemy.kind].find((candidate) => candidate.id === attack.chainsInto)
      : null;
    if (followUp && frame.isPlayerTargetable && frame.distanceToPlayer < 4) {
      startAttack(enemy, followUp);
      return;
    }
    enemy.nextAttackDelay = enemy.isBoss ? range(0.2, 0.8) : range(0.4, 1.4);
    enemy.strafeDirection = rng() < 0.5 ? 1 : -1;
    enemy.setState(frame.isPlayerTargetable ? 'chase' : 'return');
  }
}
