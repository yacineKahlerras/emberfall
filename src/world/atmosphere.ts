import * as THREE from 'three';
import {
  scene,
  sun,
  hemi,
  grade,
  sunShafts,
  bloom,
  renderer,
  skyU,
  envSky,
  bakeEnvironment,
  SUN_DIR,
  SKY_SUN_DIR,
  MOON_DIR,
  sunSprites,
  moonSprites,
  timeUniform,
  glowTexture,
} from '../core/engine';
import {
  CASTLE,
  FOREST_E,
  FOREST_S,
  FOREST_W,
  GRAVEYARD,
  LAKE,
  MARSH,
  PINES_W,
  RUINS,
  distCastle,
  heightAt,
} from './layout';
import { game } from '../game/state';
import { buildHorizon, horizonU } from './horizon';
import { groundFogU } from './groundfog';

/**
 * The one place that decides the light. Every frame the target look is composed as
 *   time of day  ->  region mood (haunted fen, dark pines)  ->  rain
 * and written once to the sun, sky, fog, ambient light, environment, grade, bloom, shafts and the
 * horizon. weather.ts feeds the rain amount in (and the rest of the weather through `atmosWeather`:
 * cloud cover, storm darkness, lightning flashes, morning ground fog, windy days); crypt.ts takes over while the player is underground
 * (we write nothing there, and the next frame outside re-applies everything).
 *
 * Time of day: `time` is solar time (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset). The clock runs at
 * different speeds through the day so most of the ~22 minute cycle is spent in the warm afternoon, sunset
 * and blue hour; the night (moonlit, cool, readable) and the morning go by quickly. A new game starts at
 * golden hour (sun at 21 degrees in the west), which is exactly the original look.
 */

// ---------- weather inputs (written by weather.ts each frame) ----------
export const atmosWeather = {
  /** 0..1 cloud cover without rain (cloudy spells; 1 = about half the rain overcast) */
  cloud: 0,
  /** 0..1 thunderstorm: a darker, heavier overcast on top of the rain */
  storm: 0,
  /** 0..~1.2 lightning flash, already scaled by the comfort setting */
  flash: 0,
  /** 0..1 morning ground fog */
  fog: 0,
  /** 0..1 windy day: fast clouds, crisp air */
  windy: 0,
};
const STORM = {
  sun: 0.3,
  hemi: 0.5,
  env: 0.45,
  sky: 0.42,
  fog: 0.5,
  exposure: 0.88,
  near: 0.7,
  far: 0.72,
  sat: 0.9,
  tint: new THREE.Color(0.95, 0.98, 1.04),
};
const FLASH_C = new THREE.Color(0.82, 0.88, 1.0);
const MIST_LIFT = new THREE.Color(1.0, 0.97, 0.92);
const tmpC3 = new THREE.Color();

// ---------- clock ----------
const PEAK_EL = 52; // degrees at noon
const AZ0 = 88.19; // sunrise azimuth, so that golden hour lands on the original 292 degrees
/** Solar time where the sun stands at 21 degrees in the afternoon: the signature golden hour. */
export const GOLDEN_HOUR = 0.25 + (Math.PI - Math.asin(21 / PEAK_EL)) / (Math.PI * 2);
// [start, end, real seconds]: the whole day is ~22 minutes
const PACE: [number, number, number][] = [
  [0.0, 0.22, 100], // late night
  [0.22, 0.32, 120], // dawn
  [0.32, 0.6, 180], // morning and midday
  [0.6, 0.72, 480], // afternoon into golden hour
  [0.72, 0.76, 180], // sunset
  [0.76, 0.8, 180], // blue hour
  [0.8, 1.0, 80], // early night
];
export const daylight = {
  time: GOLDEN_HOUR,
  /** Multiplier on the clock (debug). 0 freezes it. */
  speed: 1,
  /** Sun elevation in degrees (read only). */
  elevation: 21,
  /** 0 by day, 1 at full night (read only). */
  night: 0,
  /** Daylight level, 1 at golden hour, ~0.06 at night (read only: for effects that need dimming). */
  light: 1,
  /** Region mood weights, smoothed (read only). */
  haunt: 0,
  pines: 0,
};
export const timeOfDay = () => daylight.time;
/** Jump to a time of day (0..1, solar: 0.25 sunrise, 0.75 sunset). */
export function setTimeOfDay(t: number) {
  daylight.time = ((t % 1) + 1) % 1;
  bakedEl = -999; // re-bake the sky light now
}
export const atmosphereSave = () => +daylight.time.toFixed(4);
export function atmosphereLoad(t: unknown) {
  if (typeof t === 'number' && isFinite(t)) setTimeOfDay(t);
}

function rate(t: number) {
  for (const [a, b, s] of PACE) if (t >= a && t < b) return (b - a) / s;
  return 0.001;
}
function sunAngles(t: number) {
  const el = PEAK_EL * Math.sin((t - 0.25) * Math.PI * 2);
  const az = AZ0 - (t - 0.25) * 360;
  return [el, az];
}
const D = THREE.MathUtils.degToRad;
function dirFrom(out: THREE.Vector3, el: number, az: number) {
  return out.setFromSphericalCoords(1, D(90 - el), D(az));
}

