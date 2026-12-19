import * as THREE from 'three';
import { SUN_DIR, glowTexture, timeUniform } from '../../core/engine';
import { focusView } from '../nature';

const NOISE = /* glsl */ `
  float fhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fhash(i), fhash(i + vec2(1, 0)), f.x), mix(fhash(i + vec2(0, 1)), fhash(i + vec2(1, 1)), f.x), f.y);
  }
  float ffbm(vec2 p) { return fnoise(p) * 0.55 + fnoise(p * 2.03 + 7.1) * 0.3 + fnoise(p * 4.1 - 3.3) * 0.15; }
`;

/**
 * Vertex-coloured standard material whose vertices drift by their aSway weight (hanging moss, reeds),
 * phase-shifted per instance. Like the forest trees, pixels between the camera and the player dither away.
 */
export function swayingMaterial(amp: number, seeThrough: boolean, key: string) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeUniform;
    sh.vertexShader =
      'attribute float aSway;\nuniform float uTime;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
       #else
         vec2 ip = vec2(0.0);
       #endif
       float sw = aSway * ${amp.toFixed(3)};
       float gust = 0.75 + 0.25 * sin(uTime * 0.37 + ip.x * 0.05);
       transformed.x += sin(uTime * 1.15 + ip.x * 0.31 + ip.y * 0.17 + position.y * 0.5) * sw * gust;
       transformed.z += sin(uTime * 0.93 + ip.y * 0.23 + position.x * 0.6) * sw * 0.7 * gust;`,
      );
    if (seeThrough) {
      sh.uniforms.uFocus = focusView;
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uFocus;
          float fenBayer(vec2 p) {
            ivec2 q = ivec2(mod(p, 4.0));
            int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
            return (float(m[q.x + q.y * 4]) + 0.5) / 16.0;
          }`,
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          {
            vec3 p = -vViewPosition;
            float t = dot(p, uFocus) / max(dot(uFocus, uFocus), 0.01);
            float d = length(p - uFocus * clamp(t, 0.0, 1.0));
            float r = mix(1.6, 3.0, clamp(t, 0.0, 1.0));
            float cone = (t > 0.0 && t < 0.97) ? 1.0 - smoothstep(r * 0.55, r, d) : 0.0;
            float lens = 1.0 - smoothstep(2.0, 5.0, length(p));
            float fade = max(cone, lens);
            if (fade > 0.001 && fade > fenBayer(gl_FragCoord.xy)) discard;
          }`,
        );
    }
  };
  m.customProgramCacheKey = () => `fenSway-${key}-${amp}-${seeThrough}`;
  return m;
}

export interface MarshWaterOpts {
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
export function marshWaterMaterial(o: MarshWaterOpts) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uCenter: { value: o.center.clone() },
      uRadius: { value: o.radius },
      uHalf: { value: o.half },
      uDeep: { value: new THREE.Color(0x0c1610) },
      uMurk: { value: new THREE.Color(0x2e3320) },
      uScum: { value: new THREE.Color(0x5b6a2c) },
      uSky: { value: new THREE.Color(0x9fb0a6) },
      uHorizon: { value: new THREE.Color(0xd6ad86) },
      uSunDir: { value: SUN_DIR.clone() },
    },
  ]);
  uniforms.uTime = timeUniform;
  uniforms.uDepth = { value: o.depthTex };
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

/** Low mist carpet lying on the pools: per-vertex aDens says where the water is. */
export function mistSheetMaterial(color: THREE.ColorRepresentation) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uColor: { value: new THREE.Color(color) } }]);
  uniforms.uTime = timeUniform;
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute float aDens;
      attribute float aLayer;
      varying float vDens, vLayer;
      varying vec3 vWorld;
      void main() {
        vDens = aDens;
        vLayer = aLayer;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uColor;
      varying float vDens, vLayer;
      varying vec3 vWorld;
      ${NOISE}
      void main() {
        vec2 p = vWorld.xz * (0.05 + vLayer * 0.02) + vLayer * 13.7;
        vec2 drift = vec2(uTime * 0.012, uTime * 0.007) * (1.0 + vLayer);
        float n = ffbm(p + drift) * 0.65 + ffbm(p * 2.7 - drift * 1.6) * 0.35;
        float a = smoothstep(0.45, 0.85, n) * vDens * mix(0.2, 0.1, vLayer);
        a *= smoothstep(2.0, 9.0, length(cameraPosition - vWorld)); // never a flat wall in the lens
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor * (0.9 + n * 0.2), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * Upright mist banks: camera-facing (around Y) quads that drift slowly. Quad geometry carries
 * aCenter, aCorner (-1..1), aSize and aPhase; the vertex shader builds the billboard.
 */
export function mistPuffMaterial(color: THREE.ColorRepresentation, waterY: number) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uColor: { value: new THREE.Color(color) }, uWater: { value: waterY } },
  ]);
  uniforms.uTime = timeUniform;
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      attribute vec3 aCenter;
      attribute vec2 aCorner, aSize;
      attribute float aPhase;
      varying vec2 vCorner;
      varying vec3 vWorld;
      varying float vPhase;
      void main() {
        vec3 c = aCenter + vec3(sin(uTime * 0.045 + aPhase) * 4.0, 0.0, cos(uTime * 0.037 + aPhase * 1.3) * 4.0);
        vec3 toCam = cameraPosition - c;
        toCam.y = 0.0;
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-4, 0.0, 0.0));
        float breathe = 1.0 + sin(uTime * 0.21 + aPhase * 3.0) * 0.08;
        vec3 wp = c + right * aCorner.x * aSize.x * 0.5 * breathe + vec3(0.0, (aCorner.y * 0.5 + 0.5) * aSize.y * breathe, 0.0);
        vCorner = aCorner;
        vWorld = wp;
        vPhase = aPhase;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime, uWater;
      uniform vec3 uColor;
      varying vec2 vCorner;
      varying vec3 vWorld;
      varying float vPhase;
      ${NOISE}
      void main() {
        // soft bank: wide at the bottom, thinning upwards, ragged with drifting noise
        float x = vCorner.x, y = vCorner.y * 0.5 + 0.5;
        float shape = (1.0 - smoothstep(0.35, 1.0, abs(x) + y * 0.35)) * (1.0 - smoothstep(0.25, 1.0, y));
        float n = ffbm(vec2(vWorld.x * 0.11 + vWorld.z * 0.07, vWorld.y * 0.25) + vec2(uTime * 0.03, -uTime * 0.01) + vPhase);
        float a = shape * smoothstep(0.3, 0.8, n) * 0.18;
        a *= smoothstep(uWater - 0.05, uWater + 0.45, vWorld.y);         // soft where it meets the water
        a *= smoothstep(3.0, 14.0, length(cameraPosition - vWorld));      // fades as you walk into it
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor * (0.92 + n * 0.16), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/**
 * Will-o'-wisps and fireflies as one point cloud, animated entirely on the GPU: each point wanders
 * around its base (aWander), bobs, flickers, shies away from the player and fades into the fog.
 * aKind: 0 wisp core, 1 wisp halo, 2 firefly.
 */
export function wispMaterial() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uPlayer: { value: new THREE.Vector3() }, uScale: { value: window.innerHeight / 2 } },
  ]);
  uniforms.uTime = timeUniform;
  uniforms.uMap = { value: glowTexture };
  addEventListener('resize', () => {
    uniforms.uScale.value = window.innerHeight / 2;
  });
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime, uScale;
      uniform vec3 uPlayer;
      attribute float aPhase, aSize, aWander, aKind, aMax;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float t = uTime * (aKind > 1.5 ? 0.6 : 0.22) + aPhase;
        vec3 p = position;
        p.x += sin(t * 1.3) * aWander + sin(t * 3.1 + aPhase) * aWander * 0.25;
        p.z += cos(t * 1.07 + aPhase * 0.7) * aWander + sin(t * 2.3) * aWander * 0.25;
        p.y += sin(uTime * (aKind > 1.5 ? 2.3 : 1.1) + aPhase * 3.0) * (aKind > 1.5 ? 0.35 : 0.22);
        // wisps are shy: they slip away as the player comes close
        vec2 dv = p.xz - uPlayer.xz;
        float dl = max(length(dv), 0.001);
        p.xz += dv / dl * (1.0 - smoothstep(0.0, 7.0, dl)) * (aKind > 1.5 ? 1.0 : 3.5);
        float flick = aKind > 1.5
          ? pow(max(0.0, sin(uTime * 1.7 + aPhase * 9.0)), 6.0)
          : 0.72 + 0.28 * sin(uTime * 3.3 + aPhase * 5.0) * sin(uTime * 1.27 + aPhase);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        gl_PointSize = min(aSize * uScale / max(d, 0.001), aMax);
        vColor = aColor;
        vAlpha = flick * smoothstep(1.0, 3.5, d);
        #ifdef USE_FOG
          vFogDepth = d;
        #endif
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        float fade = 1.0;
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          fade = 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor = vec4(vColor * a * vAlpha * fade, 1.0);
      }`,
  });
}
