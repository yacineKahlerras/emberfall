// Short-lived point lights for flashes (hits, explosions) and lights that ride on a moving object (fireballs).
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { feel } from './feel';

// ---------- Dynamic lights: a fixed pool (a changing light count would recompile every shader) ----------
const lights = Array.from({ length: 3 }, () => {
  const light = new THREE.PointLight(0xffffff, 0, 10, 2);
  scene.add(light);
  return { light, life: 0, max: 1, peak: 0, follow: null as THREE.Object3D | null };
});
export function flashLight(pos: THREE.Vector3, color: THREE.Color, intensity = 12, life = 0.3) {
  const slot = lights.reduce((a, b) => (a.life < b.life ? a : b));
  slot.light.position.copy(pos);
  slot.light.color.copy(color).multiplyScalar(1 / Math.max(color.r, color.g, color.b));
  slot.light.distance = Math.max(8, intensity * 1.2);
  slot.peak = intensity * 1.6 * feel.flashScale;
  slot.life = slot.max = life;
  slot.follow = null;
}
/** A light that rides along with something (a fireball). Re-call every frame to keep it alive. */
export function carryLight(obj: THREE.Object3D, color: THREE.Color, intensity = 5) {
  let slot = lights.find((s) => s.follow === obj);
  if (!slot) {
    slot = lights.reduce((a, b) => (a.life < b.life ? a : b));
    if (slot.life > 0.05 && !slot.follow) return;
    slot.follow = obj;
  }
  slot.light.color.copy(color).multiplyScalar(1 / Math.max(color.r, color.g, color.b));
  slot.light.distance = 9;
  slot.peak = intensity * 1.6;
  slot.life = slot.max = 0.08;
  slot.light.position.copy(obj.position);
}
export function updateLights(dt: number) {
  for (const slot of lights) {
    slot.life = Math.max(0, slot.life - dt);
    if (slot.life <= 0) slot.follow = null;
    slot.light.intensity = slot.follow ? slot.peak : slot.peak * (slot.life / slot.max) ** 1.5;
  }
}
