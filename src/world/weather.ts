import * as THREE from 'three';
import { scene, sun, grade, sunShafts, camera } from '../core/engine';
import { ambience } from '../core/audio';
import { inCrypt } from './layout';

/**
 * Passing rain showers. Mostly clear golden hour; every 4-7 minutes a shower builds (~20 s), rains for a
 * minute or two, then clears (~25 s). Everything it touches (sun, sky, fog, ambient, grade, shafts,
 * ground roughness) is captured at build time and lerped from those base values, so rain = 0 is
 * exactly the clear look. Inside the crypt the weather writes nothing: crypt.ts owns the lighting there
 * (it restores the clear values on the way out, and the next updateWeather re-applies the rain).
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

// ---------- the look: base (clear) values captured at build, rain targets ----------
type Uni = { value: number };
const look = {
  hemi: null as THREE.HemisphereLight | null,
  skyU: null as Record<string, { value: unknown }> | null,
  disc: null as THREE.SpriteMaterial | null,
  corona: null as THREE.SpriteMaterial | null,
  ground: null as THREE.MeshStandardMaterial | null,
};
const base = {
  sun: 0, sunC: new THREE.Color(), hemi: 0, hc: new THREE.Color(), hg: new THREE.Color(), env: 0,
  fc: new THREE.Color(), near: 0, far: 0, turb: 0, cover: 0, dens: 0, gain: 0, disc: new THREE.Color(), corona: new THREE.Color(),
  shafts: 0, sat: 0, rough: 0,
};
const WET = {
  sun: 0.3, sunC: new THREE.Color(0xd6dbe6), hemi: 1.05, hc: new THREE.Color(0xaab4c4), hg: new THREE.Color(0x4c4a44), env: 0.75,
  fc: new THREE.Color(0x8a9298), near: 0.45, far: 0.6, turb: 10, cover: 0.85, dens: 0.85, gain: 0.7, shafts: 0.1, sat: 0.86, rough: 0.72,
};
const overcastU = { value: 0 };
const overColU = { value: new THREE.Color(0.5, 0.53, 0.58) };

export function buildWeather() {
  look.hemi = (scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight) ?? null;
  const skyMesh = scene.children.find((o) => ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms?.uSkyGain) as THREE.Mesh | undefined;
  const skyMat = skyMesh?.material as THREE.ShaderMaterial | undefined;
  if (skyMat) {
    look.skyU = skyMat.uniforms;
    const tail = 'gl_FragColor = vec4( skyC, 1.0 );';
    if (skyMat.fragmentShader.includes(tail)) {
      // overcast: pull the sky toward a soft blue-grey that keeps a little of its own brightness gradient
      skyMat.uniforms.uOvercast = overcastU;
      skyMat.uniforms.uOverCol = overColU;
      skyMat.fragmentShader = 'uniform float uOvercast;\nuniform vec3 uOverCol;\n' + skyMat.fragmentShader.replace(tail,
        `float skyO = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
         skyC = mix(skyC, uOverCol * (0.75 + 0.6 * skyO), uOvercast * 0.88);
         ${tail}`);
      skyMat.needsUpdate = true;
    }
  }
  // our own sun sprites (crisp disc + additive corona) hide behind the clouds
  for (const o of scene.children) {
    const s = o as THREE.Sprite;
    if (!s.isSprite || s.renderOrder !== -1) continue;
    const m = s.material as THREE.SpriteMaterial;
    if (m.blending === THREE.AdditiveBlending) look.corona = m; else look.disc = m;
  }
  // the terrain: vertex-coloured, very rough standard material
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!look.ground && m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial && m.vertexColors && m.roughness === 0.95) look.ground = m;
  });
  const fog = scene.fog as THREE.Fog;
  const u = look.skyU;
  Object.assign(base, {
    sun: sun.intensity, hemi: look.hemi?.intensity ?? 0, env: scene.environmentIntensity, near: fog.near, far: fog.far,
    turb: (u?.turbidity as Uni)?.value ?? 0, cover: (u?.cloudCoverage as Uni)?.value ?? 0, dens: (u?.cloudDensity as Uni)?.value ?? 0,
    gain: (u?.uSkyGain as Uni)?.value ?? 0, shafts: sunShafts.strength, sat: grade.uniforms.uSaturation.value, rough: look.ground?.roughness ?? 0,
  });
  base.sunC.copy(sun.color);
  base.fc.copy(fog.color);
  if (look.hemi) { base.hc.copy(look.hemi.color); base.hg.copy(look.hemi.groundColor); }
  if (look.disc) base.disc.copy(look.disc.color);
  if (look.corona) base.corona.copy(look.corona.color);
  buildRain();
}

let applied = -1;
function applyLook(r: number) {
  // the sky and light run a little ahead of the drops: clouds close in before the rain gets heavy
  const k = 1 - (1 - r) * (1 - r);
  if (k === applied) return;
  applied = k;
  const L = THREE.MathUtils.lerp;
  const fog = scene.fog as THREE.Fog;
  sun.intensity = L(base.sun, base.sun * WET.sun, k);
  sun.color.lerpColors(base.sunC, WET.sunC, k);
  if (look.hemi) {
    look.hemi.intensity = L(base.hemi, base.hemi * WET.hemi, k);
    look.hemi.color.lerpColors(base.hc, WET.hc, k);
    look.hemi.groundColor.lerpColors(base.hg, WET.hg, k);
  }
  scene.environmentIntensity = L(base.env, base.env * WET.env, k);
  fog.color.lerpColors(base.fc, WET.fc, k);
  fog.near = L(base.near, base.near * WET.near, k);
  fog.far = L(base.far, base.far * WET.far, k);
  const u = look.skyU;
  if (u) {
    (u.turbidity as Uni).value = L(base.turb, WET.turb, k);
    if (u.cloudCoverage) (u.cloudCoverage as Uni).value = L(base.cover, WET.cover, k);
    if (u.cloudDensity) (u.cloudDensity as Uni).value = L(base.dens, WET.dens, k);
    (u.uSkyGain as Uni).value = L(base.gain, base.gain * WET.gain, k);
  }
  overcastU.value = k;
  if (look.disc) look.disc.color.copy(base.disc).multiplyScalar(1 - k);
  if (look.corona) look.corona.color.copy(base.corona).multiplyScalar(1 - k * 0.95);
  sunShafts.strength = L(base.shafts, base.shafts * WET.shafts, k);
  grade.uniforms.uSaturation.value = L(base.sat, WET.sat, k);
  if (look.ground) look.ground.roughness = L(base.rough, WET.rough, k);
}

/** Per frame, after updateCrypt (the crypt owns the lighting while the player is inside it). */
export function updateWeather(dt: number, cameraPos: THREE.Vector3, playerPos: THREE.Vector3) {
  if (!rainMesh) return;
  stepCycle(dt);
  const r = weather.rain;
  const indoors = inCrypt(playerPos.x, playerPos.z);
  ambience.rain = r;
  ambience.rainMuffled = indoors;
  if (indoors) {
    rainMesh.visible = false;
    grade.uniforms.uSaturation.value = base.sat; // the barrow looks the same whatever the sky is doing
    applied = -1; // crypt.ts restores the clear look on exit; re-apply ours then
    return;
  }
  applyLook(r);
  rainMesh.visible = r > 0.001;
  if (!rainMesh.visible) return;
  rainU.uOff.value.addScaledVector(VEL, dt);
  const o = rainU.uOff.value;
  o.set(o.x % BOX.x, o.y % BOX.y, o.z % BOX.z);
  rainU.uCam.value.copy(cameraPos);
  rainU.uRain.value = r;
  rainU.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / window.innerHeight;
}
