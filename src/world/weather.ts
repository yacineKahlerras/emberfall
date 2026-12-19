import * as THREE from 'three';
import { scene, camera } from '../core/engine';
import { buildAtmosphere, updateAtmosphere, daylight, atmosWeather, setTimeOfDay } from './atmosphere';
import { ambience, sfx } from '../core/audio';
import { inCrypt } from './layout';
import { game } from '../game/state';
import { windWeather } from './wind';
import { lightning, strike, updateLightning } from './lightning';
import { buildRainbow, updateRainbow } from './rainbow';
import { buildWindblown, updateWindblown } from './windblown';
import './groundfog'; // patches three's fog chunks (must load before the first material compiles)

/**
 * The weather: a gentle state machine, so no two days look alike.
 *
 *   clear (3-6.5 min) -> cloudy | windy | clear
 *   cloudy (1.5-3 min) -> rain | clear | windy
 *   rain (1.2-2.5 min) -> storm | clearing
 *   storm (1.2-2.2 min) -> rain | clearing
 *   clearing (50-80 s, often a rainbow when the sun is low) -> clear | windy
 *   windy (2.5-4.5 min) -> clear | cloudy
 *
 * Each state has targets for cloud cover, rain, storm and wind; entering a state eases every value from
 * where it is to its target over 30-90 s. Independently, some mornings (more likely after rain, never in
 * wind or rain) start with ground fog that pools in the low ground at dawn and burns off by mid-morning.
 *
 * Everything is composed with the time of day and region mood in atmosphere.ts (rain = 0, cloud = 0 is
 * exactly the clear look). Inside the crypt nothing outdoors is written: crypt.ts owns the lighting there.
 */
export type WxState = 'clear' | 'cloudy' | 'rain' | 'storm' | 'clearing' | 'windy';
export const weather = {
  /** 0..1 rain (read by life.ts, the ambience, the rain streaks and the wet ground) */
  rain: 0,
  /** 0..1 cloud cover without rain */
  cloud: 0,
  /** 0..1 thunderstorm */
  storm: 0,
  /** 0..1 windy day (hook for the ambience wind bed) */
  windy: 0,
  /** 0..1 morning ground fog */
  fog: 0,
  /** 0..1 rainbow */
  rainbow: 0,
  /** 0..1 how wet the ground still is (dries over a couple of minutes after rain) */
  wet: 0,
  /** current state, and seconds in it / planned length (read only) */
  state: 'clear' as WxState,
  t: 0,
  dur: 300,
  /** true while forceWeather holds a state */
  held: false,
};

// ---------- the schedule ----------
interface Target {
  cloud: number;
  rain: number;
  storm: number;
  windy: number;
}
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const ease = (x: number) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};
const DUR: Record<WxState, [number, number]> = {
  clear: [180, 390],
  cloudy: [90, 180],
  rain: [70, 150],
  storm: [70, 130],
  clearing: [50, 80],
  windy: [150, 270],
};
/** how long the change into each state takes */
const TRANS: Record<WxState, [number, number]> = {
  clear: [45, 90],
  cloudy: [40, 80],
  rain: [30, 50],
  storm: [30, 45],
  clearing: [40, 70],
  windy: [30, 60],
};
const NEXT: Record<WxState, [WxState, number][]> = {
  clear: [
    ['cloudy', 0.4],
    ['windy', 0.28],
    ['clear', 0.32],
  ],
  cloudy: [
    ['rain', 0.5],
    ['clear', 0.3],
    ['windy', 0.2],
  ],
  rain: [
    ['storm', 0.35],
    ['clearing', 0.65],
  ],
  storm: [
    ['rain', 0.3],
    ['clearing', 0.7],
  ],
  clearing: [
    ['clear', 0.8],
    ['windy', 0.2],
  ],
  windy: [
    ['clear', 0.55],
    ['cloudy', 0.45],
  ],
};
function targetOf(s: WxState, out: Target) {
  switch (s) {
    case 'clear':
      return Object.assign(out, { cloud: 0, rain: 0, storm: 0, windy: 0 });
    case 'cloudy':
      return Object.assign(out, { cloud: rand(0.7, 1), rain: 0, storm: 0, windy: 0.15 });
    case 'rain':
      return Object.assign(out, { cloud: 1, rain: rand(0.55, 0.85), storm: 0, windy: 0.2 });
    case 'storm':
      return Object.assign(out, { cloud: 1, rain: 1, storm: 1, windy: 0.45 });
    case 'clearing':
      return Object.assign(out, { cloud: 0.35, rain: 0, storm: 0, windy: 0.1 });
    case 'windy':
      return Object.assign(out, { cloud: rand(0.1, 0.45), rain: 0, storm: 0, windy: rand(0.8, 1) });
  }
}
const from: Target = { cloud: 0, rain: 0, storm: 0, windy: 0 };
const to: Target = { cloud: 0, rain: 0, storm: 0, windy: 0 };
let trans = 60;
let rainbowArmed = false;
let sinceRain = 1e9; // seconds since it last rained
let fogDay = false,
  fogForced = false;
