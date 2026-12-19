/** Pollen and dandelion seeds drifting over the meadows, glinting against the low sun. */
import * as THREE from 'three';
import { scene, KEY_LIGHT_DIR, timeUniform } from '../../core/engine';
import { WORLD_SIZE } from '../layout';
import { groundMap } from '../terrain';
import { GROUND_SAMPLING_GLSL, cameraCenterUniform } from './ground-sampling';

const MOTE_COUNT = 700,
  MOTE_BOX = 40;
export const moteDriftUniform = { value: new THREE.Vector2() };
export let pollenMotes: THREE.Points | null = null;

export function buildPollenMotes() {
  const seeds = new Float32Array(MOTE_COUNT * 4);
  for (let i = 0; i < MOTE_COUNT; i++) seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTE_COUNT * 3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uGround: groundMap,
      uWorld: { value: WORLD_SIZE },
      uCenter: cameraCenterUniform,
      uBox: { value: MOTE_BOX },
      uDrift: moteDriftUniform,
      uSun: { value: KEY_LIGHT_DIR },
      uScale: { value: window.innerHeight / 2 },
      uRain: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uBox, uScale, uRain;
      uniform vec2 uCenter, uDrift;
      uniform vec3 uSun;
      attribute vec4 aSeed;
      varying float vA;
      varying float vSeed;
      ${GROUND_SAMPLING_GLSL}
      void main() {
        vec2 o = aSeed.xy * uBox + uDrift * (0.7 + aSeed.z * 0.6) + vec2(sin(uTime * 0.4 + aSeed.z * 20.0), cos(uTime * 0.33 + aSeed.w * 20.0)) * 0.8;
        vec2 rel = mod(o - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
        vec2 p = uCenter + rel;
        vec4 g = groundAt(p);
        bool seedPuff = aSeed.w > 0.85;                  // a few fluffy dandelion seeds, the rest pollen motes
        float y = g.r + 0.25 + aSeed.z * aSeed.z * 3.2 + sin(uTime * (0.5 + aSeed.w) + aSeed.x * 30.0) * 0.25;
        vec4 mv = viewMatrix * vec4(p.x, y, p.y, 1.0);
        float d = -mv.z;
        // meadows only (not under trees, not in the town), and gone in the rain
        float where = smoothstep(0.35, 0.7, g.g) * (1.0 - g.a) * (1.0 - uRain);
        vA = where * smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, length(rel)));
        // backlit by the low sun they glint
        vec3 V = normalize(vec3(p.x, y, p.y) - cameraPosition);
        vA *= 0.35 + 1.4 * pow(max(dot(V, uSun), 0.0), 6.0);
        vSeed = seedPuff ? 1.0 : 0.0;
        gl_PointSize = clamp((seedPuff ? 0.09 : 0.045) * uScale / max(d, 0.1), 1.5, seedPuff ? 7.0 : 4.0);
        gl_Position = vA > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      varying float vSeed;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, r) * vA;
        vec3 c = mix(vec3(1.0, 0.86, 0.55), vec3(1.0, 0.98, 0.92), vSeed);
        gl_FragColor = vec4(c * a * 0.9, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  pollenMotes = new THREE.Points(geometry, material);
  pollenMotes.frustumCulled = false;
  scene.add(pollenMotes);
}
