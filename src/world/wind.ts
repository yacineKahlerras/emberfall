import * as THREE from 'three';

/**
 * One wind for the whole world, and the cloud shadows that drift with it.
 *
 * - Wind: a direction that wanders slowly, a strength that breathes (and rises in rain), and gust fronts:
 *   broad bands that travel downwind across the map. Grass, flowers, bushes and canopies all read the
 *   same GLSL (WIND_GLSL), so a gust visibly rolls across a meadow and then through the trees.
 * - Cloud shadows: big soft noise shapes that scroll with the wind and dim the sun's direct light only
 *   (ambient and sky light stay), so shade reads as a passing cloud, not a colour change. It is patched
 *   into three's lighting chunk once, for every lit material. The uniform is shared by reference through
 *   ShaderLib (a plain {x,y,z,w} object survives three's uniform cloning), so no material needs touching.
 * - Benders: up to 6 actors (player, horse, nearest NPCs/enemies) that grass parts around.
 */

// ---------- wind state (CPU side, mirrored into the uniforms each frame) ----------
export const wind = {
  /** unit direction the wind blows towards (x, z) */
  dir: new THREE.Vector2(0.86, 0.5),
  /** 0..2: calm breeze ~0.5, rain squall ~1.3, windy-day gusts ~1.6, storm squalls ~2 */
  strength: 0.55,
  /** distance the gust fronts have travelled (world units) */
  travel: 0,
  /** sway clock: runs faster in strong wind */
  clock: 0,
};

/**
 * Weather inputs, written by weather.ts each frame: `windy` 0..1 (a windy day: stronger, gustier wind and
 * faster clouds), `storm` 0..1 (a thunderstorm's squalls on top of the rain).
 */
export const windWeather = { windy: 0, storm: 0 };

/** Cloud shadow uniform: xy = scroll offset, z = strength (0 = off). Plain object: shared through ShaderLib by reference. */
const cloudV = { x: 0, y: 0, z: 0, w: 0 };

export const windU = {
  uWind: { value: new THREE.Vector4(wind.dir.x, wind.dir.y, wind.strength, 0) },
  uWindT: { value: 0 },
  uBenders: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e4, 0, 0)) },
};

/** Wind sway shared by every swaying thing. p = world xz of the plant's root, ph = per-plant phase. */
export const WIND_GLSL = /* glsl */ `
  uniform vec4 uWind;   // xy: direction, z: strength, w: gust travel
  uniform float uWindT;
  // gust fronts: wavy bands ~120 m apart rolling downwind, broken up across the wind
  float windGust(vec2 p) {
    vec2 d = uWind.xy;
    float along = dot(p, d) - uWind.w;
    float across = dot(p, vec2(-d.y, d.x));
    float g = sin(along * 0.052 + sin(across * 0.031) * 1.7 + sin(across * 0.073 + 1.3) * 0.6) * 0.5 + 0.5;
    g *= 0.55 + 0.45 * sin(across * 0.017 + along * 0.009 + 2.0);
    return g * g * g;
  }
  // world-space xz offset per unit of bendiness
  vec2 windSway(vec2 p, float ph) {
    float g = windGust(p);
    float s = uWind.z;
    float t = uWindT;
    float osc = sin(t * 1.9 + ph + dot(p, vec2(0.21, 0.17))) * (0.35 + 0.9 * g);
    float osc2 = sin(t * 3.3 + ph * 1.7 + dot(p, vec2(-0.13, 0.29)));
    vec2 perp = vec2(-uWind.y, uWind.x);
    return uWind.xy * s * (0.3 + 1.25 * g + osc * 0.32) + perp * osc2 * 0.14 * s;
  }
`;

/** Plants lean away from the actors in uBenders. Returns a world xz push (0..~1 per bender) at root p, height y. */
export const BEND_GLSL = /* glsl */ `
  uniform vec4 uBenders[6]; // xyz feet, w radius
  vec2 bendAway(vec2 p, float y) {
    vec2 acc = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      vec4 b = uBenders[i];
      vec2 d = p - b.xz;
      float l = length(d);
      float k = (1.0 - smoothstep(b.w * 0.3, b.w, l)) * step(abs(y - b.y), 2.5);
      acc += d / max(l, 1e-3) * k;
    }
    return acc;
  }
`;

/**
 * Patch a lit material's vertex shader so it sways in the wind. The offset is added in world space right
 * after the instance transform, so every instance leans the same way whatever its own rotation.
 * mask: GLSL expression for how far this vertex may move (0 = rooted), in terms of the local `position`.
 * bend: also part around actors (flowers, small plants).
 */