let lastTime = daylight.time;

function enter(s: WxState, fade = rand(...TRANS[s])) {
  const prev = weather.state;
  from.cloud = weather.cloud;
  from.rain = weather.rain;
  from.storm = weather.storm;
  from.windy = weather.windy;
  targetOf(s, to);
  weather.state = s;
  weather.t = 0;
  weather.dur = rand(...DUR[s]);
  trans = Math.max(0.001, fade);
  if (s === 'clearing' && (prev === 'rain' || prev === 'storm')) rainbowArmed = Math.random() < 0.8;
  if (s !== 'clearing' && s !== 'clear') rainbowArmed = false;
}
function pickNext(s: WxState): WxState {
  let r = Math.random();
  for (const [n, p] of NEXT[s]) {
    if ((r -= p) <= 0) return n;
  }
  return NEXT[s][0][0];
}

function stepCycle(dt: number) {
  weather.t += dt;
  if (!weather.held && weather.t >= weather.dur) enter(pickNext(weather.state));
  const e = ease(weather.t / trans);
  weather.cloud = from.cloud + (to.cloud - from.cloud) * e;
  weather.storm = from.storm + (to.storm - from.storm) * e;
  weather.windy = from.windy + (to.windy - from.windy) * e;
  let r = to.rain;
  // a shower breathes a little: heavier and lighter spells
  if (weather.state === 'rain') r *= 0.88 + 0.12 * Math.sin(weather.t * 0.21) * Math.sin(weather.t * 0.067 + 1);
  weather.rain = from.rain + (r - from.rain) * e;
  if (weather.rain > 0.1) sinceRain = 0;
  else sinceRain += dt;
  // the ground dries slowly after the rain stops
  weather.wet = Math.max(weather.rain, weather.wet - dt / 150);
}

/** Fog mornings: decided once a day before dawn, shaped by the hour, thinned by wind and rain. */
function stepFog(dt: number) {
  const t = daylight.time;
  // roll for the coming morning when the clock passes 0.14 (pre-dawn)
  if (lastTime < 0.14 && t >= 0.14) {
    fogDay = !fogForced && weather.rain < 0.1 && weather.windy < 0.5 && Math.random() < (sinceRain < 900 ? 0.65 : 0.3);
  }
  if (t > 0.45) {
    fogDay = false;
    fogForced = false;
  }
  lastTime = t;
  // the morning's shape: thickens before sunrise, holds through dawn, burns off as the sun climbs
  const shape = THREE.MathUtils.smoothstep(t, 0.16, 0.23) * (1 - THREE.MathUtils.smoothstep(t, 0.3, 0.37));
  const target = (fogDay || fogForced ? 1 : 0) * shape * (1 - weather.windy) * (1 - weather.rain * 0.7);
  weather.fog += (target - weather.fog) * (1 - Math.exp(-dt / 6));
  if (weather.fog < 1e-4) weather.fog = 0;
}

/** Rainbow: after a shower, with the sun low (2-40 degrees), while the last rain is still falling or just past. */
function stepRainbow(dt: number) {
  const el = daylight.elevation;
  const sunOk = THREE.MathUtils.smoothstep(el, 1.5, 5) * (1 - THREE.MathUtils.smoothstep(el, 34, 41));
  const window_ = weather.state === 'clearing' || (weather.state === 'clear' && weather.t < 40);
  const target =
    rainbowArmed && window_
      ? sunOk * (1 - THREE.MathUtils.smoothstep(weather.rain, 0.25, 0.5)) * (1 - weather.cloud * 0.6)
      : 0;
  const forced = rbForce > 0 ? sunOk : 0;
  if (rbForce > 0) rbForce -= dt;
  weather.rainbow += (Math.max(target, forced) - weather.rainbow) * (1 - Math.exp(-dt / 5));
  if (weather.rainbow < 1e-4) weather.rainbow = 0;
}
let rbForce = 0;

