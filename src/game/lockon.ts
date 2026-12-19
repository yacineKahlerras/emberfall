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
export const lock = { target: null as Enemy | null, flick: 0 };

const MAX_PICK = 24,
  MAX_KEEP = 32;
const reticle = document.getElementById('lock-reticle')!;
const v = new THREE.Vector3();
// screen position of the reticle: glides to a new target instead of teleporting
let sx = 0,
  sy = 0,
  shown: Enemy | null = null,
  glide = 0,
  lastT = performance.now();
/** Restart a one-shot CSS animation on the reticle. */
function play(cls: 'acquire' | 'switch') {
  reticle.classList.remove('acquire', 'switch');
  void reticle.offsetWidth;
  reticle.classList.add(cls);
}

function candidates() {
  const p = game.player.position;
  return game.enemies.filter((e) => e.alive && e.state !== 'dormant' && e.position.distanceTo(p) < MAX_PICK);
}

/** Score by how close to the screen center (and how near) an enemy is. */
function pick(exclude: Enemy | null = null, side = 0) {
  const p = game.player.position;
  let best: Enemy | null = null,
    bestS = Infinity;
  for (const e of candidates()) {
    if (e === exclude) continue;
    const bearing = Math.atan2(e.position.x - p.x, e.position.z - p.z);
    const d = angleDelta(game.camYaw, bearing);
    if (side !== 0) {
      // switching: only enemies on the flicked side of the current target
      const cur = exclude ? angleDelta(game.camYaw, Math.atan2(exclude.position.x - p.x, exclude.position.z - p.z)) : 0;
      if (Math.sign(-(d - cur)) !== side) continue;
      const s = Math.abs(d - cur) * 10 + e.position.distanceTo(p) * 0.1;
      if (s < bestS) {
        bestS = s;
        best = e;
      }
      continue;
    }
    if (Math.abs(d) > 1.2) continue;
    const s = Math.abs(d) * 14 + e.position.distanceTo(p);
    if (s < bestS) {
      bestS = s;
      best = e;
    }
  }
  return best;
}

export function updateLock(mouseDX: number) {
  const p = game.player;
  const t = lock.target;
  if (t && (!t.alive || t.position.distanceTo(p.position) > MAX_KEEP || !p.alive || game.mode === 'dead')) release();
  if (game.mode === 'play' && (input.pressed('Mouse1') || input.pressed('KeyT'))) {
    if (lock.target) release();
    else {
      lock.target = pick();
      if (lock.target) {
        sfx.pick();
        play('acquire');
      }
    }
  }
  // flick to switch
  if (lock.target && game.mode === 'play') {
    lock.flick = lock.flick * 0.8 + mouseDX;
    if (Math.abs(lock.flick) > 90) {
      const next = pick(lock.target, lock.flick > 0 ? -1 : 1);
      if (next) {
        lock.target = next;
        sfx.pick();
        play('switch');
      }
      lock.flick = 0;
    }
  }
  // reticle on the target's chest
  const e = lock.target;
  const now = performance.now();
  reticle.classList.toggle('hidden', !e);
  if (e) {
    v.copy(e.position)
      .setY(e.position.y + e.height * 0.62)
      .project(camera);
    const vis = v.z < 1;
    reticle.style.display = vis ? '' : 'none';
    const tx = (v.x * 0.5 + 0.5) * innerWidth,
      ty = (-v.y * 0.5 + 0.5) * innerHeight;
    if (shown !== e) {
      glide = shown ? 1 : 0;
      shown = e;
    }
    if (glide > 0) {
      // ease across to the new target over ~0.15 s
      glide = Math.max(0, glide - Math.min(0.05, (performance.now() - lastT) / 1000) * 7);
      const f = 1 - glide * glide;
      sx += (tx - sx) * f;
      sy += (ty - sy) * f;
    } else {
      sx = tx;
      sy = ty;
    }
    reticle.style.transform = `translate(-50%, -50%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    reticle.classList.toggle('boss', e.isBoss);
    // the target is winding up: the reticle tightens and burns red
    reticle.classList.toggle('danger', e.state === 'windup');
  } else shown = null;
  lastT = now;
}

function release() {
  lock.target = null;
  lock.flick = 0;
}
