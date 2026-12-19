/** Fireflies at night: one point cloud over the woods, the lake shore and the fen. */
import * as THREE from 'three';
import { scene, timeUniform, glowTexture } from '../../core/engine';
import { FOREST_E, FOREST_S, FOREST_W, GRAVEYARD, LAKE, MARSH, PINES_W, heightAt } from '../layout';

export const fireflyUniforms = {
  uTime: timeUniform,
  uAmt: { value: 0 },
  uMap: { value: glowTexture },
  uScale: { value: window.innerHeight / 2 },
};
export let fireflies: THREE.Points | null = null;
export function buildFireflies() {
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
  let rngState = 12345;
  const nextRandom = () => (rngState = (rngState * 16807) % 2147483647) / 2147483647;
  for (const [spot, count] of spots)
    for (let i = 0; i < count; i++) {
      const angle = nextRandom() * Math.PI * 2,
        distance = Math.sqrt(nextRandom()) * spot.r * 1.15;
      const x = spot.x + Math.cos(angle) * distance,
        z = spot.z + Math.sin(angle) * distance;
      pos.push(x, Math.max(heightAt(x, z), -0.4) + 0.5 + nextRandom() * 2.2, z);
      seed.push(nextRandom());
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: fireflyUniforms,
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
  fireflies = new THREE.Points(geometry, material);
  fireflies.frustumCulled = false;
  fireflies.visible = false;
  fireflies.renderOrder = 3;
  scene.add(fireflies);
  addEventListener('resize', () => {
    fireflyUniforms.uScale.value = window.innerHeight / 2;
  });
}

/** Fireflies come out at night, but not under rain clouds. */
export function updateFireflies(night: number, cloudCover: number) {
  const fireflyAmount = night * (1 - cloudCover);
  fireflyUniforms.uAmt.value = fireflyAmount;
  if (fireflies) fireflies.visible = fireflyAmount > 0.01;
}
