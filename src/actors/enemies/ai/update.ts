// One frame of an enemy's life: sleep when far away, tick timers, look for the player, run the current
// AI state, then move, turn and animate. The states themselves live in the other ai/ files.
import * as THREE from 'three';
import { scene } from '../../../core/engine';
import { range } from '../../../core/math';
import { tickLife } from '../../../game/schedule';
import { game } from '../../../game/state';
import { animateEnemy } from '../animate';
import type { Enemy } from '../enemy';
import { moveBody } from '../movement';
import { isReadyToRespawn, respawn } from '../respawn';
import { lineOfSight } from '../sight';
import { updateRecover, updateStrike, updateWindup } from './attack';
import { updateChase } from './chase';
import { faceToward, type AiFrame } from './frame';
import { updateIdle, updateReturn } from './idle';
import { updateDead, updateHurt, updateStagger } from './reactions';
import { updateAlert, updateBossIntro, updateDormant, updateRise } from './wake';

/** Beyond this distance (on either axis) an enemy that isn't fighting is taken out of the scene and sleeps. */
const CULL_DISTANCE = 85;

export function updateEnemy(enemy: Enemy, dt: number) {
  if (sleepWhileFarAway(enemy, dt)) return;
  if (!enemy.root.parent) scene.add(enemy.root);
  tickLife(dt);
  tickTimers(enemy, dt);
  const frame = startFrame(enemy, dt);
  refreshSight(enemy, frame);
  runCurrentState(enemy, frame);
  moveAndTurn(enemy, frame);
  animateEnemy(enemy, dt);
}

/** Far from the player and not fighting: detach from the scene graph and sleep. Returns true when asleep. */
function sleepWhileFarAway(enemy: Enemy, dt: number) {
  // (three.js walks every attached node each frame, visible or not)
  const playerPosition = game.player.position;
  if (
    (Math.abs(enemy.position.x - playerPosition.x) > CULL_DISTANCE ||
      Math.abs(enemy.position.z - playerPosition.z) > CULL_DISTANCE) &&
    !enemy.engaged
  ) {
    if (enemy.root.parent) enemy.root.removeFromParent();
    if (enemy.state === 'dead') {
      enemy.timeDead += dt;
      if (isReadyToRespawn(enemy)) respawn(enemy);
    }
    return true;
  }
  return false;
}

function tickTimers(enemy: Enemy, dt: number) {
  enemy.timeInState += dt;
  enemy.hitFlashTimer -= dt;
  enemy.hurtAmount = Math.max(0, enemy.hurtAmount - dt * 3);
  for (const [attackId, cooldown] of enemy.attackCooldowns) enemy.attackCooldowns.set(attackId, cooldown - dt);
  enemy.nextAttackDelay -= dt;
}

function startFrame(enemy: Enemy, dt: number): AiFrame {
  const player = game.player;
  const toPlayer = player.position.clone().sub(enemy.position).setY(0);
  const distanceToPlayer = (enemy.distanceToPlayer = toPlayer.length());
  return {
    dt,
    toPlayer,
    distanceToPlayer,
    isPlayerTargetable: player.alive && game.mode !== 'dead',
    speedFactor: enemy.isEnraged ? 1.3 : 1,
    moveDirection: new THREE.Vector3(),
    moveSpeed: 0,
    isMovedByCamp: false,
  };
}

/** Line of sight to the player, refreshed a few times a second; remembers where the player was last seen. */
function refreshSight(enemy: Enemy, frame: AiFrame) {
  const player = game.player;
  enemy.sightCheckTimer -= frame.dt;
  if (
    enemy.sightCheckTimer <= 0 &&
    enemy.state !== 'dead' &&
    frame.distanceToPlayer < Math.max(enemy.def.aggroRange, 30) + 5
  ) {
    enemy.sightCheckTimer = range(0.2, 0.35);
    enemy.canSeePlayer = lineOfSight(enemy.eyePosition(), player.position.clone().add(new THREE.Vector3(0, 1.3, 0)));
  }
  if (enemy.canSeePlayer && frame.isPlayerTargetable) {
    enemy.lastSeenPlayerAt.copy(player.position);
    enemy.timeUnseen = 0;
  } else enemy.timeUnseen += frame.dt;
}

/** The state machine: each state's update decides what to do and may switch to another state. */
function runCurrentState(enemy: Enemy, frame: AiFrame) {
  switch (enemy.state) {
    case 'dormant':
      updateDormant(enemy, frame);
      break;
    case 'rise':
      updateRise(enemy, frame);
      break;
    case 'idle':
      updateIdle(enemy, frame);
      break;
    case 'alert':
      updateAlert(enemy, frame);
      break;
    case 'intro':
      updateBossIntro(enemy, frame);
      break;
    case 'chase':
    case 'search':
      updateChase(enemy, frame);
      break;
    case 'windup':
      updateWindup(enemy, frame);
      break;
    case 'strike':
      updateStrike(enemy, frame);
      break;
    case 'recover':
      updateRecover(enemy, frame);
      break;
    case 'hurt':
      updateHurt(enemy);
      break;
    case 'stagger':
      updateStagger(enemy);
      break;
    case 'return':
      updateReturn(enemy, frame);
      break;
    case 'dead':
      updateDead(enemy, frame);
      break;
  }
}

/** Apply the movement the state asked for (slimes hop, sentries stay put), then turn the body. */
function moveAndTurn(enemy: Enemy, frame: AiFrame) {
  const dt = frame.dt;
  // Slimes move in hops
  if (
    enemy.kind === 'slime' &&
    (enemy.state === 'chase' || enemy.state === 'idle' || enemy.state === 'return' || enemy.state === 'search') &&
    frame.moveSpeed > 0
  ) {
    enemy.hopTimer -= dt;
    if (enemy.isGrounded && enemy.hopTimer <= 0) {
      enemy.verticalSpeed = 5.5;
      enemy.hopTimer = range(0.5, 0.8);
    }
    if (enemy.isGrounded) frame.moveSpeed *= 0.15;
  }
  if (enemy.isSentry) frame.moveSpeed = 0;

  if (enemy.state !== 'dead' && !frame.isMovedByCamp)
    moveBody(enemy, dt, frame.moveDirection.multiplyScalar(frame.moveSpeed));
  if (
    frame.moveSpeed > 0 &&
    enemy.state !== 'windup' &&
    enemy.state !== 'strike' &&
    !enemy.def.preferredDistance &&
    !(enemy.kind === 'wolf' && enemy.state === 'chase' && frame.distanceToPlayer < 6.5)
  )
    faceToward(enemy, frame.moveDirection, 8, dt);
  else if (frame.moveSpeed > 0 && enemy.state === 'strike' && enemy.currentAttack?.lungeSpeed) {
    /* keep heading */
  } else if ((enemy.kind === 'wolf' || enemy.kind === 'spider') && enemy.state === 'chase')
    faceToward(enemy, frame.toPlayer, 6, dt);
}