// ---------- lightning ----------
let nextStrike = 8;
function stepStorm(dt: number, playerPos: THREE.Vector3, indoors: boolean) {
  if (weather.storm > 0.6 && !indoors) {
    nextStrike -= dt * weather.storm;
    if (nextStrike <= 0) {
      strike(playerPos);
      nextStrike = rand(5, 16) * (Math.random() < 0.2 ? 0.25 : 1); // sometimes two in quick succession
    }
  }
  updateLightning(dt);
}
// thunder: the audio module's own sfx.thunder if it has one (distance m, loudness 0..1)
lightning.onThunder ??= (distance, loudness) => {
  const fn = (sfx as unknown as Record<string, unknown>).thunder;
  if (typeof fn === 'function') (fn as (d: number, k: number) => void).call(sfx, distance, loudness);
};

/**
 * Testing / debug:
 *   forceWeather('storm' | 'rain' | 'cloudy' | 'windy' | 'clearing' | 'clear', fade = 3)  hold a state
 *   forceWeather('fog')        a fog morning now (jumps the clock to dawn if it is not morning)
 *   forceWeather('rainbow')    a rainbow for 90 s (needs the sun 2-40 degrees up: try setTime(0.66))
 *   forceWeather('lightning')  one strike now (with a bolt)
 *   forceWeather(k, fade)      legacy: hold plain rain at k (0..1)
 *   forceWeather(null)         hand control back to the schedule
 */
export function forceWeather(k: number | null | WxState | 'fog' | 'rainbow' | 'lightning', fade = 3) {
  if (k === null) {
    weather.held = false;
    weather.dur = weather.t + rand(20, 40);
    return;
  }
  if (k === 'fog') {
    fogForced = true;
    const t = daylight.time;
    if (t < 0.2 || t > 0.31) setTimeOfDay(0.262);
    lastTime = daylight.time;
    weather.fog = Math.max(weather.fog, fade <= 0 ? 1 : 0);
    return;
  }
  if (k === 'rainbow') {
    rbForce = 90;
    return;
  }
  if (k === 'lightning') {
    strike(lastPlayer, true, true);
    return;
  }
  weather.held = true;
  if (typeof k === 'number') {
    enter('rain', fade);
    to.rain = Math.min(1, Math.max(0, k));
    to.cloud = to.rain > 0 ? 1 : 0;
    to.windy = 0.2 * to.rain;
    if (fade <= 0) weather.t = 1e-3;
    weather.state = to.rain > 0 ? 'rain' : 'clear';
    return;
  }
  enter(k, fade);
}
const lastPlayer = new THREE.Vector3();

/** Save: a compact snapshot (state, time in it, current values, fog morning). */
export function weatherSave() {
  const r = (x: number) => +x.toFixed(3);
  return {
    s: weather.state,
    t: Math.round(weather.t),
    d: Math.round(weather.dur),
    c: r(weather.cloud),
    r: r(weather.rain),
    st: r(weather.storm),
    w: r(weather.windy),
    f: fogDay ? 1 : 0,
  };
}
export function weatherLoad(d: unknown) {
  if (!d || typeof d !== 'object') return;
  const o = d as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number, def: number) =>
    typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
  const s = o.s as WxState;
  if (!(s in DUR)) return;
  weather.cloud = num(o.c, 0, 1, 0);
  weather.rain = num(o.r, 0, 1, 0);
  weather.storm = num(o.st, 0, 1, 0);
  weather.windy = num(o.w, 0, 1, 0);
  weather.wet = weather.rain;
  enter(s);
  // already settled into the saved state: no fade back in
  from.cloud = to.cloud = weather.cloud;
  from.rain = to.rain = weather.rain;
  from.storm = to.storm = weather.storm;
  from.windy = to.windy = weather.windy;
  weather.t = num(o.t, 0, 1e4, 0);
  weather.dur = num(o.d, 10, 1e4, weather.dur);
  fogDay = o.f === 1;
  weather.held = false;
}

