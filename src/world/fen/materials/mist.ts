/** Mist shaders: the flat carpet lying on the pools and the upright, drifting banks. */

import * as THREE from 'three';
import { timeUniform } from '../../../core/engine';
import { NOISE } from './noise';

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
