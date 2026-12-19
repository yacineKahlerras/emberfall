// Animating an enemy each frame: place the model, drive its body (humanoid, beast or slime), and the
// shared touches: elite embers, dizzy stars, the hit-recoil wobble and the health bar.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { fx } from '../../game/fx';
import { animateBeast, animateSlime } from './animate-beast';
import { animateHumanoid } from './animate-humanoid';
import type { Enemy } from './enemy';
import { updateHealthBar } from './health-bar';
import { syncModelToBody } from './movement';

export function animateEnemy(enemy: Enemy, dt: number) {
  syncModelToBody(enemy);
  if (enemy.elite && enemy.alive && rng() < 0.35) {
    // elites are wreathed in embers
    const angle = rng() * Math.PI * 2,
      radius = enemy.radius * 1.1;
    fx.fire(
      enemy.position
        .clone()
        .add(new THREE.Vector3(Math.cos(angle) * radius, range(0.1, enemy.height * 0.9), Math.sin(angle) * radius)),
      1,
      0.04,
      0.07,
    );
  }
  if (enemy.humanoid) animateHumanoid(enemy, enemy.humanoid, dt);
  if (enemy.beast) animateBeast(enemy, enemy.beast, dt);
  if (enemy.slimeParts) animateSlime(enemy, enemy.slimeParts, dt);
  updateDizzyStars(enemy, dt);
  updateRecoilSpring(enemy, dt);
  updateHealthBar(enemy, dt);
}

/** Dizzy stars circling the head while staggered. */
function updateDizzyStars(enemy: Enemy, dt: number) {
  if (enemy.state === 'stagger') {
    if (!enemy.dizzyStars) {
      enemy.dizzyStars = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4, 1.2), toneMapped: false }),
        );
        star.position.set(Math.cos(i * 2.1) * 0.4, 0, Math.sin(i * 2.1) * 0.4);
        enemy.dizzyStars.add(star);
      }
      scene.add(enemy.dizzyStars);
    }
    enemy.dizzyStars.visible = true;
    enemy.dizzyStars.position.copy(enemy.position).setY(enemy.position.y + enemy.height + 0.25);
    enemy.dizzyStars.rotation.y += dt * 5;
  } else if (enemy.dizzyStars) enemy.dizzyStars.visible = false;
}

/** Hit recoil spring: squash on impact, lean away from the blow, wobble back (kicked by kickRecoil in damage.ts). */
function updateRecoilSpring(enemy: Enemy, dt: number) {
  enemy.recoilVelocity += (-enemy.recoilSquash * 420 - enemy.recoilVelocity * 22) * Math.min(dt, 1 / 30);
  enemy.recoilSquash += enemy.recoilVelocity * Math.min(dt, 1 / 30);
  if (Math.abs(enemy.recoilSquash) > 1e-4 || Math.abs(enemy.recoilVelocity) > 1e-3) {
    const squash = enemy.recoilSquash;
    if (enemy.state !== 'dead') {
      enemy.root.scale.set(1 + squash * 0.5, 1 - squash * 0.6, 1 + squash * 0.5);
      enemy.root.rotation.x = enemy.recoilLeanZ * squash * 2.2;
      enemy.root.rotation.z = -enemy.recoilLeanX * squash * 2.2;
    }
  } else if (enemy.state !== 'dead' && enemy.root.scale.y !== 1) {
    enemy.root.scale.set(1, 1, 1);
    enemy.root.rotation.x = enemy.root.rotation.z = 0;
  }
}