// ---------- rain streaks: one draw call, all motion in the vertex shader ----------
const DROPS = 9000;
const BOX = new THREE.Vector3(36, 22, 36);
const VEL = new THREE.Vector3(1.6, -11, 0.7); // falling, slanted by a westerly breeze
const vel = VEL.clone();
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
  const pos = new Float32Array(DROPS * 4 * 3),
    corner = new Float32Array(DROPS * 4 * 2),
    rnd = new Float32Array(DROPS * 4);
  const idx = new Uint32Array(DROPS * 6);
  for (let i = 0; i < DROPS; i++) {
    const sx = Math.random(),
      sy = Math.random(),
      sz = Math.random(),
      r = Math.random();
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
        // a storm puts out the last ~22% of the drops (uRain runs to 1.28)
        float keep = aRand * 1.28 < uRain ? 1.0 : 0.0;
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
// Sun, sky, fog, ambient, grade and shafts are composed in atmosphere.ts (time of day -> region mood -> weather);
// the weather feeds it, wets the ground, and draws the rain, lightning, rainbow and wind-blown leaves itself.
let ground: THREE.MeshStandardMaterial | null = null;
let baseRough = 0;
const WET_ROUGH = 0.72;

export function buildWeather() {
  // the terrain: vertex-coloured, very rough standard material
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (
      !ground &&
      m &&
      (m as THREE.MeshStandardMaterial).isMeshStandardMaterial &&
      m.vertexColors &&
      m.roughness === 0.95
    )
      ground = m;
  });
  baseRough = ground?.roughness ?? 0;
  buildRain();
  buildRainbow();
  buildWindblown();
  buildAtmosphere();
  enter('clear', 0.001);
  weather.dur = rand(150, 300); // the first change comes a little sooner
  (window as unknown as Record<string, unknown>).__wx = { weather, forceWeather, lightning, weatherSave, weatherLoad };
}

/** Per frame, after updateCrypt (the crypt owns the lighting while the player is inside it). */
export function updateWeather(dt: number, cameraPos: THREE.Vector3, playerPos: THREE.Vector3) {
  if (!rainMesh) return;
  lastPlayer.copy(playerPos);
  if (game.mode !== 'start') stepCycle(dt);
  stepFog(dt);
  stepRainbow(dt);
  const indoors = inCrypt(playerPos.x, playerPos.z);
  stepStorm(dt, playerPos, indoors);
  const r = weather.rain;
  // with a synced thunder hook in the audio, keep the ambience's own random thunder (rain > 0.85) quiet
  const synced = typeof (sfx as unknown as Record<string, unknown>).thunder === 'function';
  ambience.rain = synced ? Math.min(r, 0.84) : r;
  ambience.rainMuffled = indoors;
  windWeather.windy = weather.windy;
  windWeather.storm = weather.storm;
  atmosWeather.cloud = weather.cloud;
  atmosWeather.storm = weather.storm;
  atmosWeather.windy = weather.windy;
  atmosWeather.fog = weather.fog;
  atmosWeather.flash = lightning.flash;
  updateAtmosphere(dt, playerPos, r, indoors);
  updateRainbow(indoors ? 0 : weather.rainbow, cameraPos);
  updateWindblown(dt, Math.max(weather.windy * 1.1 - 0.1, weather.storm * 0.5), cameraPos, indoors);
  if (indoors) {
    rainMesh.visible = false;
    return;
  }
  const w = weather.wet;
  if (ground) ground.roughness = THREE.MathUtils.lerp(baseRough, WET_ROUGH, 1 - (1 - w) * (1 - w));
  rainMesh.visible = r > 0.001;
  if (!rainMesh.visible) return;
  // storms drive the rain harder and more slanted
  const s = weather.storm;
  vel.set(VEL.x * (1 + 1.6 * s), VEL.y * (1 + 0.35 * s), VEL.z * (1 + 1.6 * s));
  rainU.uDir.value.copy(vel).normalize();
  rainU.uOff.value.addScaledVector(vel, dt);
  const o = rainU.uOff.value;
  o.set(o.x % BOX.x, o.y % BOX.y, o.z % BOX.z);
  rainU.uCam.value.copy(cameraPos);
  rainU.uRain.value = r * (1 + 0.28 * s);
  rainU.uColor.value
    .setRGB(0.85, 0.89, 0.95)
    .multiplyScalar((0.4 + 0.6 * daylight.light) * (1 + lightning.flash * 1.5)); // dimmer streaks at night
  rainU.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / window.innerHeight;
}
