import * as THREE from 'three';
import { camera } from '../core/engine';
import { input } from '../core/input';
import { sfx } from '../core/audio';
import { angleDelta } from '../core/math';
import { game } from './state';
import type { Enemy } from '../actors/enemies';

/**
 * Lock-on: middle mouse (or T) pins the camera to the enemy nearest the
 * middle of the screen. Flick the mouse sideways to switch targets.
 */
export const lockOn = { target: null as Enemy | null, flickAccumulator: 0 };

const PICK_RANGE = 24,
  KEEP_RANGE = 32;
const reticle = document.getElementById('lock-reticle')!;
const _screenPos = new THREE.Vector3();
// screen position of the reticle: glides to a new target instead of teleporting
let reticleX = 0,
  reticleY = 0,
  shownTarget: Enemy | null = null,
  glideAmount = 0,
  lastFrameTime = performance.now();
/** Restart a one-shot CSS animation on the reticle. */
function playReticleAnimation(animation: 'acquire' | 'switch') {
  reticle.classList.remove('acquire', 'switch');
  void reticle.offsetWidth;
  reticle.classList.add(animation);
}

function lockCandidates() {
  const playerPos = game.player.position;
  return game.enemies.filter((e) => e.alive && e.state !== 'dormant' && e.position.distanceTo(playerPos) < PICK_RANGE);
}

/** Score by how close to the screen center (and how near) an enemy is. */
function pickTarget(exclude: Enemy | null = null, side = 0) {
  const playerPos = game.player.position;
  let best: Enemy | null = null,
    bestScore = Infinity;
  for (const enemy of lockCandidates()) {
    if (enemy === exclude) continue;
    const bearing = Math.atan2(enemy.position.x - playerPos.x, enemy.position.z - playerPos.z);
    const bearingOffset = angleDelta(game.cameraYaw, bearing);
    if (side !== 0) {
      // switching: only enemies on the flicked side of the current target
      const currentOffset = exclude
        ? angleDelta(game.cameraYaw, Math.atan2(exclude.position.x - playerPos.x, exclude.position.z - playerPos.z))
        : 0;
      if (Math.sign(-(bearingOffset - currentOffset)) !== side) continue;
      const score = Math.abs(bearingOffset - currentOffset) * 10 + enemy.position.distanceTo(playerPos) * 0.1;
      if (score < bestScore) {
        bestScore = score;
        best = enemy;
      }
      continue;
    }
    if (Math.abs(bearingOffset) > 1.2) continue;
    const score = Math.abs(bearingOffset) * 14 + enemy.position.distanceTo(playerPos);
    if (score < bestScore) {
      bestScore = score;
      best = enemy;
    }
  }
  return best;
}

export function updateLock(mouseDX: number) {
  const player = game.player;
  const current = lockOn.target;
  if (
    current &&
    (!current.alive ||
      current.position.distanceTo(player.position) > KEEP_RANGE ||
      !player.alive ||
      game.mode === 'dead')
  )
    releaseLock();
  if (game.mode === 'play' && (input.pressed('Mouse1') || input.pressed('KeyT'))) {
    if (lockOn.target) releaseLock();
    else {
      lockOn.target = pickTarget();
      if (lockOn.target) {
        sfx.pick();
        playReticleAnimation('acquire');
      }
    }
  }
  // flick to switch
  if (lockOn.target && game.mode === 'play') {
    lockOn.flickAccumulator = lockOn.flickAccumulator * 0.8 + mouseDX;
    if (Math.abs(lockOn.flickAccumulator) > 90) {
      const next = pickTarget(lockOn.target, lockOn.flickAccumulator > 0 ? -1 : 1);
      if (next) {
        lockOn.target = next;
        sfx.pick();
        playReticleAnimation('switch');
      }
      lockOn.flickAccumulator = 0;
    }
  }
  // reticle on the target's chest
  const target = lockOn.target;
  const now = performance.now();
  reticle.classList.toggle('hidden', !target);
  if (target) {
    _screenPos
      .copy(target.position)
      .setY(target.position.y + target.height * 0.62)
      .project(camera);
    const isVisible = _screenPos.z < 1;
    reticle.style.display = isVisible ? '' : 'none';
    const targetX = (_screenPos.x * 0.5 + 0.5) * innerWidth,
      targetY = (-_screenPos.y * 0.5 + 0.5) * innerHeight;
    if (shownTarget !== target) {
      glideAmount = shownTarget ? 1 : 0;
      shownTarget = target;
    }
    if (glideAmount > 0) {
      // ease across to the new target over ~0.15 s
      glideAmount = Math.max(0, glideAmount - Math.min(0.05, (performance.now() - lastFrameTime) / 1000) * 7);
      const blend = 1 - glideAmount * glideAmount;
      reticleX += (targetX - reticleX) * blend;
      reticleY += (targetY - reticleY) * blend;
    } else {
      reticleX = targetX;
      reticleY = targetY;
    }
    reticle.style.transform = `translate(-50%, -50%) translate(${reticleX.toFixed(1)}px, ${reticleY.toFixed(1)}px)`;
    reticle.classList.toggle('boss', target.isBoss);
    // the target is winding up: the reticle tightens and burns red
    reticle.classList.toggle('danger', target.state === 'windup');
  } else shownTarget = null;
  lastFrameTime = now;
}

function releaseLock() {
  lockOn.target = null;
  lockOn.flickAccumulator = 0;
}
