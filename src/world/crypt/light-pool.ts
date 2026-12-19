/** The barrow's light anchors (every flame registers one) and the small pool of real point lights that follows the nearest. */
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { flame } from '../structures';
import { rand } from './kit';
import { POOL } from './shared';
import { moteU } from './motes';
import { aldric } from './spawns';

// ======================================================================
// Lights: a pool of 5 point lights that follow the flames nearest the player
// ======================================================================
export interface Anchor {
  p: THREE.Vector3;
  color: THREE.Color;
  i: number;
  dist: number;
  seed: number;
  cold: boolean;
}
export const anchors: Anchor[] = [];
export const slots: { l: THREE.PointLight; a: Anchor | null; w: number }[] = [];
export function lightAt(p: THREE.Vector3, color: number, intensity: number, dist = 11, cold = false) {
  anchors.push({ p: p.clone(), color: new THREE.Color(color), i: intensity, dist, seed: rand() * 100, cold });
}
/** A real, flickering flame (with embers) plus a light anchor. */
export function fire(p: THREE.Vector3, size: number, intensity = 9, dist = 11) {
  flame(p.x, p.y, p.z, false, size);
  lightAt(p.clone().setY(p.y + 0.4), 0xff9038, intensity, dist);
}

/** Create the pool's point lights (dark until a flame claims one). */
export function createLightPool() {
  for (let i = 0; i < POOL; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 10, 1.6);
    scene.add(l);
    slots.push({ l, a: null, w: 0 });
  }
}

/** Outside the barrow: every pool light off and released. */
export function darkenLightPool() {
  for (const s of slots) {
    s.l.intensity = 0;
    s.a = null;
    s.w = 0;
  }
}

/** Per frame inside: the flames nearest the player get the real lights, fading in and out as they swap. */
export function updateLightPool(dt: number, time: number, p: THREE.Vector3) {
  // light pool: the flames nearest the player get the real lights, fading in and out as they swap
  const ranked = anchors
    .map((a) => ({ a, d: a.p.distanceToSquared(p) }))
    .sort((u, v) => u.d - v.d)
    .slice(0, POOL)
    .map((r) => r.a);
  for (const s of slots)
    if (s.a && !ranked.includes(s.a)) {
      s.w -= dt * 4;
      if (s.w <= 0) {
        s.a = null;
        s.w = 0;
      }
    }
  for (const a of ranked) {
    if (slots.some((s) => s.a === a)) continue;
    const free = slots.find((s) => !s.a);
    if (free) {
      free.a = a;
      free.w = 0;
      free.l.position.copy(a.p);
      free.l.color.copy(a.color);
      free.l.distance = a.dist;
    }
  }
  slots.forEach((s, i) => {
    if (!s.a) {
      s.l.intensity = 0;
      moteU.uLC.value[i].set(0, 0, 0);
      return;
    }
    if (ranked.includes(s.a)) s.w = Math.min(1, s.w + dt * 3);
    const a = s.a;
    const fl = a.cold
      ? 0.85 + Math.sin(time * 1.3 + a.seed) * 0.1 + Math.sin(time * 3.1 + a.seed) * 0.05
      : 0.82 +
        Math.sin(time * 13 + a.seed) * 0.07 +
        Math.sin(time * 7.3 + a.seed * 2) * 0.07 +
        Math.sin(time * 23 + a.seed * 3) * 0.04;
    const quiet = a.cold && aldric && !aldric.alive && a.p.z < -480 ? 0.35 : 1;
    s.l.intensity = a.i * fl * s.w * quiet;
    s.l.position.set(
      a.p.x + (a.cold ? 0 : Math.sin(time * 9 + a.seed) * 0.04),
      a.p.y,
      a.p.z + (a.cold ? 0 : Math.cos(time * 8 + a.seed) * 0.04),
    );
    moteU.uLP.value[i].copy(s.l.position);
    moteU.uLC.value[i].set(a.color.r, a.color.g, a.color.b).multiplyScalar(s.l.intensity);
  });
}