// ---------- the look at each sun elevation ----------
const lin = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const hex = (h: number) => new THREE.Color(h);
interface Key {
  el: number;
  sunI: number;
  sunC: THREE.Color;
  hemiI: number;
  hemiS: THREE.Color;
  hemiG: THREE.Color;
  env: number;
  fog: THREE.Color;
  near: number;
  far: number;
  turb: number;
  ray: number;
  gain: number;
  sat: number;
  shafts: number;
  bloomS: number;
  bloomT: number;
  glow: number;
  zen: THREE.Color;
  hor: THREE.Color;
  aglow: THREE.Color;
  tint: THREE.Color;
  exposure: number;
  ranges: number;
}
const K = (k: Key) => k;
const BLACK = () => lin(0, 0, 0);
const ONE = () => lin(1, 1, 1);
const KEYS: Key[] = [
  K({
    el: -40,
    sunI: 0,
    sunC: hex(0xffc48a),
    hemiI: 0.7,
    hemiS: hex(0x5068a8),
    hemiG: hex(0x20263a),
    env: 0.12,
    fog: lin(0.03, 0.045, 0.085),
    near: 45,
    far: 300,
    turb: 4,
    ray: 1.2,
    gain: 0.62,
    sat: 0.84,
    shafts: 0.35,
    bloomS: 0.62,
    bloomT: 0.7,
    glow: 1.7,
    zen: lin(0.012, 0.022, 0.06),
    hor: lin(0.05, 0.075, 0.14),
    aglow: BLACK(),
    tint: lin(0.9, 0.97, 1.14),
    exposure: 1.0,
    ranges: 1,
  }),
  K({
    el: -12,
    sunI: 0,
    sunC: hex(0xffc48a),
    hemiI: 0.7,
    hemiS: hex(0x5068a8),
    hemiG: hex(0x20263a),
    env: 0.12,
    fog: lin(0.03, 0.045, 0.085),
    near: 45,
    far: 300,
    turb: 4,
    ray: 1.2,
    gain: 0.62,
    sat: 0.84,
    shafts: 0.35,
    bloomS: 0.62,
    bloomT: 0.7,
    glow: 1.7,
    zen: lin(0.012, 0.022, 0.06),
    hor: lin(0.05, 0.075, 0.14),
    aglow: BLACK(),
    tint: lin(0.9, 0.97, 1.14),
    exposure: 1.0,
    ranges: 1,
  }),
  // deep blue twilight: the sun 6-9 degrees down still lights the sky, so the fields keep a readable blue
  K({
    el: -8,
    sunI: 0,
    sunC: hex(0xffc48a),
    hemiI: 1.2,
    hemiS: hex(0x7890dc),
    hemiG: hex(0x2e3454),
    env: 0.32,
    fog: lin(0.05, 0.065, 0.13),
    near: 50,
    far: 310,
    turb: 5,
    ray: 1.9,
    gain: 0.62,
    sat: 0.9,
    shafts: 0.2,
    bloomS: 0.58,
    bloomT: 0.75,
    glow: 1.62,
    zen: lin(0.02, 0.035, 0.11),
    hor: lin(0.1, 0.11, 0.2),
    aglow: lin(0.12, 0.04, 0.03),
    tint: lin(0.9, 0.97, 1.14),
    exposure: 1.1,
    ranges: 1,
  }),
  K({
    el: -5,
    sunI: 0,
    sunC: hex(0xff6a2a),
    hemiI: 0.92,
    hemiS: hex(0x6a7cc4),
    hemiG: hex(0x2a2a3a),
    env: 0.28,
    fog: lin(0.07, 0.08, 0.15),
    near: 55,
    far: 320,
    turb: 6,
    ray: 2.6,
    gain: 0.62,
    sat: 0.94,
    shafts: 0,
    bloomS: 0.55,
    bloomT: 0.8,
    glow: 1.55,
    zen: lin(0.03, 0.05, 0.15),
    hor: lin(0.16, 0.15, 0.25),
    aglow: lin(0.3, 0.1, 0.05),
    tint: lin(0.95, 0.97, 1.08),
    exposure: 1.0,
    ranges: 1,
  }),
  K({
    el: -1,
    sunI: 0,
    sunC: hex(0xff5a1e),
    hemiI: 0.78,
    hemiS: hex(0x8c96d0),
    hemiG: hex(0x3a3038),
    env: 0.3,
    fog: lin(0.2, 0.13, 0.17),
    near: 70,
    far: 330,
    turb: 8,
    ray: 3.0,
    gain: 0.62,
    sat: 1.04,
    shafts: 0.5,
    bloomS: 0.46,
    bloomT: 0.9,
    glow: 1.3,
    zen: lin(0.02, 0.03, 0.09),
    hor: lin(0.12, 0.08, 0.1),
    aglow: lin(0.45, 0.16, 0.05),
    tint: lin(1, 0.98, 1.03),
    exposure: 0.96,
    ranges: 1,
  }),
  K({
    el: 3,
    sunI: 1.5,
    sunC: hex(0xff7a38),
    hemiI: 0.66,
    hemiS: hex(0x8c9cd8),
    hemiG: hex(0x4c382c),
    env: 0.42,
    fog: lin(0.6, 0.27, 0.18),
    near: 80,
    far: 340,
    turb: 8,
    ray: 2.9,
    gain: 0.62,
    sat: 1.14,
    shafts: 0.9,
    bloomS: 0.4,
    bloomT: 1.0,
    glow: 1.12,
    zen: BLACK(),
    hor: BLACK(),
    aglow: lin(0.1, 0.03, 0),
    tint: ONE(),
    exposure: 0.9,
    ranges: 1,
  }),
  K({
    el: 10,
    sunI: 2.6,
    sunC: hex(0xffac6a),
    hemiI: 0.75,
    hemiS: hex(0xa0bcf4),
    hemiG: hex(0x604830),
    env: 0.5,
    fog: lin(0.74, 0.38, 0.22),
    near: 85,
    far: 350,
    turb: 7.5,
    ray: 2.4,
    gain: 0.62,
    sat: 1.14,
    shafts: 0.85,
    bloomS: 0.38,
    bloomT: 1.0,
    glow: 1,
    zen: BLACK(),
    hor: BLACK(),
    aglow: BLACK(),
    tint: ONE(),
    exposure: 0.9,
    ranges: 1,
  }),
  // the original golden hour, exactly
  K({
    el: 21,
    sunI: 2.8,
    sunC: hex(0xffc48a),
    hemiI: 0.8,
    hemiS: hex(0xa8c8ff),
    hemiG: hex(0x6a5238),
    env: 0.55,
    fog: hex(0xe2b48c),
    near: 90,
    far: 360,
    turb: 7,
    ray: 2.2,
    gain: 0.62,
    sat: 1.12,
    shafts: 0.75,
    bloomS: 0.38,
    bloomT: 1.0,
    glow: 1,
    zen: BLACK(),
    hor: BLACK(),
    aglow: BLACK(),
    tint: ONE(),
    exposure: 0.9,
    ranges: 1,
  }),
  K({
    el: 36,
    sunI: 2.9,
    sunC: hex(0xffdcb0),
    hemiI: 0.85,
    hemiS: hex(0xaccfff),
    hemiG: hex(0x6c5a40),
    env: 0.58,
    fog: hex(0xd8c2a6),
    near: 95,
    far: 370,
    turb: 6,
    ray: 1.9,
    gain: 0.62,
    sat: 1.1,
    shafts: 0.6,
    bloomS: 0.36,
    bloomT: 1.0,
    glow: 1,
    zen: BLACK(),
    hor: BLACK(),
    aglow: BLACK(),
    tint: ONE(),
    exposure: 0.9,
    ranges: 1,
  }),
  K({
    el: 52,
    sunI: 3.0,
    sunC: hex(0xffeed6),
    hemiI: 0.9,
    hemiS: hex(0xb4d2ff),
    hemiG: hex(0x6e5c42),
    env: 0.6,
    fog: hex(0xc9cdcc),
    near: 100,
    far: 380,
    turb: 5,
    ray: 1.6,
    gain: 0.62,
    sat: 1.08,
    shafts: 0.5,
    bloomS: 0.34,
    bloomT: 1.0,
    glow: 1,
    zen: BLACK(),
    hor: BLACK(),
    aglow: BLACK(),
    tint: ONE(),
    exposure: 0.9,
    ranges: 1,
  }),
];
const cur: Key = {
  ...KEYS.find((k) => k.el === 21)!,
  sunC: new THREE.Color(),
  hemiS: new THREE.Color(),
  hemiG: new THREE.Color(),
  fog: new THREE.Color(),
  zen: new THREE.Color(),
  hor: new THREE.Color(),
  aglow: new THREE.Color(),
  tint: new THREE.Color(),
};
const NUMS = [
  'sunI',
  'hemiI',
  'env',
  'near',
  'far',
  'turb',
  'ray',
  'gain',
  'sat',
  'shafts',
  'bloomS',
  'bloomT',
  'glow',
  'exposure',
  'ranges',
] as const;
const COLS = ['sunC', 'hemiS', 'hemiG', 'fog', 'zen', 'hor', 'aglow', 'tint'] as const;
function sample(el: number) {
  let i = 0;
  while (i < KEYS.length - 2 && el > KEYS[i + 1].el) i++;
  const a = KEYS[i],
    b = KEYS[i + 1];
  const f = THREE.MathUtils.clamp((el - a.el) / (b.el - a.el), 0, 1);
  for (const k of NUMS) cur[k] = a[k] + (b[k] - a[k]) * f;
  for (const k of COLS) cur[k].lerpColors(a[k], b[k], f);
}

