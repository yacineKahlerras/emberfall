// GLSL patched into the lake's standard material: wind ripples, rain rings, fish rings, depth colour,
// shore foam and sun glitter.
import { WIND_GLSL } from '../wind';
import { FISH_RING_SLOTS } from './uniforms';

/** Declarations and helper functions, prepended to the fragment shader. */
export const LAKE_FRAGMENT_HEADER = /* glsl */ `
      varying vec3 vLakeW;
      uniform sampler2D uLakeGround;
      uniform float uLakeSize, uLakeY, uLakeRain, uTime;
      uniform vec3 uLakeSun;
      uniform vec4 uJumps[${FISH_RING_SLOTS}];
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
        for (int i = 0; i < ${FISH_RING_SLOTS}; i++) {
          vec4 j = uJumps[i];
          float age = uTime - j.z;
          if (age < 0.0 || age > 3.5) continue;
          float dd = length(p - j.xy);
          float r = age * 1.4 * j.w;
          h += sin((dd - r) * 9.0) * exp(-abs(dd - r) * 3.0) * (1.0 - age / 3.5) * 0.03 * j.w;
        }
        return h;
      }
      `;

/** Replaces #include <color_fragment>: depth colour, shore foam. */
export const LAKE_COLOR_FRAGMENT = /* glsl */ `#include <color_fragment>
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
        diffuseColor.a *= smoothstep(0.0, 0.03, depth + 0.012);`;

/** Replaces #include <metalnessmap_fragment>: foam is matte. */
export const LAKE_METALNESS_FRAGMENT = `#include <metalnessmap_fragment>
        // foam is matte, not mirror
        roughnessFactor = mix(roughnessFactor, 0.85, foam);
        metalnessFactor *= 1.0 - foam;`;

/** Replaces #include <normal_fragment_maps>: the rippled surface normal. */
export const LAKE_NORMAL_FRAGMENT = /* glsl */ `#include <normal_fragment_maps>
        {
          float e = 0.05;
          float h0 = surf(lp);
          vec3 nW = normalize(vec3(-(surf(lp + vec2(e, 0.0)) - h0) / e, 1.0, -(surf(lp + vec2(0.0, e)) - h0) / e));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`;

/** Replaces #include <emissivemap_fragment>: sun glitter. */
export const LAKE_EMISSIVE_FRAGMENT = /* glsl */ `#include <emissivemap_fragment>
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
        }`;
