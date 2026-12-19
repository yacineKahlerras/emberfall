// Game feel: screen shake, hit-stop, slow motion, camera kicks, and the accessibility scales for them.
import * as THREE from 'three';
import { GLINT_PARRY_COLOR, GLINT_DANGER_COLOR } from './palettes';

// ---------- Screen shake & hit-stop ----------
export const feel = {
  shake: 0,
  hitStop: 0,
  /** Accessibility: scales every screen shake and camera kick (0 = off). */
  shakeScale: 1,
  /** Accessibility: scales flash lights and hit flashes (0 = off). */
  flashScale: 1,
  addShake(amount: number) {
    this.shake = Math.min(1.2, this.shake + amount * this.shakeScale);
  },
  freeze(sec: number) {
    this.hitStop = Math.max(this.hitStop, sec);
  },
  /** Slow motion (time scale) for a moment: the last foe of a fight falling. */
  slowT: 0,
  slowmo(sec: number) {
    this.slowT = Math.max(this.slowT, sec);
  },
  /** Directional camera impulse: a short spring offset (metres) along `dir`. Read `kickOffset` in the camera. */
  kickOffset: new THREE.Vector3(),
  kickVel: new THREE.Vector3(),
  kick(dir: THREE.Vector3, amount: number) {
    this.kickVel.addScaledVector(dir, amount * 3.2 * this.shakeScale);
  },
  /** Enemy attack cues (see setGlintPalette): a blow you can block or parry, and one you must dodge. */
  glintParry: GLINT_PARRY_COLOR.clone(),
  glintDanger: GLINT_DANGER_COLOR.clone(),
};
/** Underdamped spring back to rest: punches out along the hit, settles in ~0.25 s. */
export function updateKick(dt: number) {
  const offset = feel.kickOffset,
    velocity = feel.kickVel;
  const step = Math.min(dt, 1 / 30);
  velocity.addScaledVector(offset, -260 * step).multiplyScalar(Math.max(0, 1 - 22 * step));
  offset.addScaledVector(velocity, step);
  if (offset.lengthSq() < 1e-8 && velocity.lengthSq() < 1e-6) {
    offset.set(0, 0, 0);
    velocity.set(0, 0, 0);
  }
}
