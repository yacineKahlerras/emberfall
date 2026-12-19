// The campfire flaring while he rests: a glow, rising embers, and now and then a crackle and a puff of sparks.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { sfx3d } from '../../core/audio';
import { range, rng } from '../../core/math';
import { fx, glowSprite } from '../fx';
import { restState, type Fire } from './state';

let glow: THREE.Sprite | null = null;

// ---------------------------------------------------------------- the fire
export function updateFireEffects(fire: Fire, dt: number) {
  const boost = restState.fireBoost;
  if (boost < 0.01) return;
  if (!glow) {
    glow = glowSprite(new THREE.Color(1.0, 0.45, 0.12), 2.4);
    scene.add(glow);
  }
  glow.visible = true;
  glow.position.set(fire.pos.x, fire.pos.y + 0.25, fire.pos.z);
  const flicker = 0.85 + Math.sin(performance.now() * 0.013) * 0.08 + rng() * 0.07;
  glow.material.opacity = Math.min(0.6, boost * 0.2 * flicker);
  glow.scale.setScalar(2.2 + boost * 0.7 * flicker);
  // embers drifting up, more and higher as the fire flares
  restState.emberTimer -= dt;
  if (restState.emberTimer <= 0) {
    restState.emberTimer = 0.06 / boost;
    fx.ember(fire.pos);
    if (rng() < 0.5 * boost) fx.ember(fire.pos.clone().add(new THREE.Vector3(range(-0.3, 0.3), 0.2, range(-0.3, 0.3))));
    if (rng() < 0.35 * boost) fx.fire(fire.pos.clone().setY(fire.pos.y - 0.2), 1, 0.18, 0.14);
  }
  // now and then a log shifts: a crackle and a puff of sparks
  if (restState.phase !== 'off') {
    restState.crackleTimer -= dt;
    if (restState.crackleTimer <= 0) {
      restState.crackleTimer = range(1.6, 3.4) / Math.max(0.6, boost);
      fx.sparks(fire.pos.clone().setY(fire.pos.y - 0.1), new THREE.Color(5, 2.4, 0.7), 8, 2.5);
      if (rng() < 0.6) sfx3d('crackle', fire.pos, rng() < 0.25);
    }
  }
}

/** Hide the glow once the fire has settled after a rest. */
export function hideFireGlow() {
  if (glow) glow.visible = false;
}
