/** Dust motes drifting around the player (lit by the nearby flames, on the GPU) and the soft halos around every candle and torch. */
import * as THREE from 'three';
import { glowTexture, glowPointsMaterial } from '../../core/engine';
import { rand, rr, halos } from './kit';
import { root, POOL } from './shared';

// ======================================================================
// Dust motes: wrap around the player on the GPU, glint near the lit flames
// ======================================================================
let motes: THREE.Points;
export const moteU = {
  uTime: { value: 0 },
  uCenter: { value: new THREE.Vector3() },
  uScale: { value: window.innerHeight / 2 },
  uMap: { value: glowTexture },
  uLP: { value: Array.from({ length: POOL }, () => new THREE.Vector3()) },
  uLC: { value: Array.from({ length: POOL }, () => new THREE.Vector3()) },
};
export function buildMotes() {
  const N = 900;
  const pos = new Float32Array(N * 3),
    seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([rr(-12, 12), rr(0, 6.4), rr(-12, 12)], i * 3);
    seed[i] = rand();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: moteU,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale;
      uniform vec3 uCenter;
      uniform vec3 uLP[${POOL}];
      uniform vec3 uLC[${POOL}];
      attribute float aSeed;
      varying vec3 vC;
      varying float vA;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.13 + aSeed * 40.0) * 0.7, uTime * (0.015 + aSeed * 0.03) + sin(uTime * 0.4 + aSeed * 20.0) * 0.15, cos(uTime * 0.11 + aSeed * 30.0) * 0.7);
        vec3 R = vec3(12.0, 3.2, 12.0);
        vec3 rel = mod(p - uCenter + R, 2.0 * R) - R;
        vec3 wp = uCenter + rel;
        vec3 light = vec3(0.0);
        for (int i = 0; i < ${POOL}; i++) { vec3 d = uLP[i] - wp; light += uLC[i] / (1.0 + dot(d, d) * 0.5); }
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
  motes = new THREE.Points(g, m);
  motes.frustumCulled = false;
  root.add(motes);
}

let halosMat: THREE.ShaderMaterial;
export function buildHalos() {
  const g = new THREE.BufferGeometry().setFromPoints(halos);
  halosMat = glowPointsMaterial(new THREE.Color(1.3, 0.72, 0.28), 0.32, 22);
  const pts = new THREE.Points(g, halosMat);
  pts.frustumCulled = false;
  root.add(pts);
}

/** Per frame inside: move the motes' wrap-around box with the player and flicker the flame halos. */
export function updateMotes(time: number, p: THREE.Vector3) {
  moteU.uTime.value = time;
  moteU.uCenter.value.set(p.x, p.y + 3.2, p.z);
  halosMat.uniforms.uSize.value = 0.32 * (0.92 + Math.sin(time * 11) * 0.05 + Math.sin(time * 17.3) * 0.03);
}
