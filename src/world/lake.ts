import * as THREE from 'three';
import { scene, SUN_DIR, timeUniform } from '../core/engine';
import { sfx } from '../core/audio';
import { fx } from '../game/fx';
import { LAKE, MARSH_WATER, WORLD_SIZE } from './layout';
import { windU, WIND_GLSL } from './wind';

/**
 * Mirrormere's water. A standard material (so it keeps the sky reflection, sun highlight, shadows and fog)
 * with a patched surface:
 * - wind ripples: small waves running downwind, stronger in a gust, in the normal only (cheap, no vertices)
 * - depth from the baked ground map: clear sandy shallows, deep blue middle
 * - foam: a lacy line hugging the shore and soft bands lapping in towards it
 * - sparkle: sun glitter where the ripples tilt towards the sun
 * - rain: expanding rings all over the surface while it rains
 * - fish: now and then one leaps out of the deep water, with a splash and a spreading ring
 */
const WATER_Y = MARSH_WATER;
const JUMPS = 4;
const lakeU = {
  uLakeGround: { value: null as THREE.Texture | null },
  uLakeSize: { value: WORLD_SIZE },
  uLakeY: { value: WATER_Y },
  uLakeRain: { value: 0 },
  uLakeSun: { value: SUN_DIR },
  // xy = where, z = start time, w = size
  uJumps: { value: Array.from({ length: JUMPS }, () => new THREE.Vector4(0, 0, -100, 1)) },
};

export function lakeGround(tex: THREE.Texture) {
  lakeU.uLakeGround.value = tex;
}

let fish: THREE.Mesh | null = null;

export function buildLake() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3f8fb0,
    roughness: 0.07,
    metalness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lakeU, { uTime: timeUniform, uWind: windU.uWind, uWindT: windU.uWindT });
    sh.vertexShader =
      'varying vec3 vLakeW;\n' +
      sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
      vLakeW = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    sh.fragmentShader =
      /* glsl */ `
      varying vec3 vLakeW;
      uniform sampler2D uLakeGround;
      uniform float uLakeSize, uLakeY, uLakeRain, uTime;
      uniform vec3 uLakeSun;
      uniform vec4 uJumps[${JUMPS}];
      ${WIND_GLSL}
      float lh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ln(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y);
      }
      // rain: every 0.8 m cell drops a ring now and then
      float rainRings(vec2 p) {
        if (uLakeRain < 0.01) return 0.0;
        float h = 0.0;
        for (int k = 0; k < 2; k++) {
          vec2 q = p * 1.25 + float(k) * 17.3;
          vec2 c = floor(q);
          vec2 f = fract(q) - 0.5;
          float r0 = lh(c), r1 = lh(c + 31.7);
          float ph = fract(uTime * (0.9 + r1 * 0.5) + r0);
          vec2 o = (vec2(r0, r1) - 0.5) * 0.5;
          float d = length(f - o);
          float r = ph * 0.45;
          float on = step(r1, uLakeRain * 0.85);
          h += sin(clamp((d - r) * 40.0, -3.14, 3.14)) * (1.0 - ph) * (1.0 - smoothstep(0.0, 0.12, abs(d - r))) * on;
        }
        return h * 0.012;
      }
      float surf(vec2 p) {
        float s = uWind.z, g = windGust(p);
        vec2 d = uWind.xy, e = vec2(-d.y, d.x);
        float t = uWindT * 2.2;
        float h = 0.0;
        h += sin(dot(p, d) * 2.3 - t * 2.4 + ln(p * 0.4) * 4.0) * 0.010;
        h += sin(dot(p, d * 0.8 + e * 0.6) * 3.7 - t * 3.1) * 0.006;
        h += (ln(p * 1.7 + d * t * 0.6) - 0.5) * 0.018;
        h *= 0.45 + s * 0.9 + g * 1.2;
        h += rainRings(p);
        // rings spreading from leaping fish
        for (int i = 0; i < ${JUMPS}; i++) {
          vec4 j = uJumps[i];
          float age = uTime - j.z;
          if (age < 0.0 || age > 3.5) continue;
          float dd = length(p - j.xy);
          float r = age * 1.4 * j.w;
          h += sin((dd - r) * 9.0) * exp(-abs(dd - r) * 3.0) * (1.0 - age / 3.5) * 0.03 * j.w;
        }
        return h;
      }
      ` +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
        vec2 lp = vLakeW.xz;
        float ground = texture2D(uLakeGround, lp / uLakeSize + 0.5).r;
        float depth = max(0.0, uLakeY - ground);
        // clear, sandy-green shallows, deep blue in the middle
        vec3 shallow = vec3(0.36, 0.62, 0.55);
        vec3 deep = vec3(0.1, 0.33, 0.48);
        diffuseColor.rgb = mix(shallow, deep, smoothstep(0.0, 2.2, depth));
        diffuseColor.a = mix(0.45, 0.9, smoothstep(0.0, 1.4, depth));
        // shore foam: a lacy edge line, plus soft bands lapping in towards the beach
        float fn = ln(lp * 2.2 + uTime * vec2(0.3, -0.2)) * 0.6 + ln(lp * 6.0 - uTime * 0.5) * 0.4;
        float edge = 1.0 - smoothstep(0.02, 0.16 + fn * 0.1, depth);
        float lap = sin(depth * 22.0 + uTime * 1.5 + fn * 2.5) * 0.5 + 0.5;
        float bands = smoothstep(0.72, 0.95, lap) * (1.0 - smoothstep(0.08, 0.55, depth)) * smoothstep(0.35, 0.65, fn);
        float foam = clamp(max(edge * smoothstep(0.3, 0.6, fn + 0.2), bands * 0.8), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 0.95), foam * 0.9);
        diffuseColor.a = mix(diffuseColor.a, 0.95, foam);
        // fade the very edge into the beach
        diffuseColor.a *= smoothstep(0.0, 0.03, depth + 0.012);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
        // foam is matte, not mirror
        roughnessFactor = mix(roughnessFactor, 0.85, foam);
        metalnessFactor *= 1.0 - foam;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
        {
          float e = 0.05;
          float h0 = surf(lp);
          vec3 nW = normalize(vec3(-(surf(lp + vec2(e, 0.0)) - h0) / e, 1.0, -(surf(lp + vec2(0.0, e)) - h0) / e));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `#include <emissivemap_fragment>
        {
          // sun glitter: tiny facets that catch the low sun and wink in and out
          vec3 nW2 = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 V = normalize(cameraPosition - vLakeW);
          vec3 R = reflect(-V, nW2);
          float facing = pow(max(dot(R, uLakeSun), 0.0), 40.0);
          vec2 cell = floor(lp * 14.0);
          float tw = lh(cell + floor(uTime * 6.0 + lh(cell) * 6.0));
          float glit = smoothstep(0.95, 1.0, tw) * facing;
          totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * glit * 3.0 * (1.0 - foam) * (1.0 - min(1.0, uLakeRain * 1.6)) * cloudShade(-vViewPosition);
        }`,
        );
  };
  mat.customProgramCacheKey = () => 'mirrormere';
  const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 3, 64), mat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, WATER_Y, LAKE.z);
  water.receiveShadow = true;
  scene.add(water);

  // one fish, reused for every leap
  const body = new THREE.SphereGeometry(0.12, 8, 6).scale(0.6, 0.7, 1.8);
  const tail = new THREE.ConeGeometry(0.1, 0.16, 4)
    .rotateX(-Math.PI / 2)
    .scale(0.25, 1, 1)
    .translate(0, 0, -0.27);
  const g = new THREE.BufferGeometry();
  const merged = [body, tail].map((x) => x.toNonIndexed());
  const pos = new Float32Array(merged.reduce((n, x) => n + x.attributes.position.array.length, 0));
  let o = 0;
  for (const x of merged) {
    pos.set(x.attributes.position.array as Float32Array, o);
    o += x.attributes.position.array.length;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  fish = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x8a9aa0, roughness: 0.3, metalness: 0.6 }));
  fish.visible = false;
  scene.add(fish);
}