// ---------- region mood and rain targets ----------
const HAUNT = {
  sunC: hex(0xc2c8bc),
  hemiS: hex(0x8a9890),
  hemiG: hex(0x383a2e),
  fog: lin(0.5, 0.58, 0.53),
  sky: lin(0.42, 0.48, 0.45),
  shaftC: lin(0.78, 0.86, 0.82),
  tint: lin(0.95, 1.0, 0.97),
};
const PINE = { hemiS: hex(0x88a6c4), fog: lin(0.5, 0.6, 0.6), tint: lin(0.96, 0.99, 1.03) };
/**
 * Rain doesn't swap in a fixed grey: it pulls the current palette toward an overcast version of itself
 * (mostly desaturated, a touch cooler, a little darker), so a golden-hour shower stays faintly amber,
 * a dusk one blue-violet and a noon one silver.
 */
const WET = {
  sun: 0.3,
  hemi: 1.05,
  env: 0.75,
  near: 0.45,
  far: 0.6,
  turb: 10,
  cover: 0.85,
  dens: 0.85,
  gain: 0.7,
  shafts: 0.1,
  sat: 0.82,
  /** how much of each colour's own hue survives the overcast */
  keepSun: 0.55,
  keepHemi: 0.45,
  keepGround: 0.5,
  keepFog: 0.5,
  keepSky: 0.6,
  /** brightness of the overcast versions, relative to the clear-sky colour */
  litSun: 1.0,
  litHemi: 0.95,
  litGround: 0.85,
  litFog: 0.5,
  litSky: 0.72,
  cool: lin(0.97, 0.99, 1.04),
  tint: lin(0.97, 0.99, 1.03),
};
const RAIN_SKY_L = lum(lin(0.5, 0.53, 0.58));
/** An overcast version of a colour: mostly grey at the same luminance, slightly cool, scaled by `lit`. */
function overcastOf(out: THREE.Color, c: THREE.Color, keep: number, lit: number) {
  const l = lum(c);
  out.setRGB(l, l, l).lerp(c, keep).multiply(WET.cool);
  const l2 = lum(out);
  return l2 > 1e-6 ? out.multiplyScalar((l * lit) / l2) : out;
}
const MOON_C = hex(0x9fb6e8);
const GOLD_FOG_L = lum(hex(0xe2b48c));
const SHAFT_SUN = lin(1.0, 0.86, 0.62),
  SHAFT_MOON = lin(0.55, 0.68, 1.0);
