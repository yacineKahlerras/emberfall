import * as THREE from 'three';
import { scene, camera, glowTexture } from '../core/engine';
import { heightAt } from './layout';
import { feel } from '../game/fx';

/**
 * Thunderstorm lightning, all preallocated:
 * - the flash: a short flickering envelope (a main stroke and a few return strokes). atmosphere.ts adds it
 *   to the sky, the hemisphere light, the environment and the fog. Scaled by the comfort setting
 *   feel.flashScale.
 * - the bolt: one jagged ribbon mesh (main channel + two forks) off in the storm, 140-360 m away,
 *   rebuilt in place for each strike, plus a big soft glow in the cloud base above it. Additive, unfogged,
 *   so bloom catches it. About 40% of strikes are in-cloud sheet lightning: a dimmer flash and no bolt.
 * - thunder: queued at distance / 343 m/s and handed to `lightning.onThunder` (and sfx.thunder if the audio
 *   module grows one), with the distance and a loudness 0..1.
 */
export const lightning = {
  /** current flash level 0..~1.2, already scaled by feel.flashScale (read by atmosphere.ts) */
  flash: 0,
  /** debug: hold the current flash (for screenshots) */
  freeze: false,
  /** strikes so far (debug) */
  strikes: 0,
  /** Called when a strike's thunder reaches the listener: distance in metres, loudness 0..1. */
  onThunder: null as ((distance: number, loudness: number) => void) | null,
};

// ---------- the flash envelope: [delay s, strength] of the strokes in one strike ----------
const STROKES: [number, number][][] = [
  [
    [0, 1],
    [0.08, 0.45],
    [0.17, 0.85],
    [0.34, 0.3],
  ],
  [
    [0, 0.9],
    [0.11, 0.7],
    [0.21, 0.25],
  ],
  [
    [0, 1],
    [0.06, 0.3],
    [0.13, 0.95],
    [0.24, 0.55],
    [0.45, 0.25],
  ],
];
let pattern = STROKES[0];
let flashT = 99,
  flashPeak = 1,
  boltOn = false;

// ---------- the bolt ----------
const MAX_SEG = 64;
const pos = new Float32Array(MAX_SEG * 4 * 3);
const alpha = new Float32Array(MAX_SEG * 4);
let bolt: THREE.Mesh | null = null,
  glow: THREE.Sprite | null = null;
const boltU = { uA: { value: 0 } };

