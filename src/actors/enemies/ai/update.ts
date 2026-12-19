// RAW update (to split)
import { sfx } from '../../../core/audio';
import { scene } from '../../../core/engine';
import { rumble } from '../../../core/input';
import { angleDelta, damp, range, rng } from '../../../core/math';
import { damageNumber, feel, fx, shockwave } from '../../../game/fx';
import { tickLife } from '../../../game/schedule';
import { game } from '../../../game/state';
import { heightAt } from '../../../world/layout';
import { animateEnemy } from '../animate';
import { ATTACKS_BY_KIND } from '../attacks';
import { joinCamp } from '../camp/activities';
import { updateCampLife } from '../camp/life';
import { findCampFor } from '../camp/sites';
import { updateCorpse } from '../death';
import type { Enemy } from '../enemy';
import { onBossIntroHandler } from '../events';
import { blinkAway, moveBody } from '../movement';
import { isReadyToRespawn, removeFromWorld, respawn } from '../respawn';
import { lineOfSight } from '../sight';
import { raiseAlarm } from './alarm';
import { pickAttack, showGlintCue, startAttack } from './attack';
import * as THREE from 'three';

const CULL_DISTANCE = 85;

/** Attack tokens: only a couple of melee foes swing at once; the rest circle and wait their turn. */
const MAX_MELEE_ATTACKERS = 2;
function meleeAttackers(except: Enemy) {
  let n = 0;
  for (const e of game.enemies)
    if (
      e !== except &&
      e.alive &&
      !e.isBoss &&
      !e.def.preferredDistance &&
      (e.state === 'windup' || e.state === 'strike')
    )
      n++;
  return n;
}

