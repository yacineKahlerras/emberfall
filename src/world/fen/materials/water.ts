/** The black fen water shader. */

import * as THREE from 'three';
import { KEY_LIGHT_DIR, timeUniform } from '../../../core/engine';
import { NOISE } from './noise';

export interface MarshWaterOptions {
  center: THREE.Vector2;
  radius: number;
  depthTex: THREE.Texture; // R = water depth (m), baked over a square of half-size `half`
  half: number;
}

/**
 * Black fen water: murky green-brown body that clears to mud at the banks and fades out at the
 * shoreline (soft edges against the terrain), drifting algae scum, slow wind ripples and rings
 * spreading from drips and bubbles, a dim sky reflection and muted sun glints.
 */
export function marshWaterMaterial(options: MarshWaterOptions) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uCenter: { value: options.center.clone() },
      uRadius: { value: options.radius },
      uHalf: { value: options.half },
      uDeep: { value: new THREE.Color(0x0c1610) },
      uMurk: { value: new THREE.Color(0x2e3320) },
      uScum: { value: new THREE.Color(0x5b6a2c) },
      uSky: { value: new THREE.Color(0x9fb0a6) },
      uHorizon: { value: new THREE.Color(0xd6ad86) },
      uSunDir: { value: KEY_LIGHT_DIR.clone() },
    },
  ]);
  uniforms.uTime = timeUniform;
  uniforms.uDepth = { value: options.depthTex };
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uRadius, uHalf;
      uniform vec2 uCenter;
      uniform vec3 uDeep, uMurk, uScum, uSky, uHorizon, uSunDir;
      uniform sampler2D uDepth;
      varying vec3 vWorld;
      ${NOISE}
      // slope of the rings spreading from drips and rising bubbles (analytic, one pass)
      vec2 ringSlope(vec2 p) {
        vec2 g = vec2(0.0);
        vec2 cell = floor(p / 6.0);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          vec2 c = cell + vec2(float(i), float(j));
          float rnd = fhash(c);
          float period = 3.5 + rnd * 5.0;
          float tt = mod(uTime + rnd * 23.0, period);
          vec2 ctr = (c + vec2(fhash(c + 3.1), fhash(c + 7.7))) * 6.0;
          vec2 dv = p - ctr;
          float d = max(length(dv), 1e-3);
          float x = d - tt * 0.9;
          float env = exp(-tt * 0.8) * smoothstep(0.0, 0.25, tt) * 0.018;
          float dh = exp(-abs(x) * 3.5) * (10.0 * cos(x * 10.0) - 3.5 * sign(x) * sin(x * 10.0)) * env;
          g += dh * dv / d;
        }
        return g;
      }
      // slope of slow wind ripples plus the rings
      vec2 waveSlope(vec2 p) {
        float t = uTime;
        vec2 d1 = vec2(0.8, 0.35), d2 = vec2(-0.3, 0.9);
        vec2 g = d1 * (1.7 * 0.006) * cos(dot(p, d1) * 1.7 + t * 0.9);
        g += d2 * (2.6 * 0.004) * cos(dot(p, d2) * 2.6 + t * 1.3);
        vec2 q = p * 0.9 + vec2(t * 0.12, -t * 0.08);
        float n0 = fnoise(q);
        g += vec2(fnoise(q + vec2(0.1, 0.0)) - n0, fnoise(q + vec2(0.0, 0.1)) - n0) * (0.9 * 0.02 / 0.1);
        return g + ringSlope(p);
      }
      void main() {
        vec2 p = vWorld.xz;
        float depth = texture2D(uDepth, (p - uCenter) / (2.0 * uHalf) + 0.5).r;
        vec2 sl = waveSlope(p);
        vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
        vec3 V = normalize(cameraPosition - vWorld);

        // body: muddy at the banks, black-green in the pools
        vec3 body = mix(uMurk, uDeep, smoothstep(0.05, 1.3, depth));
        // drifting algae scum and duckweed film, thicker in the shallows
        float sc = ffbm(p * 0.16 + vec2(uTime * 0.004, uTime * 0.003));
        sc = smoothstep(0.52, 0.72, sc + (1.0 - smoothstep(0.2, 1.5, depth)) * 0.12);
        body = mix(body, uScum * (0.8 + fnoise(p * 2.3) * 0.4), sc * 0.6);
        // faint tannin glow where light gets into the shallow water
        body += vec3(0.05, 0.04, 0.01) * (1.0 - smoothstep(0.0, 0.6, depth));

        // dim reflection of the sky, stronger at grazing angles; the scum does not reflect
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 R = reflect(-V, n);
        vec3 sky = mix(uHorizon, uSky, smoothstep(-0.05, 0.45, R.y));
        vec3 col = mix(body, sky * 0.8, clamp(fres * (1.0 - sc * 0.8), 0.0, 0.6));
        vec3 H = normalize(uSunDir + V);
        col += vec3(1.0, 0.82, 0.58) * pow(max(dot(n, H), 0.0), 160.0) * 1.6 * (1.0 - sc);

        // dirty froth where water laps the mud
        float froth = (1.0 - smoothstep(0.02, 0.14, depth)) * smoothstep(0.45, 0.7, fnoise(p * 4.0 + uTime * 0.2));
        col = mix(col, vec3(0.55, 0.55, 0.45), froth * 0.35);

        float r = length(p - uCenter);
        float alpha = mix(0.86, 0.97, max(fres, sc)) * smoothstep(0.0, 0.2, depth) * (1.0 - smoothstep(uRadius * 0.9, uRadius, r));
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
