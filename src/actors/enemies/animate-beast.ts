// Animating the non-humanoid enemies: four- and eight-legged beasts (wolves, spiders) and bouncing slimes.
import * as THREE from 'three';
import { damp } from '../../core/math';
import type { BeastMode, SpiderModel, WolfModel } from '../beasts';
import type { SlimeParts } from './body';
import type { Enemy } from './enemy';

/** Map the AI state onto the beast model's animation mode, then drive it. */
export function animateBeast(enemy: Enemy, beast: WolfModel | SpiderModel, dt: number) {
  const attack = enemy.currentAttack;
  let mode: BeastMode = 'idle';
  let progress = 0;
  if (enemy.state === 'windup' && attack) {
    mode =
      attack.id === 'web' || attack.id === 'webs' || attack.id === 'venom'
        ? 'spit'
        : attack.id === 'brood'
          ? 'rear'
          : 'windup';
    progress = Math.min(1, enemy.timeInState / attack.windup);
  } else if (enemy.state === 'strike' && attack) {
    mode = 'strike';
    progress = Math.min(1, enemy.timeInState / attack.strike);
  } else if (enemy.state === 'recover') {
    mode = 'recover';
    progress = 1;
  } else if (enemy.state === 'hurt' || enemy.state === 'stagger') {
    mode = 'hurt';
    progress = enemy.state === 'stagger' ? 1 : enemy.hurtAmount;
  } else if (enemy.state === 'dead') mode = 'dead';
  else if (enemy.state === 'alert' && enemy.kind === 'wolf') {
    mode = 'howl';
    progress = Math.sin(Math.min(1, enemy.timeInState / 0.45) * Math.PI);
  } else if (enemy.state === 'intro') {
    mode = 'rear';
    progress = Math.sin(Math.min(1, enemy.timeInState / 2.4) * Math.PI);
  }
  const flash =
    enemy.hitFlashTimer > 0
      ? 2
      : enemy.state === 'windup' && attack
        ? Math.min(1, enemy.timeInState / attack.windup) ** 2 * 0.8
        : 0;
  beast.update(dt, {
    speed: enemy.state === 'dead' ? 0 : enemy.currentSpeed,
    mode,
    progress,
    timeDead: enemy.timeDead,
    flash,
    flashColor: enemy.hitFlashTimer > 0 ? 0xffffff : 0xff2a10,
  });
}

/** Slimes squash and stretch: flat on the ground, tall in the air, quivering as they wind up. */
export function animateSlime(enemy: Enemy, slime: SlimeParts, dt: number) {
  const scale = slime.mesh.scale;
  scale.lerp(new THREE.Vector3(1, enemy.isGrounded ? 0.8 : 1.15, 1), damp(10, dt));
  if (enemy.state === 'windup') scale.set(1.25, 0.6 + Math.sin(enemy.timeInState * 40) * 0.04, 1.25);
  if (enemy.state === 'dead') scale.multiplyScalar(Math.max(0, 1 - dt * 6));
  slime.material.emissive.set(enemy.hitFlashTimer > 0 ? 0xffffff : slime.color);
  slime.core.rotation.y += dt * 2;
}