function buildBolt() {
  const geo = new THREE.BufferGeometry();
  const idx = new Uint16Array(MAX_SEG * 6);
  for (let i = 0; i < MAX_SEG; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aA', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: boltU,
    vertexShader: /* glsl */ `
      attribute float aA;
      varying float vA;
      void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uA;
      varying float vA;
      void main() { gl_FragColor = vec4(vec3(4.5, 4.8, 6.4) * vA * uA, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    side: THREE.DoubleSide,
  });
  bolt = new THREE.Mesh(geo, mat);
  bolt.frustumCulled = false;
  bolt.visible = false;
  bolt.renderOrder = 4;
  glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color(0, 0, 0),
      depthWrite: false,
      fog: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.visible = false;
  glow.renderOrder = 4;
  scene.add(bolt, glow);
}

let nSeg = 0;
/** One ribbon segment from (x0,y0) to (x1,y1) in the bolt's plane, half-widths w0/w1, brightness a. */
function seg(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, a: number) {
  if (nSeg >= MAX_SEG) return;
  const dx = x1 - x0,
    dy = y1 - y0,
    l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l,
    ny = dx / l;
  const o = nSeg * 12;
  pos[o] = x0 - nx * w0;
  pos[o + 1] = y0 - ny * w0;
  pos[o + 2] = 0;
  pos[o + 3] = x0 + nx * w0;
  pos[o + 4] = y0 + ny * w0;
  pos[o + 5] = 0;
  pos[o + 6] = x1 - nx * w1;
  pos[o + 7] = y1 - ny * w1;
  pos[o + 8] = 0;
  pos[o + 9] = x1 + nx * w1;
  pos[o + 10] = y1 + ny * w1;
  pos[o + 11] = 0;
  alpha.fill(a, nSeg * 4, nSeg * 4 + 4);
  nSeg++;
}
/** A jagged channel from (x,y) downward over `len`, returns nothing; writes segments. */
function channel(x: number, y: number, len: number, steps: number, w: number, a: number, drift: number, forks: number) {
  const dy = len / steps;
  for (let i = 0; i < steps; i++) {
    const nx = x + (Math.random() - 0.5) * dy * 1.3 + drift * dy;
    const ny = y - dy * (0.7 + Math.random() * 0.6);
    const k = 1 - i / steps;
    seg(x, y, nx, ny, w * (0.55 + 0.45 * k), w * (0.55 + 0.45 * (k - 1 / steps)), a);
    if (forks > 0 && i > 1 && i < steps - 3 && Math.random() < 0.16) {
      forks--;
      channel(
        nx,
        ny,
        len * (0.18 + Math.random() * 0.2),
        7,
        w * 0.45,
        a * 0.55,
        (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.5),
        0,
      );
    }
    x = nx;
    y = ny;
  }
}

const tmpV = new THREE.Vector3();
/** Is the point (x,y,z) visible from `from` over the terrain? 16 height samples (strike time only). */
function clearSight(from: THREE.Vector3, x: number, y: number, z: number) {
  for (let i = 1; i < 16; i++) {
    const f = i / 16;
    const px = from.x + (x - from.x) * f,
      pz = from.z + (z - from.z) * f,
      py = from.y + (y - from.y) * f;
    if (heightAt(px, pz) > py) return false;
  }
  return true;
}
const pending: { t: number; d: number; k: number }[] = Array.from({ length: 6 }, () => ({ t: -1, d: 0, k: 0 }));
let clock = 0;

/**
 * Strike now. `bolt`: draw a visible bolt (otherwise sheet lightning in the clouds).
 * Placed around `center` (the player), in front of the camera more often than not, so it is seen
 * (`inView`: well inside the view, for debugging).
 */
export function strike(center: THREE.Vector3, withBolt = Math.random() < 0.6, inView = false) {
  if (!bolt) buildBolt();
  pattern = STROKES[(Math.random() * STROKES.length) | 0];
  flashT = 0;
  lightning.strikes++;
  let dist: number;
  if (withBolt && bolt && glow) {
    // somewhere ahead of the camera (±70 degrees) most of the time
    camera.getWorldDirection(tmpV);
    const ahead = Math.atan2(tmpV.x, tmpV.z);
    // a few candidates: take the first whose lower bolt isn't hidden behind a hill (fog paints hills sky-grey)
    let x = 0,
      z = 0,
      ground = 0;
    dist = 0;
    for (let tries = 0; tries < 8; tries++) {
      const a = ahead + (Math.random() - 0.5) * (inView ? 0.9 : Math.random() < 0.75 ? 2.4 : 6.28);
      dist = 140 + Math.random() * 220;
      x = center.x + Math.sin(a) * dist;
      z = center.z + Math.cos(a) * dist;
      ground = Math.max(heightAt(x, z), -1);
      if (clearSight(camera.position, x, ground + 25, z)) break;
    }
    const top = ground + 95 + Math.random() * 35;
    nSeg = 0;
    channel(0, top - ground, top - ground + 4, 26, 3.2 + Math.random() * 1.2, 1, (Math.random() - 0.5) * 0.4, 2);
    for (let i = nSeg * 4; i < MAX_SEG * 4; i++) alpha[i] = 0;
    for (let i = nSeg * 12; i < MAX_SEG * 12; i++) pos[i] = 0;
    (bolt.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (bolt.geometry.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
    bolt.position.set(x, ground, z);
    bolt.rotation.set(0, Math.atan2(center.x - x, center.z - z), 0); // its plane faces the player
    glow.position.set(x, top + 10, z);
    glow.scale.setScalar(dist * 0.9);
    flashPeak = 0.85 + Math.random() * 0.3;
    boltOn = true;
  } else {
    dist = 700 + Math.random() * 2200;
    flashPeak = 0.35 + Math.random() * 0.35;
    boltOn = false;
  }
  // thunder after the sound has crossed the distance
  const slot = pending.find((p) => p.t < 0) ?? pending[0];
  slot.t = clock + dist / 343;
  slot.d = dist;
  slot.k = THREE.MathUtils.clamp(1.15 - dist / 2600, 0.25, 1) * (boltOn ? 1 : 0.7);
}

/** Per frame. Advances the flash and fires queued thunder. */
export function updateLightning(dt: number) {
  clock += dt;
  for (let i = 0; i < pending.length; i++) {
    const p = pending[i];
    if (p.t >= 0 && clock >= p.t) {
      p.t = -1;
      lightning.onThunder?.(p.d, p.k);
    }
  }
  if (flashT > 2) {
    lightning.flash = 0;
    return;
  }
  if (!lightning.freeze) flashT += dt;
  let f = 0;
  for (let i = 0; i < pattern.length; i++) {
    const t0 = pattern[i][0];
    if (flashT >= t0) f = Math.max(f, pattern[i][1] * Math.exp(-(flashT - t0) * 16));
  }
  f *= flashPeak;
  lightning.flash = f * feel.flashScale;
  if (bolt && glow) {
    const vis = boltOn && f > 0.01;
    bolt.visible = glow.visible = vis;
    if (vis) {
      // the bolt itself stays readable at low comfort settings; only the screen-wide flash is scaled fully
      const k = Math.min(1, f * 1.6) * (0.45 + 0.55 * feel.flashScale);
      boltU.uA.value = k;
      glow.material.color.setRGB(0.5, 0.55, 0.75).multiplyScalar(k * 1.4);
    }
  }
}