// ---------- leaping fish ----------
let nextJump = 6,
  jumpIdx = 0;
const leap = { on: false, t: 0, x: 0, z: 0, dx: 0, dz: 0, size: 1 };
const tmp = new THREE.Vector3();

/** Testing: the next fish leaps right away. */
export function lakeJumpSoon() {
  nextJump = 0;
}

export function updateLake(dt: number, player: THREE.Vector3, rain: number) {
  lakeU.uLakeRain.value = rain;
  const t = timeUniform.value;
  const near = Math.hypot(player.x - LAKE.x, player.z - LAKE.z) < LAKE.r + 70;
  if (!fish) return;
  nextJump -= dt;
  if (near && nextJump <= 0 && !leap.on) {
    nextJump = 5 + Math.random() * 9;
    const a = Math.random() * Math.PI * 2,
      d = Math.sqrt(Math.random()) * LAKE.r * 0.6;
    const h = Math.random() * Math.PI * 2;
    Object.assign(leap, {
      on: true,
      t: 0,
      x: LAKE.x + Math.cos(a) * d,
      z: LAKE.z + Math.sin(a) * d,
      dx: Math.cos(h),
      dz: Math.sin(h),
      size: 0.8 + Math.random() * 0.5,
    });
    ring(leap.x, leap.z, t, leap.size * 0.7);
    splash(leap.x, leap.z, 5);
  }
  if (!leap.on) return;
  const D = 0.75; // seconds in the air
  leap.t += dt;
  const u = leap.t / D;
  if (u >= 1) {
    leap.on = false;
    fish.visible = false;
    const lx = leap.x + leap.dx * 1.3 * leap.size,
      lz = leap.z + leap.dz * 1.3 * leap.size;
    ring(lx, lz, t, leap.size);
    splash(lx, lz, 9);
    if (Math.hypot(player.x - lx, player.z - lz) < 30)
      (sfx as unknown as Record<string, (() => void) | undefined>).plop?.();
    return;
  }
  fish.visible = true;
  const s = leap.size;
  fish.scale.setScalar(s);
  fish.position.set(
    leap.x + leap.dx * 1.3 * s * u,
    WATER_Y - 0.15 + Math.sin(u * Math.PI) * 0.85 * s,
    leap.z + leap.dz * 1.3 * s * u,
  );
  // nose up on the way out, nose down on the way back in, tail flicking
  fish.rotation.set(0, Math.atan2(leap.dx, leap.dz), 0);
  fish.rotateX(-(Math.cos(u * Math.PI) * 1.1));
  fish.rotateY(Math.sin(leap.t * 40) * 0.25);
}

function ring(x: number, z: number, t: number, size: number) {
  lakeU.uJumps.value[jumpIdx].set(x, z, t, size);
  jumpIdx = (jumpIdx + 1) % JUMPS;
}
function splash(x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2,
      r = Math.random() * 0.3;
    fx.splash(tmp.set(x + Math.cos(a) * r, WATER_Y + 0.05, z + Math.sin(a) * r));
  }
}
