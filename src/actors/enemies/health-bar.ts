// The floating health bar over a wounded enemy, with a white "chip" that drains down after each hit.
import * as THREE from 'three';
import { camera, scene } from '../../core/engine';
import type { Enemy } from './enemy';

const _barOffset = new THREE.Vector3();

export function buildHealthBar(enemy: Enemy) {
  // floating health bar
  enemy.healthBar = new THREE.Group();
  const background = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.13),
    new THREE.MeshBasicMaterial({ color: 0x110808, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  enemy.healthBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.09),
    new THREE.MeshBasicMaterial({
      color: enemy.elite ? new THREE.Color(2.6, 1.6, 0.3) : new THREE.Color(2.2, 0.35, 0.25),
      toneMapped: false,
      depthWrite: false,
    }),
  );
  // white "chip" bar: shows the damage just taken, then drains down to the real value
  enemy.healthBarChip = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.09).translate(0.53, 0, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2, 1.8), toneMapped: false, depthWrite: false }),
  );
  enemy.healthBarChip.position.set(-0.53, 0, 0.0005);
  enemy.healthBarFill.position.z = 0.001;
  enemy.healthBarFill.geometry.translate(0.53, 0, 0);
  enemy.healthBarFill.position.x = -0.53;
  if (enemy.elite) {
    // elites: gilded frame
    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(1.16, 0.19),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.6, 1.1, 0.35),
        toneMapped: false,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    frame.position.z = -0.001;
    enemy.healthBar.add(frame);
  }
  enemy.healthBar.add(background, enemy.healthBarChip, enemy.healthBarFill);
  enemy.healthBar.renderOrder = 10;
  enemy.healthBar.visible = false;
  if (!enemy.def.boss) scene.add(enemy.healthBar);
}

/** Shown over wounded, living, non-boss enemies near the camera; faces the camera and pops on each hit. */
export function updateHealthBar(enemy: Enemy, dt: number) {
  const isShown =
    !enemy.isBoss && enemy.alive && enemy.hp < enemy.maxHp && camera.position.distanceTo(enemy.position) < 30;
  enemy.healthBar.visible = isShown;
  const healthFraction = Math.max(0.001, enemy.hp / enemy.maxHp);
  if ((enemy.chipDrainDelay -= dt) <= 0) enemy.chipFraction = Math.max(healthFraction, enemy.chipFraction - dt * 0.9);
  if (isShown) {
    enemy.healthBar.position.copy(enemy.position).add(_barOffset.set(0, enemy.height + 0.35, 0));
    enemy.healthBar.quaternion.copy(camera.quaternion);
    enemy.healthBarFill.scale.x = healthFraction;
    enemy.healthBarChip.scale.x = Math.max(healthFraction, enemy.chipFraction);
    enemy.healthBarPop = Math.max(0, enemy.healthBarPop - dt * 6);
    const barScale = (enemy.elite ? 1.3 : 1) * (1 + enemy.healthBarPop * 0.18);
    enemy.healthBar.scale.set(barScale, barScale * (1 + enemy.healthBarPop * 0.25), 1);
  }
}