export function updateEnemy(enemy: Enemy, dt: number) {
  // far from the player and not fighting: detach from the scene graph and sleep
  // (three.js walks every attached node each frame, visible or not)
  const pp = game.player.position;
  if (
    (Math.abs(enemy.position.x - pp.x) > CULL_DISTANCE || Math.abs(enemy.position.z - pp.z) > CULL_DISTANCE) &&
    !enemy.engaged
  ) {
    if (enemy.root.parent) enemy.root.removeFromParent();
    if (enemy.state === 'dead') {
      enemy.timeDead += dt;
      if (isReadyToRespawn(enemy)) respawn(enemy);
    }
    return;
  }
  if (!enemy.root.parent) scene.add(enemy.root);
  tickLife(dt);
  enemy.timeInState += dt;
  enemy.hitFlashTimer -= dt;
  enemy.hurtAmount = Math.max(0, enemy.hurtAmount - dt * 3);
  for (const [k, v] of enemy.attackCooldowns) enemy.attackCooldowns.set(k, v - dt);
  enemy.nextAttackDelay -= dt;
  const p = game.player;
  const toPlayer = p.position.clone().sub(enemy.position).setY(0);
  const dist = (enemy.distanceToPlayer = toPlayer.length());
  const playerOk = p.alive && game.mode !== 'dead';
  const speedMul = enemy.isEnraged ? 1.3 : 1;
  let move = new THREE.Vector3();
  let moveSpeed = 0;
  let campMoved = false;
  const faceToward = (dir: THREE.Vector3, rate: number) => {
    if (dir.lengthSq() > 1e-6) enemy.yaw += angleDelta(enemy.yaw, Math.atan2(dir.x, dir.z)) * damp(rate, dt);
  };

  // line of sight, refreshed a few times a second
  enemy.sightCheckTimer -= dt;
  if (enemy.sightCheckTimer <= 0 && enemy.state !== 'dead' && dist < Math.max(enemy.def.aggroRange, 30) + 5) {
    enemy.sightCheckTimer = range(0.2, 0.35);
    enemy.canSeePlayer = lineOfSight(enemy.eyePosition(), p.position.clone().add(new THREE.Vector3(0, 1.3, 0)));
  }
  if (enemy.canSeePlayer && playerOk) {
    enemy.lastSeenPlayerAt.copy(p.position);
    enemy.timeUnseen = 0;
  } else enemy.timeUnseen += dt;

  switch (enemy.state) {
    case 'dormant':
      if (enemy.isBuried) {
        enemy.root.visible = false;
        if (playerOk && dist < 9) enemy.rise();
        break;
      }
      if (playerOk && dist < 16 && enemy.canSeePlayer) enemy.awaken();
      break;
    case 'rise': {
      // clawing up out of the grave
      const k = Math.min(1, enemy.timeInState / 1.3);
      enemy.root.visible = true;
      if (rng() < 0.5) fx.dust(enemy.position, 2);
      if (enemy.timeInState > 0.1 && enemy.timeInState - dt <= 0.1) {
        fx.debris(enemy.position.clone().setY(enemy.position.y + 0.3), new THREE.Color(0x4a3a2a), 14, 5, 0.18);
        sfx.hiss();
      }
      faceToward(toPlayer, 4);
      enemy.riseProgress = k;
      if (k >= 1) {
        enemy.riseProgress = 1;
        enemy.setState('chase');
      }
      break;
    }
    case 'idle':
      if (enemy.isCampable && enemy.camp === undefined) {
        enemy.camp = findCampFor(enemy);
        if (enemy.camp) joinCamp(enemy);
      }
      if (enemy.camp) {
        campMoved = true;
        if (updateCampLife(enemy, dt, dist, playerOk)) break;
      } else if (enemy.patrolRoute) {
        // march the route; the current waypoint becomes "home" so a chase returns to the road
        const wp = enemy.patrolRoute[enemy.patrolIndex];
        const d = wp.clone().sub(enemy.position).setY(0);
        if (d.length() < 1.2) {
          enemy.home.copy(wp).setY(heightAt(wp.x, wp.z));
          enemy.patrolIndex = (enemy.patrolIndex + 1) % enemy.patrolRoute.length;
          enemy.wanderTimer = range(1.5, 3.5);
        } else if ((enemy.wanderTimer -= dt) <= 0) {
          move = d.normalize();
          moveSpeed = enemy.def.speed * 0.36;
        }
      } else {
        enemy.wanderTimer -= dt;
        if (enemy.wanderTimer <= 0) {
          enemy.wanderTimer = range(2, 5);
          enemy.wanderTarget =
            enemy.isBoss || enemy.isSentry
              ? null
              : enemy.home.clone().add(new THREE.Vector3(range(-7, 7), 0, range(-7, 7)));
        }
        if (enemy.wanderTarget) {
          const d = enemy.wanderTarget.clone().sub(enemy.position).setY(0);
          if (d.length() < 0.6) enemy.wanderTarget = null;
          else {
            move = d.normalize();
            moveSpeed = enemy.def.speed * 0.3;
          }
        }
      }
      // spots you only if it can actually see you (or you're right on top of it)
      if (playerOk && ((dist < enemy.def.aggroRange && enemy.canSeePlayer) || dist < 2.5)) raiseAlarm(enemy);
      break;
    case 'alert':
      faceToward(toPlayer, 8);
      if (enemy.timeInState > 0.45) enemy.setState('chase');
      break;
    case 'intro': {
      // boss entrance: rise, roar, shockwave
      faceToward(toPlayer, 3);
      if (!enemy.isIntroDone && enemy.timeInState > 0.5) {
        enemy.isIntroDone = true;
        const [name, sub] = enemy.def.boss!;
        damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.5, 0)), `${name}!`, 'crit');
        onBossIntroHandler?.(name, sub);
        shockwave(enemy.position, 12, new THREE.Color(4, 1.4, 0.4));
        fx.burst(
          enemy.position.clone().add(new THREE.Vector3(0, enemy.height * 0.5, 0)),
          enemy.bossPalette()[1],
          60,
          8,
          0.18,
        );
        feel.addShake(0.9);
        (sfx.roar(), rumble(0.6, 0.2, 600));
      }
      if (enemy.timeInState > 2.4) enemy.setState('chase');
      break;
    }
    case 'chase':
    case 'search': {
      if (!playerOk || enemy.position.distanceTo(enemy.home) > enemy.def.leashRange) {
        enemy.setState('return');
        break;
      }
      // lose interest if hidden for a while: walk to where you were last seen, then give up
      if (enemy.timeUnseen > 1.2 && !enemy.isBoss) {
        if (enemy.timeUnseen - dt <= 1.2)
          damageNumber(enemy.position.clone().add(new THREE.Vector3(0, enemy.height + 0.4, 0)), '?', 'alert');
        const d = enemy.lastSeenPlayerAt.clone().sub(enemy.position).setY(0);
        if (d.length() < 1.5 || enemy.timeUnseen > 7) {
          enemy.setState('return');
          break;
        }
        move = d.normalize();
        moveSpeed = enemy.def.speed * 0.7;
        break;
      }
      const keep = enemy.def.preferredDistance;
      if (enemy.isSentry) {
        faceToward(toPlayer, 6);
      } else if (keep) {
        // ranged: hold a comfortable distance and sidestep
        enemy.strafeTimer -= dt;
        if (enemy.strafeTimer <= 0) {
          enemy.strafeTimer = range(1.2, 2.5);
          enemy.strafeDirection *= -1;
        }
        const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(enemy.strafeDirection);
        if (dist < keep[0]) move = toPlayer.clone().normalize().negate().add(side.multiplyScalar(0.4)).normalize();
        else if (dist > keep[1]) move = toPlayer.clone().normalize();
        else move = side;
        moveSpeed = enemy.def.speed * (dist < keep[0] ? 1 : 0.55);
        faceToward(toPlayer, 6);
        // mages blink away when cornered
        if (enemy.kind === 'mage' && dist < 3 && (enemy.attackCooldowns.get('blink') ?? 0) <= 0) blinkAway(enemy);
      } else if ((enemy.kind === 'wolf' || enemy.kind === 'spider') && dist < 6.5 && enemy.nextAttackDelay > 0) {
        // pack hunters circle their prey between lunges
        const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(enemy.strafeDirection);
        move = side.addScaledVector(toPlayer.clone().normalize(), dist > 4.5 ? 0.6 : -0.3).normalize();
        moveSpeed = enemy.def.speed * 0.55;
      } else if (
        !enemy.isBoss &&
        !enemy.isSentry &&
        dist < enemy.def.attackRange + 2.5 &&
        meleeAttackers(enemy) >= MAX_MELEE_ATTACKERS
      ) {
        // others are already swinging: circle just out of reach, feinting in and out
        enemy.strafeTimer -= dt;
        if (enemy.strafeTimer <= 0) {
          enemy.strafeTimer = range(1.0, 2.2);
          enemy.strafeDirection *= -1;
        }
        const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(enemy.strafeDirection);
        const want = enemy.def.attackRange + 1.2;
        move = side.addScaledVector(toPlayer.clone().normalize(), dist > want ? 0.7 : -0.6).normalize();
        moveSpeed = enemy.def.speed * 0.45;
        faceToward(toPlayer, 6);
        break;
      } else {
        move = toPlayer.clone().normalize();
        moveSpeed = enemy.def.speed * speedMul * (dist < enemy.def.attackRange ? 0 : 1);
      }
      if (
        enemy.nextAttackDelay <= 0 &&
        enemy.timeInState > 0.25 &&
        enemy.canSeePlayer &&
        (enemy.isBoss || enemy.isSentry || !!enemy.def.preferredDistance || meleeAttackers(enemy) < MAX_MELEE_ATTACKERS)
      ) {
        const a = pickAttack(enemy, dist);
        if (a) startAttack(enemy, a);
      }
      break;
    }
    case 'windup': {
      const a = enemy.currentAttack!;
      const k = Math.min(1, enemy.timeInState / a.windup);
      faceToward(toPlayer, a.turnRate ?? (enemy.isBoss ? 3 : 6));
      // telegraph: glow red as the attack charges
      if (enemy.humanoid) enemy.humanoid.flash(0xff2a10, k * k * (enemy.isBoss ? 0.8 : 1.6));
      if (enemy.slimeParts) enemy.slimeParts.mat.emissiveIntensity = 0.25 + k * 1.5;
      a.onEachFrame?.(enemy, dt);
      // a beat before the blow: a star flares on the weapon (gold = parry it, red = get out)
      if (!enemy.hasGlinted && enemy.timeInState >= a.windup / speedMul - Math.min(0.3, a.windup * 0.45)) {
        enemy.hasGlinted = true;
        showGlintCue(enemy, a);
      }
      if (enemy.timeInState >= a.windup / speedMul) {
        enemy.setState('strike');
        enemy.hasHitLanded = false;
        if (enemy.kind === 'slime') {
          enemy.verticalSpeed = 6;
          enemy.knockback.copy(toPlayer.clone().normalize().multiplyScalar(9));
          sfx.squish();
        } else if (a.swing || enemy.beast) sfx.swoosh(enemy.isBoss ? 0.5 : 0.85);
        if (a.hopSpeed) {
          enemy.verticalSpeed = a.hopSpeed;
          enemy.isGrounded = false;
        }
        enemy.humanoid?.flash(0, 0);
        if (enemy.slimeParts) enemy.slimeParts.mat.emissiveIntensity = 0.25;
      }
      break;
    }
    case 'strike': {
      const a = enemy.currentAttack!;
      if (a.lungeSpeed) {
        move = new THREE.Vector3(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
        moveSpeed = a.lungeSpeed * (1 - (enemy.timeInState / a.strike) * 0.5);
      }
      a.onEachFrame?.(enemy, dt);
      if (enemy.kind === 'slime') {
        if (!enemy.hasHitLanded && dist < 1.4) {
          enemy.hasHitLanded = true;
          if (p.takeDamage(8, enemy.position, { attacker: enemy }) === 'hit') sfx.hit();
        }
        if (enemy.timeInState > 0.45) enemy.setState('recover');
      } else {
        const u = enemy.timeInState / a.strike;
        const peak = a.swingPeak ?? 0.4,
          hitU = a.swingHitPoint ?? 0.6;
        const hitAt = a.swing ? (hitU - peak) / (1 - peak) : 0.3;
        if (!enemy.hasHitLanded && u >= hitAt && a.onLand) {
          enemy.hasHitLanded = true;
          a.onLand(enemy);
        }
        if (u >= 1) enemy.setState('recover');
      }
      break;
    }
    case 'recover': {
      const a = enemy.currentAttack;
      if (enemy.timeInState > (a?.recover ?? 0.7) / speedMul) {
        const next = a?.chainsInto ? ATTACKS_BY_KIND[enemy.kind].find((x) => x.id === a.chainsInto) : null;
        if (next && playerOk && dist < 4) {
          startAttack(enemy, next);
          break;
        }
        enemy.nextAttackDelay = enemy.isBoss ? range(0.2, 0.8) : range(0.4, 1.4);
        enemy.strafeDirection = rng() < 0.5 ? 1 : -1;
        enemy.setState(playerOk ? 'chase' : 'return');
      }
      break;
    }
    case 'hurt':
      if (enemy.timeInState > 0.35) enemy.setState('chase');
      break;
    case 'stagger':
      if (enemy.timeInState > enemy.staggerDuration) enemy.setState('chase');
      break;
    case 'return': {
      const d = enemy.home.clone().sub(enemy.position).setY(0);
      if (d.length() < 1.5) {
        enemy.setState('idle');
        enemy.hp = enemy.maxHp;
        break;
      }
      move = d.normalize();
      moveSpeed = enemy.def.speed * 0.8;
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.maxHp * 0.2 * dt);
      if (playerOk && dist < enemy.def.aggroRange * 0.6 && enemy.canSeePlayer) enemy.setState('chase');
      break;
    }
    case 'dead':
      enemy.timeDead += dt;
      updateCorpse(enemy, dt);
      if (isReadyToRespawn(enemy)) respawn(enemy);
      if ((enemy.summoned || (!enemy.def.respawn && enemy.kind === 'spiderling')) && enemy.timeDead > 4)
        removeFromWorld(enemy);
      break;
  }

  // Slimes move in hops
  if (
    enemy.kind === 'slime' &&
    (enemy.state === 'chase' || enemy.state === 'idle' || enemy.state === 'return' || enemy.state === 'search') &&
    moveSpeed > 0
  ) {
    enemy.hopTimer -= dt;
    if (enemy.isGrounded && enemy.hopTimer <= 0) {
      enemy.verticalSpeed = 5.5;
      enemy.hopTimer = range(0.5, 0.8);
    }
    if (enemy.isGrounded) moveSpeed *= 0.15;
  }
  if (enemy.isSentry) moveSpeed = 0;

  if (enemy.state !== 'dead' && !campMoved) moveBody(enemy, dt, move.multiplyScalar(moveSpeed));
  if (
    moveSpeed > 0 &&
    enemy.state !== 'windup' &&
    enemy.state !== 'strike' &&
    !enemy.def.preferredDistance &&
    !(enemy.kind === 'wolf' && enemy.state === 'chase' && dist < 6.5)
  )
    faceToward(move, 8);
  else if (moveSpeed > 0 && enemy.state === 'strike' && enemy.currentAttack?.lungeSpeed) {
    /* keep heading */
  } else if ((enemy.kind === 'wolf' || enemy.kind === 'spider') && enemy.state === 'chase') faceToward(toPlayer, 6);
  animateEnemy(enemy, dt);
}
