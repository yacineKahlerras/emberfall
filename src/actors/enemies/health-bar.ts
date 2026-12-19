// The floating health bar over a wounded enemy, with a white "chip" that drains down after each hit.
import { camera, scene } from '../../core/engine';
import type { Enemy } from './enemy';
import * as THREE from 'three';

const _barOffset = new THREE.Vector3();

export function buildHealthBar(enemy: Enemy) {
  // floating health bar
  enemy.healthBar = new THREE.Group();
  const bg = new THREE.Mesh(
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
  enemy.healthBar.add(bg, enemy.healthBarChip, enemy.healthBarFill);
  enemy.healthBar.renderOrder = 10;
  enemy.healthBar.visible = false;
  if (!enemy.def.boss) scene.add(enemy.healthBar);
}

export function updateHealthBar(enemy: Enemy, dt: number) {
  // health bar
  const showBar =
    !enemy.isBoss && enemy.alive && enemy.hp < enemy.maxHp && camera.position.distanceTo(enemy.position) < 30;
  enemy.healthBar.visible = showBar;
  const k = Math.max(0.001, enemy.hp / enemy.maxHp);
  if ((enemy.chipDrainDelay -= dt) <= 0) enemy.chipFraction = Math.max(k, enemy.chipFraction - dt * 0.9);
  if (showBar) {
    enemy.healthBar.position.copy(enemy.position).add(_barOffset.set(0, enemy.height + 0.35, 0));
    enemy.healthBar.quaternion.copy(camera.quaternion);
    enemy.healthBarFill.scale.x = k;
    enemy.healthBarChip.scale.x = Math.max(k, enemy.chipFraction);
    enemy.healthBarPop = Math.max(0, enemy.healthBarPop - dt * 6);
    const s = (enemy.elite ? 1.3 : 1) * (1 + enemy.healthBarPop * 0.18);
    enemy.healthBar.scale.set(s, s * (1 + enemy.healthBarPop * 0.25), 1);
  }
}
