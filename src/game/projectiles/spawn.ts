// Launching a projectile: builds its model, adds it to the world, and plays the launch sound.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { sfx } from '../../core/audio';
import { range } from '../../core/math';
import { createProjectileModel } from './models';
import { activeProjectiles } from './active';
import type { ProjectileOptions } from './types';

export function spawnProjectile(options: ProjectileOptions) {
  const size = options.size ?? 0.35;
  const model = createProjectileModel(options.kind, size);
  model.position.copy(options.from);
  scene.add(model);
  activeProjectiles.push({
    kind: options.kind,
    owner: options.owner,
    pos: options.from.clone(),
    vel: options.vel.clone(),
    damage: options.damage,
    radius: options.radius ?? size * 0.6,
    splash: options.splash ?? 0,
    gravity: options.gravity ?? 0,
    life: options.life ?? 4,
    model,
    spin: new THREE.Vector3(range(-12, 12), range(-12, 12), range(-12, 12)),
    homing: options.homing ?? null,
    source: options.source,
    stuckTimeLeft: 0,
    isDud: false,
    restingRotation: null,
  });
  if (options.kind === 'fire' || options.kind === 'bolt' || options.kind === 'arcane') sfx.fire();
  if (options.kind === 'arrow') sfx.arrow();
}
