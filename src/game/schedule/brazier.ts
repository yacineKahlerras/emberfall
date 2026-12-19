// The plaza brazier the evening crowd gathers round: where it stands, building it, and its fire after dark.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { CITY, heightAt } from '../../world/layout';
import { glowSprite } from '../fx';
import { game } from '../state';
import { clockJumped, lampsLit } from './clock';
import { groundPoint } from './town-anchors';

// ---------- plaza brazier ----------
export const BRAZIER = groundPoint(CITY.x - 2.9, CITY.z - 6.9);
/** Where the evening crowd stands round the brazier, facing it. */
export const fireSpots = [0.0, 1.25, -1.25, 2.25, -2.3].map((angle) =>
  groundPoint(BRAZIER.x + Math.cos(angle) * 1.9, BRAZIER.z + Math.sin(angle) * 1.9),
);
/** A log seat west of the brazier, facing it. */
export const FIRE_LOG = { x: BRAZIER.x - 1.75, z: BRAZIER.z, yaw: Math.PI / 2 };

let brazier: { flame: THREE.Group; glow: THREE.Sprite; light: THREE.PointLight; litAmount: number } | null = null;
export function buildBrazier() {
  const { x, z } = BRAZIER,
    y = heightAt(x, z);
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2a2a, roughness: 0.7, metalness: 0.5, flatShading: true });
  const stand = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.35, 10, 1, true), iron);
  bowl.position.y = 0.95;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), iron);
  base.position.y = 0.78;
  stand.add(bowl, base);
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 5), iron);
    leg.position.set(Math.cos(angle) * 0.36, 0.45, Math.sin(angle) * 0.36);
    leg.rotation.set(Math.sin(angle) * 0.22, 0, -Math.cos(angle) * 0.22);
    stand.add(leg);
  }
  const coals = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.4, 0.08, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.45, 0.1), toneMapped: false }),
  );
  coals.position.y = 1.06;
  stand.add(coals);
  for (const part of stand.children) {
    part.castShadow = true;
  }
  stand.position.set(x, y, z);
  scene.add(stand);
  // the fire itself, lit after dark
  const flame = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 0.95, 7),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.55, 0.12), toneMapped: false }),
  );
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.6, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.05, 0.3), toneMapped: false }),
  );
  outer.position.y = 0.47;
  inner.position.y = 0.32;
  flame.add(outer, inner);
  flame.position.set(x, y + 1.08, z);
  scene.add(flame);
  const glow = glowSprite(new THREE.Color(0.8, 0.36, 0.12), 2.2);
  glow.position.set(x, y + 1.5, z);
  scene.add(glow);
  const light = new THREE.PointLight(0xff9a48, 0, 14, 1.6);
  light.position.set(x, y + 1.9, z);
  scene.add(light);
  // log seat
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 1.7, 8).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95, flatShading: true }),
  );
  log.position.set(FIRE_LOG.x, heightAt(FIRE_LOG.x, FIRE_LOG.z) + 0.2, FIRE_LOG.z);
  log.castShadow = log.receiveShadow = true;
  scene.add(log);
  brazier = { flame, glow, light, litAmount: lampsLit() ? 1 : 0 };
}

/** Fade the brazier's fire in after dark and out at dawn, and make it flicker. */
export function updateBrazier(dt: number) {
  if (brazier) {
    const want = lampsLit() ? 1 : 0;
    brazier.litAmount += (want - brazier.litAmount) * Math.min(1, dt * (clockJumped() ? 99 : 0.8));
    const litAmount = brazier.litAmount,
      flicker = 0.85 + Math.sin(game.time * 13) * 0.08 + Math.sin(game.time * 7.7) * 0.07;
    brazier.flame.visible = litAmount > 0.02;
    brazier.flame.scale.set(litAmount, litAmount * flicker, litAmount);
    brazier.flame.rotation.y = game.time * 2;
    brazier.glow.visible = litAmount > 0.02;
    brazier.glow.material.opacity = litAmount * (0.35 + flicker * 0.15);
    brazier.light.intensity = litAmount * 7 * flicker;
  }
}
