import * as THREE from 'three';
import { scene, camera } from '../core/engine';
import { buildAtmosphere, updateAtmosphere, daylight } from './atmosphere';
import { ambience } from '../core/audio';
import { inCrypt } from './layout';

/**
 * Passing rain showers. Mostly clear golden hour; every 4-7 minutes a shower builds (~20 s), rains for a
 * minute or two, then clears (~25 s). The rain amount is handed to atmosphere.ts, which composes it with
 * the time of day and the region mood (rain = 0 is exactly the clear look). Inside the crypt nothing
 * outdoors is written: crypt.ts owns the lighting there.
 */
export const weather = { rain: 0 };

// ---------- cycle ----------
type Phase = 'clear' | 'build' | 'rain' | 'fade';
const cyc = { phase: 'clear' as Phase, t: 0, dur: rand(240, 420), peak: 0.8, from: 0 };
let forced: number | null = null;
let forceFrom = 0, forceT = 0, forceDur = 0;
function rand(a: number, b: number) { return a + Math.random() * (b - a); }
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

/**
 * Testing: hold the rain at k (0..1), easing there over `fade` seconds (0 = instantly).
 * Pass null to hand control back to the natural cycle (which resumes clear).
 */
export function forceWeather(k: number | null, fade = 0) {
  if (k === null) {
    forced = null;
    if (weather.rain > 0.01) Object.assign(cyc, { phase: 'fade', t: 0, dur: 25, from: weather.rain });
    else Object.assign(cyc, { phase: 'clear', t: 0, dur: rand(240, 420) });
    return;
  }
  forced = Math.min(1, Math.max(0, k));
  forceFrom = weather.rain;
  forceT = 0;
  forceDur = fade;
}

function stepCycle(dt: number) {
  if (forced !== null) {
    forceT += dt;
    weather.rain = forceDur > 0 ? forceFrom + (forced - forceFrom) * ease(forceT / forceDur) : forced;
    return;
  }
  cyc.t += dt;
  const p = cyc.t / cyc.dur;
  switch (cyc.phase) {
    case 'clear':
      weather.rain = 0;
      if (p >= 1) Object.assign(cyc, { phase: 'build', t: 0, dur: rand(18, 24), peak: rand(0.55, 1) });
      break;
    case 'build':
      weather.rain = cyc.peak * ease(p);
      if (p >= 1) Object.assign(cyc, { phase: 'rain', t: 0, dur: rand(60, 120) });
      break;
    case 'rain':
      // the shower breathes a little: heavier and lighter spells
      weather.rain = cyc.peak * (0.88 + 0.12 * Math.sin(cyc.t * 0.21) * Math.sin(cyc.t * 0.067 + 1));
      if (p >= 1) Object.assign(cyc, { phase: 'fade', t: 0, dur: rand(22, 28), from: weather.rain });
      break;
    case 'fade':
      weather.rain = cyc.from * (1 - ease(p));
      if (p >= 1) { weather.rain = 0; Object.assign(cyc, { phase: 'clear', t: 0, dur: rand(240, 420) }); }
      break;
  }
}

// ---------- rain streaks: one draw call, all motion in the vertex shader ----------
const DROPS = 7000;
const BOX = new THREE.Vector3(36, 22, 36);
const VEL = new THREE.Vector3(1.6, -11, 0.7); // falling, slanted by a westerly breeze
const rainU = {
  uOff: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uBox: { value: BOX },
  uDir: { value: VEL.clone().normalize() },
  uRain: { value: 0 },
  uPx: { value: 0.001 },
  uColor: { value: new THREE.Color(0.85, 0.89, 0.95) },
};
let rainMesh: THREE.Mesh | null = null;

