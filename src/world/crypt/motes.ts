/** Dust motes drifting around the player (lit by the nearby flames, on the GPU) and the soft halos around every candle and torch. */
import * as THREE from 'three';
import { glowTexture, glowPointsMaterial } from '../../core/engine';
import { random, randomRange, halos } from './kit';
import { cryptRoot, LIGHT_POOL_SIZE } from './shared';

// ======================================================================
// Dust motes: wrap around the player on the GPU, glint near the lit flames
// ======================================================================
let motePoints: THREE.Points;
export const moteUniforms = {
  uTime: { value: 0 },
  uCenter: { value: new THREE.Vector3() },
  uScale: { value: window.innerHeight / 2 },
  uMap: { value: glowTexture },
  uLP: { value: Array.from({ length: LIGHT_POOL_SIZE }, () => new THREE.Vector3()) },
  uLC: { value: Array.from({ length: LIGHT_POOL_SIZE }, () => new THREE.Vector3()) },
};
export function buildMotes() {
  const MOTE_COUNT = 900;
  const positions = new Float32Array(MOTE_COUNT * 3),
    seeds = new Float32Array(MOTE_COUNT);
  for (let i = 0; i < MOTE_COUNT; i++) {
    positions.set([randomRange(-12, 12), randomRange(0, 6.4), randomRange(-12, 12)], i * 3);
    seeds[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale;
      uniform vec3 uCenter;
      uniform vec3 uLP[${LIGHT_POOL_SIZE}];
      uniform vec3 uLC[${LIGHT_POOL_SIZE}];
      attribute float aSeed;
      varying vec3 vC;
      varying float vA;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.13 + aSeed * 40.0) * 0.7, uTime * (0.015 + aSeed * 0.03) + sin(uTime * 0.4 + aSeed * 20.0) * 0.15, cos(uTime * 0.11 + aSeed * 30.0) * 0.7);
        vec3 R = vec3(12.0, 3.2, 12.0);
        vec3 rel = mod(p - uCenter + R, 2.0 * R) - R;
        vec3 wp = uCenter + rel;
        vec3 light = vec3(0.0);
        for (int i = 0; i < ${LIGHT_POOL_SIZE}; i++) { vec3 d = uLP[i] - wp; light += uLC[i] / (1.0 + dot(d, d) * 0.5); }
        vC = light * 0.045 + vec3(0.006, 0.005, 0.004);
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        float dist = -mv.z;
        gl_PointSize = clamp((0.022 + aSeed * 0.02) * uScale / max(dist, 0.01), 1.0, 5.0);
        vA = smoothstep(0.6, 2.2, dist) * (1.0 - smoothstep(9.0, 12.0, length(rel.xz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vC;
      varying float vA;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(vC * a * vA, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  motePoints = new THREE.Points(geometry, material);
  motePoints.frustumCulled = false;
  cryptRoot.add(motePoints);
}

let haloMaterial: THREE.ShaderMaterial;
export function buildHalos() {
  const geometry = new THREE.BufferGeometry().setFromPoints(halos);
  haloMaterial = glowPointsMaterial(new THREE.Color(1.3, 0.72, 0.28), 0.32, 22);
  const points = new THREE.Points(geometry, haloMaterial);
  points.frustumCulled = false;
  cryptRoot.add(points);
}

/** Per frame inside: move the motes' wrap-around box with the player and flicker the flame halos. */
export function updateMotes(time: number, playerPosition: THREE.Vector3) {
  moteUniforms.uTime.value = time;
  moteUniforms.uCenter.value.set(playerPosition.x, playerPosition.y + 3.2, playerPosition.z);
  haloMaterial.uniforms.uSize.value = 0.32 * (0.92 + Math.sin(time * 11) * 0.05 + Math.sin(time * 17.3) * 0.03);
}