export function addSway(sh: THREE.WebGLProgramParametersWithUniforms, mask: string, bend = false) {
  sh.uniforms.uWind = windU.uWind;
  sh.uniforms.uWindT = windU.uWindT;
  if (bend) sh.uniforms.uBenders = windU.uBenders;
  sh.vertexShader =
    WIND_GLSL +
    (bend ? BEND_GLSL : '') +
    sh.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
    vec4 mvPosition = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition;
      vec2 swayRoot = instanceMatrix[3].xz;
      float swayY = instanceMatrix[3].y;
    #else
      vec2 swayRoot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      float swayY = modelMatrix[3].y;
    #endif
    {
      float swayK = ${mask};
      vec2 off = windSway(swayRoot, swayRoot.x * 0.37 + swayRoot.y * 0.21) * swayK;
      ${bend ? 'off += bendAway(swayRoot, swayY) * swayK * 2.2;' : ''}
      mvPosition.xz += off;
      mvPosition.y -= dot(off, off) * 0.25;
    }
    mvPosition = modelViewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;`,
    );
}

// ---------- cloud shadows: patched into three's lighting once, for all lit materials ----------
const CLOUD_PARS = /* glsl */ `
  uniform vec4 uCloud;
  float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float cloudNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cloudHash(i), cloudHash(i + vec2(1, 0)), f.x), mix(cloudHash(i + vec2(0, 1)), cloudHash(i + vec2(1, 1)), f.x), f.y);
  }
  // direct sunlight let through by the clouds overhead, from a view-space position
  float cloudShade(vec3 viewPos) {
    if (uCloud.z <= 0.0) return 1.0;
    vec3 wp = cameraPosition + transpose(mat3(viewMatrix)) * viewPos;
    vec2 p = (wp.xz + uCloud.xy) * 0.0075;
    float n = cloudNoise(p) * 0.62 + cloudNoise(p * 2.13 + vec2(5.2, 1.3)) * 0.28 + cloudNoise(p * 5.1 + 9.7) * 0.1;
    return 1.0 - smoothstep(0.5, 0.74, n) * uCloud.z;
  }
`;
{
  const key = 'getDirectionalLightInfo( directionalLight, directLight );';
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(key) && !chunk.includes('cloudShade')) {
    THREE.ShaderChunk.lights_fragment_begin = chunk.replace(
      key,
      `${key}\n\t\tdirectLight.color *= cloudShade( geometryPosition );`,
    );
    THREE.ShaderChunk.lights_pars_begin += CLOUD_PARS;
    for (const id of ['standard', 'physical', 'lambert', 'phong', 'toon', 'shadow'] as const) {
      (THREE.ShaderLib[id].uniforms as Record<string, { value: unknown }>).uCloud = { value: cloudV };
    }
  }
}

/** For hand-written onBeforeCompile shaders that add their own uniforms: nothing extra needed, but exported for ShaderMaterials with lights. */
export const cloudUniform = { value: cloudV };

// ---------- per-frame ----------
const CLOUD_DIM = 0.42; // how much of the sun's direct light a cloud core blocks
const CLOUD_SPEED = 3.2; // m/s
let tt = 0;

/** Call once per frame. rain: 0..1 (weather.rain); indoors: no cloud shadows (the crypt). */
export function updateWind(dt: number, rain: number, indoors = false) {
  tt += dt;
  // the direction wanders slowly around a westerly (matches the rain slant and chimney smoke)
  const a = 0.52 + Math.sin(tt * 0.013) * 0.35 + Math.sin(tt * 0.031 + 1.7) * 0.15;
  wind.dir.set(Math.cos(a), Math.sin(a));
  // strength breathes over ~half a minute, and a shower brings a squall
  const breathe = 0.5 + 0.12 * Math.sin(tt * 0.21) + 0.08 * Math.sin(tt * 0.077 + 2.1);
  // windy days and storms: a stronger base and sharp gust bursts every few seconds
  const ww = windWeather.windy,
    ws = windWeather.storm;
  const burst =
    Math.max(0, Math.sin(tt * 0.83 + Math.sin(tt * 0.29) * 2.2)) ** 3 * 0.7 +
    Math.max(0, Math.sin(tt * 2.1 + Math.sin(tt * 0.53 + 1) * 1.5)) ** 4 * 0.3;
  wind.strength = Math.min(
    2,
    breathe * (1 + ww * 0.35) + rain * 0.75 + ww * (0.35 + 0.55 * burst) + ws * (0.15 + 0.4 * burst),
  );
  wind.travel += dt * (8 + wind.strength * 6);
  wind.clock += dt * (0.8 + wind.strength * 0.7);
  const u = windU.uWind.value;
  u.set(wind.dir.x, wind.dir.y, wind.strength, wind.travel);
  windU.uWindT.value = wind.clock;
  // cloud shadows scroll downwind; under the overcast of a shower the whole sky is cloud, so they fade
  const cs = CLOUD_SPEED * (1 + windWeather.windy * 2.2 + windWeather.storm * 1.2);
  cloudV.x -= wind.dir.x * cs * dt;
  cloudV.y -= wind.dir.y * cs * dt;
  cloudV.z = indoors || cloudV.w ? 0 : CLOUD_DIM * (1 - Math.min(1, rain * 1.5));
}

/** CPU mirror of windGust, for particles. */
export function gustAt(x: number, z: number) {
  const d = wind.dir;
  const along = x * d.x + z * d.y - wind.travel,
    across = -x * d.y + z * d.x;
  let g = Math.sin(along * 0.052 + Math.sin(across * 0.031) * 1.7 + Math.sin(across * 0.073 + 1.3) * 0.6) * 0.5 + 0.5;
  g *= 0.55 + 0.45 * Math.sin(across * 0.017 + along * 0.009 + 2);
  return g * g * g;
}

/** Set grass benders: xyz = feet, w = radius. Unused slots are parked far below the world. */
export function setBender(i: number, x: number, y: number, z: number, r: number) {
  windU.uBenders.value[i].set(x, y, z, r);
}
export function clearBender(i: number) {
  windU.uBenders.value[i].set(0, -1e4, 0, 0);
}

/** Toggle for A/B performance tests. */
export function setCloudShadows(on: boolean) {
  cloudV.w = on ? 0 : 1;
  if (!on) cloudV.z = 0;
}