function buildRain() {
  const pos = new Float32Array(DROPS * 4 * 3), corner = new Float32Array(DROPS * 4 * 2), rnd = new Float32Array(DROPS * 4);
  const idx = new Uint32Array(DROPS * 6);
  for (let i = 0; i < DROPS; i++) {
    const sx = Math.random(), sy = Math.random(), sz = Math.random(), r = Math.random();
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c;
      pos.set([sx, sy, sz], v * 3);
      corner.set([c & 1 ? 1 : -1, c >> 1], v * 2);
      rnd[v] = r;
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: rainU,
    vertexShader: /* glsl */ `
      uniform vec3 uOff, uCam, uBox, uDir;
      uniform float uRain, uPx;
      attribute vec2 aCorner;
      attribute float aRand;
      varying float vA;
      varying vec2 vC;
      void main() {
        // drops are anchored in the world and wrapped into a box around the camera
        vec3 wp = mod(position * uBox + uOff - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        float len = 0.8 + fract(aRand * 37.0) * 0.7;
        vec3 p = wp - uDir * len * aCorner.y;
        vec3 toCam = uCam - p;
        float d = length(toCam);
        // never thinner than about one pixel; far streaks get fainter instead of thinner
        float w = max(0.009, d * uPx * 1.3);
        p += normalize(cross(uDir, toCam)) * aCorner.x * w * 0.5;
        float hd = length(wp.xz - uCam.xz);
        float keep = aRand < uRain ? 1.0 : 0.0;
        vA = smoothstep(0.9, 2.6, d)
           * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, hd))
           * (1.0 - smoothstep(uBox.y * 0.36, uBox.y * 0.5, abs(wp.y - uCam.y)))
           * mix(0.5, 1.0, 0.009 / w);
        vC = aCorner;
        gl_Position = keep > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      varying vec2 vC;
      void main() {
        // bright head, fading tail, soft across the width
        float a = vA * (1.0 - vC.y) * (1.0 - vC.y * 0.3) * (1.0 - abs(vC.x) * 0.5) * 0.45;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  rainMesh = new THREE.Mesh(geo, mat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 2;
  rainMesh.visible = false;
  scene.add(rainMesh);
}

// ---------- the look ----------
// Sun, sky, fog, ambient, grade and shafts are composed in atmosphere.ts (time of day -> region mood -> rain);
// the weather only feeds it the rain amount, and wets the ground itself.
let ground: THREE.MeshStandardMaterial | null = null;
let baseRough = 0;
const WET_ROUGH = 0.72;

export function buildWeather() {
  // the terrain: vertex-coloured, very rough standard material
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!ground && m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial && m.vertexColors && m.roughness === 0.95) ground = m;
  });
  baseRough = ground?.roughness ?? 0;
  buildRain();
  buildAtmosphere();
}

/** Per frame, after updateCrypt (the crypt owns the lighting while the player is inside it). */
export function updateWeather(dt: number, cameraPos: THREE.Vector3, playerPos: THREE.Vector3) {
  if (!rainMesh) return;
  stepCycle(dt);
  const r = weather.rain;
  const indoors = inCrypt(playerPos.x, playerPos.z);
  ambience.rain = r;
  ambience.rainMuffled = indoors;
  updateAtmosphere(dt, playerPos, r, indoors);
  if (indoors) {
    rainMesh.visible = false;
    return;
  }
  if (ground) ground.roughness = THREE.MathUtils.lerp(baseRough, WET_ROUGH, 1 - (1 - r) * (1 - r));
  rainMesh.visible = r > 0.001;
  if (!rainMesh.visible) return;
  rainU.uOff.value.addScaledVector(VEL, dt);
  const o = rainU.uOff.value;
  o.set(o.x % BOX.x, o.y % BOX.y, o.z % BOX.z);
  rainU.uCam.value.copy(cameraPos);
  rainU.uRain.value = r;
  rainU.uColor.value.setRGB(0.85, 0.89, 0.95).multiplyScalar(0.4 + 0.6 * daylight.light); // dimmer streaks at night
  rainU.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / window.innerHeight;
}