const DISC = lin(2.6, 2.1, 1.5),
  DISC_RED = lin(2.6, 1.25, 0.55),
  CORONA = lin(0.55, 0.36, 0.2),
  CORONA_RED = lin(0.6, 0.22, 0.08);
function lum(c: THREE.Color) {
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
}
const sm = THREE.MathUtils.smoothstep;

/** Target mood weights at a spot: 1 deep in the haunted fen, fading out over ~45 m (no popping). */
function hauntAt(x: number, z: number) {
  const g = 1 - sm(Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z), GRAVEYARD.r + 4, GRAVEYARD.r + 50);
  const m = 1 - sm(Math.hypot(x - MARSH.x, z - MARSH.z), MARSH.r * 0.75, MARSH.r + 45);
  const c = (1 - sm(distCastle(x, z), CASTLE.half - 4, CASTLE.half + 36)) * 0.35;
  const r = (1 - sm(Math.hypot(x - RUINS.x, z - RUINS.z), RUINS.r, RUINS.r + 40)) * 0.45;
  return Math.max(g, m, c, r);
}
const pinesAt = (x: number, z: number) =>
  1 - sm(Math.hypot(x - PINES_W.x, z - PINES_W.z), PINES_W.r - 12, PINES_W.r + 32);

// ---------- night glow: windows, lamps, flames ----------
const glowMats = new Set<THREE.MeshBasicMaterial>();
// Other modules' shaders with baked-in daylight colours, found by their uniforms and driven from here:
// water (uSky/uHorizon reflections + uSunDir glints) and chimney smoke (uLit/uShade). Base = golden hour.
type ColU = { value: THREE.Color };
const waters: { sky: ColU; hor: ColU; dir: { value: THREE.Vector3 }; sky0: THREE.Color; hor0: THREE.Color }[] = [];
const smokes: { lit: ColU; shade: ColU; lit0: THREE.Color; shade0: THREE.Color }[] = [];
const mists: { c: ColU; c0: THREE.Color }[] = []; // the fen's mist sheets and banks (uColor + fog)
const sunDirUs: { value: THREE.Vector3 }[] = []; // lake glints (uLakeSun)
const seenMats = new Set<THREE.Material>();
function scanGlow() {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (!m || Array.isArray(m) || seenMats.has(m)) return;
    seenMats.add(m);
    const b = m as THREE.MeshBasicMaterial;
    if (
      b.isMeshBasicMaterial &&
      b.vertexColors &&
      b.toneMapped === false &&
      b.color.r === 1 &&
      b.color.g === 1 &&
      b.color.b === 1
    )
      glowMats.add(b);
    const u = (m as THREE.ShaderMaterial).uniforms;
    if (!u) return;
    if (u.uSky && u.uHorizon && u.uSunDir)
      waters.push({
        sky: u.uSky as ColU,
        hor: u.uHorizon as ColU,
        dir: u.uSunDir as { value: THREE.Vector3 },
        sky0: (u.uSky as ColU).value.clone(),
        hor0: (u.uHorizon as ColU).value.clone(),
      });
    if (u.uColor && u.fogColor && (m as THREE.ShaderMaterial).transparent && (u.uColor as ColU).value?.isColor)
      mists.push({ c: u.uColor as ColU, c0: (u.uColor as ColU).value.clone() });
    if (u.uLakeSun) sunDirUs.push(u.uLakeSun as { value: THREE.Vector3 });
    if (u.uLit && u.uShade)
      smokes.push({
        lit: u.uLit as ColU,
        shade: u.uShade as ColU,
        lit0: (u.uLit as ColU).value.clone(),
        shade0: (u.uShade as ColU).value.clone(),
      });
  });
}
const GOLD_SUN = hex(0xffc48a),
  GOLD_HEMI = hex(0xa8c8ff),
  GOLD_FOG = hex(0xe2b48c);

