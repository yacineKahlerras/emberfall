// How a projectile looks in flight: its orientation and spin, its trail, and the shiver of an arrow stuck in the ground.
import * as THREE from 'three';
import { rng } from '../../core/math';
import { fx, carryLight } from '../fx';
import { PROJECTILE_PALETTES } from './palettes';
import { removeProjectileAt } from './active';
import type { Projectile } from './types';

const ARROW_STREAK = new THREE.Color(1.1, 1.05, 0.95),
  DUST_STREAK = new THREE.Color(0.5, 0.45, 0.4);
const X_AXIS = new THREE.Vector3(1, 0, 0),
  shiverRotation = new THREE.Quaternion(),
  scratch = new THREE.Vector3();

/** An arrow stuck in the ground shivers, shrinks away at the end, and is removed. */
export function updateStuckProjectile(projectile: Projectile, i: number, dt: number) {
  projectile.stuckTimeLeft -= dt;
  if (projectile.restingRotation) {
    const age = (projectile.isDud ? 2.5 : 4) - projectile.stuckTimeLeft;
    const amplitude = age < 0.5 ? 0.12 * (1 - age / 0.5) : 0;
    projectile.model.quaternion
      .copy(projectile.restingRotation)
      .multiply(shiverRotation.setFromAxisAngle(X_AXIS, Math.sin(age * 55) * amplitude));
    if (projectile.stuckTimeLeft < 0.3)
      projectile.model.scale.setScalar(Math.max(0.01, projectile.stuckTimeLeft / 0.3));
  }
  if (projectile.stuckTimeLeft <= 0) removeProjectileAt(i);
}

export function orientAndTrail(projectile: Projectile, where: THREE.Vector3, dt: number) {
  const model = projectile.model;
  // orientation and trails
  if (projectile.kind === 'arrow' && projectile.isDud)
    model.rotation.set(model.rotation.x + 14 * dt, model.rotation.y + 3 * dt, model.rotation.z);
  else if (projectile.kind === 'arrow') {
    model.lookAt(scratch.copy(where).add(projectile.vel));
    // a thin pale streak behind the shaft so you can see it coming
    fx.streak(scratch.copy(where).addScaledVector(projectile.vel, -0.012), ARROW_STREAK, 0.022, 0.14);
  } else if (projectile.kind === 'rock' && rng() < 0.5) fx.streak(where, DUST_STREAK, 0.12 * model.scale.x, 0.3);
  else if (projectile.kind === 'bone' || projectile.kind === 'rock')
    model.rotation.set(
      model.rotation.x + projectile.spin.x * dt,
      model.rotation.y + projectile.spin.y * dt,
      model.rotation.z + projectile.spin.z * dt,
    );
  const palette = PROJECTILE_PALETTES[projectile.kind];
  if (palette) {
    fx.fire(where, projectile.kind === 'web' ? 1 : 2, 0.1, projectile.kind === 'web' ? 0.05 : 0.14, palette);
    if (projectile.kind !== 'web') carryLight(model, palette[1], 4);
  }
}
