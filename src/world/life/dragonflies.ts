/** Dragonflies darting and hovering over Mirrormere. */
import * as THREE from 'three';
import { scene, timeUniform } from '../../core/engine';
import { LAKE, MARSH_WATER } from '../layout';

const DRAGONFLY_COUNT = 9;
export let dragonflies: THREE.Mesh | null = null;

export function buildDragonflies() {
  const positions: number[] = [],
    wingFlags: number[] = [],
    colors: number[] = [];
  const addQuad = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    width: number,
    y: number,
    color: number[],
    wingFlag: number,
  ) => {
    // a thin quad from (x0,z0) to (x1,z1), w wide, at height y
    const dx = x1 - x0,
      dz = z1 - z0,
      length = Math.hypot(dx, dz),
      nx = (-dz / length) * width * 0.5,
      nz = (dx / length) * width * 0.5;
    const corners = [
      [x0 + nx, z0 + nz],
      [x1 + nx, z1 + nz],
      [x1 - nx, z1 - nz],
      [x0 - nx, z0 - nz],
    ];
    for (const corner of [0, 1, 2, 0, 2, 3]) {
      positions.push(corners[corner][0], y, corners[corner][1]);
      wingFlags.push(wingFlag);
      colors.push(...color);
    }
  };
  const BODY_COLOR = [0.1, 0.35, 0.45],
    WING_COLOR = [0.75, 0.85, 0.9];
  addQuad(0, -0.13, 0, 0.06, 0.018, 0, BODY_COLOR, 0); // abdomen
  addQuad(0, 0.04, 0, 0.1, 0.035, 0.004, [0.15, 0.45, 0.35], 0); // thorax and head
  for (const side of [-1, 1]) {
    addQuad(0, 0.045, side * 0.11, 0.06, 0.03, 0.006, WING_COLOR, side);
    addQuad(0, 0.02, side * 0.1, 0.005, 0.028, 0.006, WING_COLOR, side * 1.01);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('aWing', new THREE.Float32BufferAttribute(wingFlags, 1));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const geometry = new THREE.InstancedBufferGeometry();
  for (const corner of ['position', 'aWing', 'color']) geometry.setAttribute(corner, shape.attributes[corner]);
  const seeds = new Float32Array(DRAGONFLY_COUNT);
  for (let i = 0; i < DRAGONFLY_COUNT; i++) seeds[i] = i * 7.31 + Math.random();
  geometry.setAttribute('aId', new THREE.InstancedBufferAttribute(seeds, 1));
  geometry.instanceCount = DRAGONFLY_COUNT;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform, uLake: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.r * 0.85, MARSH_WATER) } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec4 uLake;
      attribute float aWing, aId;
      attribute vec3 color;
      varying vec3 vC;
      float h1(float n) { return fract(sin(n) * 43758.5453); }
      vec3 spot(float k) {
        float a = h1(k * 3.1 + aId) * 6.2832, r = sqrt(h1(k * 7.7 + aId * 1.3)) * uLake.z;
        return vec3(uLake.x + cos(a) * r, uLake.w + 0.35 + h1(k * 5.3 + aId) * 0.9, uLake.y + sin(a) * r);
      }
      void main() {
        // hover, then a quick dart to the next spot
        float P = 2.2 + h1(aId) * 1.6;
        float c = uTime / P + aId;
        float k = floor(c), u = fract(c);
        vec3 a = spot(k), b = spot(k + 1.0);
        float m = smoothstep(0.72, 0.9, u);
        vec3 p = mix(a, b, m);
        p.y += sin(uTime * 3.0 + aId) * 0.04;
        p.xz += vec2(sin(uTime * 5.3 + aId * 2.0), cos(uTime * 4.7 + aId)) * 0.03 * (1.0 - m);
        vec2 dir = normalize(b.xz - a.xz + 1e-4);
        vec3 v = position * 1.5;
        // wings blur up and down
        float flap = sin(uTime * 70.0 + aId * 3.0 + sign(aWing) * 0.6) * 0.5;
        v.y += abs(v.x) * flap * step(0.5, abs(aWing));
        vec3 w = vec3(v.x * dir.y + v.z * dir.x, v.y, -v.x * dir.x + v.z * dir.y);
        vC = color;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main() { gl_FragColor = vec4(vC, 1.0); }`,
    side: THREE.DoubleSide,
  });
  dragonflies = new THREE.Mesh(geometry, material);
  dragonflies.frustumCulled = false;
  scene.add(dragonflies);
}