// ---------- fireflies at night: one point cloud over the woods, the lake shore and the fen ----------
const ffU = {
  uTime: timeUniform,
  uAmt: { value: 0 },
  uMap: { value: glowTexture },
  uScale: { value: window.innerHeight / 2 },
};
let fireflies: THREE.Points | null = null;
function buildFireflies() {
  const spots = [
    [FOREST_W, 110],
    [FOREST_E, 70],
    [FOREST_S, 50],
    [PINES_W, 50],
    [MARSH, 90],
    [LAKE, 40],
    [GRAVEYARD, 20],
  ] as const;
  const pos: number[] = [],
    seed: number[] = [];
  let s = 12345;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [p, n] of spots)
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2,
        d = Math.sqrt(rnd()) * p.r * 1.15;
      const x = p.x + Math.cos(a) * d,
        z = p.z + Math.sin(a) * d;
      pos.push(x, Math.max(heightAt(x, z), -0.4) + 0.5 + rnd() * 2.2, z);
      seed.push(rnd());
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: ffU,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale;
      attribute float aSeed;
      varying float vA;
      void main() {
        float s = aSeed, t = uTime;
        vec3 p = position + vec3(sin(t * 0.31 + s * 40.0) * 1.8 + sin(t * 0.9 + s * 9.0) * 0.4,
                                 sin(t * 0.47 + s * 23.0) * 0.6,
                                 cos(t * 0.27 + s * 31.0) * 1.8 + cos(t * 0.8 + s * 5.0) * 0.4);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        // slow blink: lit for a moment, dark for a while
        float blink = smoothstep(0.35, 0.95, sin(t * (0.7 + s * 0.9) + s * 60.0));
        vA = blink * smoothstep(1.5, 4.0, d) * (1.0 - smoothstep(55.0, 90.0, d));
        gl_PointSize = min(0.22 * uScale / max(d, 0.001), 14.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uAmt;
      varying float vA;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a * vA * uAmt;
        gl_FragColor = vec4(vec3(2.2, 2.4, 0.7) * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  fireflies = new THREE.Points(geo, mat);
  fireflies.frustumCulled = false;
  fireflies.visible = false;
  fireflies.renderOrder = 3;
  scene.add(fireflies);
  addEventListener('resize', () => {
    ffU.uScale.value = window.innerHeight / 2;
  });
}

// ---------- build ----------
type Uni<T = number> = { value: T };
let built = false;
export function buildAtmosphere() {
  if (built) return;
  built = true;
  scanGlow();
  buildFireflies();
  buildHorizon();
  // debug handle (also meant to be exposed on window.game.day from main.ts)
  (window as unknown as Record<string, unknown>).__day = { daylight, setTimeOfDay, GOLDEN_HOUR, bake: bakeEnvironment };
}

// ---------- per frame ----------
let bakedEl = 21;
let cloudClock = 0;
let scanT = 0,
  scans = 0;
const tmpC = new THREE.Color(),
  tmpC2 = new THREE.Color();
const envU = envSky.material.uniforms;

/**
 * Per frame, from updateWeather (after updateCrypt). `rain` 0..1; `indoors`: the crypt owns the light.
 */
export function updateAtmosphere(dt: number, playerPos: THREE.Vector3, rain: number, indoors: boolean) {
  // late-built glow pieces (detached props, interiors) are picked up a couple of times after start
  scanT += dt;
  if (scans < 3 && scanT > [3, 15, 45][scans]) {
    scans++;
    scanGlow();
  }

  if (game.mode !== 'start' && game.mode !== 'menu')
    daylight.time = (daylight.time + dt * rate(daylight.time) * daylight.speed) % 1;
  const [el, az] = sunAngles(daylight.time);
  daylight.elevation = el;
  sample(el);
  const night = 1 - sm(el, -9, -1.5);
  daylight.night = night;

  // mood weights ease toward the target so teleports and galloping never pop
  const ease = 1 - Math.exp(-dt * 0.9);
  daylight.haunt += (hauntAt(playerPos.x, playerPos.z) - daylight.haunt) * ease;
  daylight.pines += (pinesAt(playerPos.x, playerPos.z) - daylight.pines) * ease;
  const h = daylight.haunt,
    p = daylight.pines;
  const W = atmosWeather;
  const st = W.storm,
    fla = W.flash,
    mist = W.fog;
  // the sky closes in before the rain gets heavy; a cloudy spell is about half the overcast
  const k = 1 - (1 - rain) * (1 - rain) * (1 - 0.5 * W.cloud);
  const bright = THREE.MathUtils.clamp(lum(cur.fog) / GOLD_FOG_L, 0.06, 1);
  daylight.light = bright;

  // ---- sky and sun / moon positions (also when indoors: cheap, and the sky is ready on the way out)
  dirFrom(SKY_SUN_DIR, el, az);
  const mel = THREE.MathUtils.clamp(14 - el * 0.8, 14, 58);
  dirFrom(MOON_DIR, mel, az + 180 + 25);
  skyU.sunPosition.value.copy(SKY_SUN_DIR);
  // the cloud deck drifts faster on windy days and in a storm
  cloudClock += dt * (1 + 2.6 * W.windy + 1.4 * st);
  skyU.time.value = cloudClock;
  const overcast = 1 - (1 - 0.6 * h) * (1 - k);
  (skyU.uOvercast as Uni).value = overcast;
  // the cloud deck takes its colour from the current fog (the light of the hour), greyed down
  overcastOf(tmpC, cur.fog, WET.keepSky, 1);
  tmpC.multiplyScalar((RAIN_SKY_L * WET.litSky * Math.max(bright, 0.08)) / Math.max(lum(tmpC), 1e-4));
  tmpC.lerp(tmpC2.copy(HAUNT.sky).multiplyScalar(Math.max(bright, 0.08)), h * (1 - k * 0.5));
  tmpC.multiplyScalar(1 - st * (1 - STORM.sky)).add(tmpC3.copy(FLASH_C).multiplyScalar(fla * 0.9));
  (skyU.uOverCol as Uni<THREE.Color>).value.copy(tmpC);
  (skyU.turbidity as Uni).value = THREE.MathUtils.lerp(cur.turb + 3 * h, WET.turb, k);
  (skyU.rayleigh as Uni).value = cur.ray;
  (skyU.cloudCoverage as Uni).value = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.45, 0.7, h), WET.cover, k);
  (skyU.cloudDensity as Uni).value = THREE.MathUtils.lerp(0.5, WET.dens, k) + 0.1 * st;
  (skyU.uSkyGain as Uni).value = cur.gain * (1 - k * (1 - WET.gain));
  (skyU.uNight as Uni).value = 1;
  (skyU.uNightZen as Uni<THREE.Color>).value.copy(cur.zen);
  (skyU.uNightHor as Uni<THREE.Color>).value.copy(cur.hor);
  (skyU.uGlow as Uni<THREE.Color>).value.copy(cur.aglow).multiplyScalar(1 - overcast * 0.8);
  (skyU.uStars as Uni).value = night * (1 - overcast);

  if (indoors) {
    // the barrow looks the same whatever the sky is doing; crypt.ts has set sun/hemi/fog/env
    grade.uniforms.uSaturation.value = 1.12;
    (grade.uniforms.uTint.value as THREE.Color).setRGB(1, 1, 1);
    bloom.strength = 0.38;
    bloom.threshold = 1.0;
    renderer.toneMappingExposure = 0.9;
    for (const m of glowMats) m.color.setScalar(1);
    if (fireflies) fireflies.visible = false;
    groundFogU.fog.x = 0;
    return;
  }

  // ---- re-bake the sky's ambient light when the sun has moved enough
  // (deep night is static: the sky light hardly changes below -8 degrees)
  if (Math.abs(el - bakedEl) > (el < 30 ? 2 : 5) && !(el < -8 && bakedEl < -8)) {
    bakedEl = el;
    envU.sunPosition.value.copy(SKY_SUN_DIR);
    envU.turbidity.value = cur.turb;
    envU.rayleigh.value = cur.ray;
    (envU.uNight as Uni).value = 1;
    (envU.uNightZen as Uni<THREE.Color>).value.copy(cur.zen);
    (envU.uNightHor as Uni<THREE.Color>).value.copy(cur.hor);
    (envU.uGlow as Uni<THREE.Color>).value.copy(cur.aglow);
    bakeEnvironment();
  }

  // ---- key light: the sun, or the moon once the sun is well down
  const sunPart = cur.sunI * sm(el, -1.5, 2.0);
  const moonPart = 0.6 * (1 - sm(el, -7, -1.5));
  const useMoon = el < -1.5;
  SUN_DIR.copy(useMoon ? MOON_DIR : SKY_SUN_DIR);
  sun.color.copy(useMoon ? MOON_C : cur.sunC).lerp(HAUNT.sunC, 0.6 * h);
  sun.color.lerp(overcastOf(tmpC, sun.color, WET.keepSun, WET.litSun), k);
  sun.intensity =
    (useMoon ? moonPart : sunPart) *
    (1 - 0.5 * h) *
    (1 - 0.2 * p) *
    (1 - k * (1 - WET.sun)) *
    (1 - st * (1 - STORM.sun));

  // ---- ambient
  hemi.color
    .copy(cur.hemiS)
    .lerp(tmpC.copy(HAUNT.hemiS).multiplyScalar(Math.max(bright, 0.3)), 0.55 * h)
    .lerp(PINE.hemiS, 0.35 * p * bright);
  hemi.color.lerp(overcastOf(tmpC2, hemi.color, WET.keepHemi, WET.litHemi), k);
  hemi.groundColor.copy(cur.hemiG).lerp(tmpC.copy(HAUNT.hemiG).multiplyScalar(Math.max(bright, 0.4)), 0.5 * h);
  hemi.groundColor.lerp(overcastOf(tmpC2, hemi.groundColor, WET.keepGround, WET.litGround), k);
  hemi.intensity = cur.hemiI * (1 - 0.08 * h) * (1 - k * (1 - WET.hemi)) * (1 - st * (1 - STORM.hemi));
  scene.environmentIntensity = cur.env * (1 - 0.3 * h) * (1 - k * (1 - WET.env)) * (1 - st * (1 - STORM.env));
  // lightning: the whole sky lights up for an instant
  if (fla > 0.001) {
    hemi.color.lerp(FLASH_C, Math.min(1, fla * 0.8));
    hemi.intensity += fla * 2.2;
    scene.environmentIntensity += fla * 0.6;
  }

  // ---- fog: low, thick and grey-green in the fen; cooler under the pines; grey in the rain
  const fog = scene.fog as THREE.Fog;
  const fl = lum(cur.fog);
  fog.color
    .copy(cur.fog)
    .lerp(tmpC.copy(HAUNT.fog).multiplyScalar((fl * 0.85) / lum(HAUNT.fog)), 0.85 * h)
    .lerp(tmpC2.copy(PINE.fog).multiplyScalar(fl / lum(PINE.fog)), 0.45 * p);
  fog.color.lerp(overcastOf(tmpC, fog.color, WET.keepFog, WET.litFog), k);
  fog.color.multiplyScalar(1 - st * (1 - STORM.fog));
  // morning mist: the air goes milky and soft, a little brighter than the plain haze
  if (mist > 0.001) fog.color.lerp(tmpC.copy(fog.color).multiply(MIST_LIFT).multiplyScalar(1.25), mist * 0.6);
  if (fla > 0.001) fog.color.add(tmpC3.copy(FLASH_C).multiplyScalar(fla * 0.2 * Math.max(bright, 0.3)));
  let near = THREE.MathUtils.lerp(cur.near, 14, h),
    far = THREE.MathUtils.lerp(cur.far, 170, h);
  near = THREE.MathUtils.lerp(near, 50, p * 0.6);
  far = THREE.MathUtils.lerp(far, 290, p * 0.6);
  // windy days are crisp and clear; storms close in; mist shortens the view
  near *= (1 + 0.12 * W.windy) * (1 - st * (1 - STORM.near)) * (1 - 0.4 * mist);
  far *= (1 + 0.1 * W.windy) * (1 - st * (1 - STORM.far)) * (1 - 0.15 * mist);
  fog.near = near * (1 - k * (1 - WET.near));
  fog.far = far * (1 - k * (1 - WET.far));

  // ground fog pooling in the low ground: lit by the low sun, tinted by the sky
  const gf = groundFogU;
  gf.fog.x = mist > 0.001 ? mist * 0.03 : 0;
  gf.fog.y = -0.6;
  gf.fog.z = 1 / 3.4;
  gf.fog.w = 0.93 * Math.min(1, mist * 1.5);
  tmpC
    .copy(fog.color)
    .multiplyScalar(0.55)
    .add(tmpC3.copy(hemi.color).multiplyScalar(hemi.intensity * 0.22))
    .add(tmpC3.copy(sun.color).multiplyScalar(sun.intensity * 0.09));
  const gl = lum(tmpC);
  tmpC.lerp(tmpC3.setRGB(gl, gl, gl), 0.3); // mist is paler than the coloured haze
  gf.col.r = tmpC.r;
  gf.col.g = tmpC.g;
  gf.col.b = tmpC.b;
  gf.noise.x += dt * 0.006;
  gf.noise.y += dt * 0.0035;

  // ---- sun and moon discs
  const red = 1 - sm(el, 2, 16);
  const sunVis = sm(el, -2.5, 0.5) * (1 - overcast);
  sunSprites.disc.color.lerpColors(DISC, DISC_RED, red).multiplyScalar(sunVis);
  sunSprites.corona.color.lerpColors(CORONA, CORONA_RED, red).multiplyScalar(sm(el, -4, 0.5) * (1 - overcast * 0.95));
  const moonVis = (1 - sm(el, -8, 2)) * (1 - overcast * 0.85);
  moonSprites.disc.visible = moonSprites.halo.visible = moonVis > 0.01;
  (moonSprites.disc.material as THREE.SpriteMaterial).color.setRGB(1.15, 1.2, 1.35).multiplyScalar(moonVis);
  (moonSprites.halo.material as THREE.SpriteMaterial).color.setRGB(0.07, 0.09, 0.16).multiplyScalar(moonVis);

  // ---- post: shafts, grade, bloom, exposure
  sunShafts.strength =
    (useMoon ? 0.3 * night : cur.shafts) * (1 - 0.45 * h) * (1 - k * (1 - WET.shafts)) * (1 + 0.6 * mist) * (1 - st);
  sunShafts.color.copy(useMoon ? SHAFT_MOON : SHAFT_SUN).lerp(HAUNT.shaftC, 0.7 * h);
  const sat = THREE.MathUtils.lerp(THREE.MathUtils.lerp(cur.sat, 0.74, h), 1.0, p * 0.6);
  grade.uniforms.uSaturation.value =
    THREE.MathUtils.lerp(sat, sat * WET.sat, k) * (1 - st * (1 - STORM.sat)) * (1 - 0.08 * mist);
  (grade.uniforms.uTint.value as THREE.Color)
    .copy(cur.tint)
    .multiply(tmpC.setRGB(1, 1, 1).lerp(HAUNT.tint, h))
    .multiply(tmpC2.setRGB(1, 1, 1).lerp(PINE.tint, p))
    .multiply(tmpC.setRGB(1, 1, 1).lerp(WET.tint, k))
    .multiply(tmpC2.setRGB(1, 1, 1).lerp(STORM.tint, st));
  bloom.strength = cur.bloomS;
  bloom.threshold = cur.bloomT;
  renderer.toneMappingExposure = cur.exposure * (1 - st * (1 - STORM.exposure));

  // ---- lit windows, lamps and flames read stronger as the light goes (and under rain clouds)
  const glow = cur.glow + 0.15 * k * bright + 0.1 * h;
  for (const m of glowMats) m.color.setScalar(glow);

  // ---- water reflections and smoke follow the light (exactly their own colours at golden hour)
  const fogT = tmpC.setRGB(fog.color.r / GOLD_FOG.r, fog.color.g / GOLD_FOG.g, fog.color.b / GOLD_FOG.b);
  const hemiK = hemi.intensity / 0.8;
  const hemiT = tmpC2.setRGB(
    (hemi.color.r / GOLD_HEMI.r) * hemiK,
    (hemi.color.g / GOLD_HEMI.g) * hemiK,
    (hemi.color.b / GOLD_HEMI.b) * hemiK,
  );
  for (const w of waters) {
    w.hor.value.copy(w.hor0).multiply(fogT);
    w.sky.value.copy(w.sky0).multiply(hemiT);
    w.dir.value.copy(SUN_DIR);
  }
  for (const d of sunDirUs) d.value.copy(SUN_DIR);
  for (const mi of mists) mi.c.value.copy(mi.c0).multiply(hemiT);
  const sunK = sun.intensity / 2.8;
  for (const sm2 of smokes) {
    const l = sm2.lit.value,
      l0 = sm2.lit0,
      c = sun.color,
      amb = 1 - Math.min(1, sunK);
    l.setRGB(
      ((l0.r * c.r) / GOLD_SUN.r) * sunK,
      ((l0.g * c.g) / GOLD_SUN.g) * sunK,
      ((l0.b * c.b) / GOLD_SUN.b) * sunK,
    );
    l.add(tmpC.copy(sm2.shade0).multiply(hemiT).multiplyScalar(amb));
    sm2.shade.value.copy(sm2.shade0).multiply(hemiT);
  }

  // ---- fireflies
  const ff = night * (1 - k);
  ffU.uAmt.value = ff;
  if (fireflies) fireflies.visible = ff > 0.01;

  // ---- distant ranges: aerial perspective toward the current horizon colour
  horizonU.uHaze.value.copy(fog.color);
  horizonU.uHazeMul.value = THREE.MathUtils.clamp(1 + (360 / Math.max(fog.far, 1) - 1) * 0.6, 1, 1.45) * cur.ranges;
  horizonU.uLightDir.value.copy(SUN_DIR);
  horizonU.uLightC.value.copy(sun.color).multiplyScalar(sun.intensity * 0.35);
  horizonU.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.45);
}
