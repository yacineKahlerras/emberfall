// The visible lightning bolt: one jagged ribbon mesh (main channel + forks), rebuilt in place for each
// strike, plus the soft glow sprite in the cloud base above it.
import * as THREE from 'three';
import { scene, glowTexture } from '../../core/engine';

// ---------- the bolt ----------
const MAX_SEGMENTS = 64;
const segmentPositions = new Float32Array(MAX_SEGMENTS * 4 * 3);
const segmentBrightness = new Float32Array(MAX_SEGMENTS * 4);
/** The bolt ribbon and its glow, once built (on the first strike). */
export const lightningBolt = {
  mesh: null as THREE.Mesh | null,
  glow: null as THREE.Sprite | null,
};
export const boltUniforms = { uA: { value: 0 } };

export function buildBolt() {
  const geometry = new THREE.BufferGeometry();
  const indices = new Uint16Array(MAX_SEGMENTS * 6);
  for (let i = 0; i < MAX_SEGMENTS; i++)
    indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  geometry.setAttribute('position', new THREE.BufferAttribute(segmentPositions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aA', new THREE.BufferAttribute(segmentBrightness, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: boltUniforms,
    vertexShader: /* glsl */ `
      attribute float aA;
      varying float vA;
      void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uA;
      varying float vA;
      void main() { gl_FragColor = vec4(vec3(4.5, 4.8, 6.4) * vA * uA, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    side: THREE.DoubleSide,
  });
  const bolt = new THREE.Mesh(geometry, material);
  lightningBolt.mesh = bolt;
  bolt.frustumCulled = false;
  bolt.visible = false;
  bolt.renderOrder = 4;
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color(0, 0, 0),
      depthWrite: false,
      fog: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  lightningBolt.glow = glow;
  glow.visible = false;
  glow.renderOrder = 4;
  scene.add(bolt, glow);
}

let segmentCount = 0;
/** One ribbon segment from (x0,y0) to (x1,y1) in the bolt's plane, half-widths w0/w1, brightness. */
function addSegment(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, brightness: number) {
  if (segmentCount >= MAX_SEGMENTS) return;
  const dx = x1 - x0,
    dy = y1 - y0,
    length = Math.hypot(dx, dy) || 1;
  const normalX = -dy / length,
    normalY = dx / length;
  const offset = segmentCount * 12;
  segmentPositions[offset] = x0 - normalX * w0;
  segmentPositions[offset + 1] = y0 - normalY * w0;
  segmentPositions[offset + 2] = 0;
  segmentPositions[offset + 3] = x0 + normalX * w0;
  segmentPositions[offset + 4] = y0 + normalY * w0;
  segmentPositions[offset + 5] = 0;
  segmentPositions[offset + 6] = x1 - normalX * w1;
  segmentPositions[offset + 7] = y1 - normalY * w1;
  segmentPositions[offset + 8] = 0;
  segmentPositions[offset + 9] = x1 + normalX * w1;
  segmentPositions[offset + 10] = y1 + normalY * w1;
  segmentPositions[offset + 11] = 0;
  segmentBrightness.fill(brightness, segmentCount * 4, segmentCount * 4 + 4);
  segmentCount++;
}
/** A jagged channel from (x,y) downward over `length`, returns nothing; writes segments. */
function addChannel(
  x: number,
  y: number,
  length: number,
  steps: number,
  width: number,
  brightness: number,
  drift: number,
  forks: number,
) {
  const stepLength = length / steps;
  for (let i = 0; i < steps; i++) {
    const nextX = x + (Math.random() - 0.5) * stepLength * 1.3 + drift * stepLength;
    const nextY = y - stepLength * (0.7 + Math.random() * 0.6);
    const remaining = 1 - i / steps;
    addSegment(
      x,
      y,
      nextX,
      nextY,
      width * (0.55 + 0.45 * remaining),
      width * (0.55 + 0.45 * (remaining - 1 / steps)),
      brightness,
    );
    if (forks > 0 && i > 1 && i < steps - 3 && Math.random() < 0.16) {
      forks--;
      addChannel(
        nextX,
        nextY,
        length * (0.18 + Math.random() * 0.2),
        7,
        width * 0.45,
        brightness * 0.55,
        (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.5),
        0,
      );
    }
    x = nextX;
    y = nextY;
  }
}

/**
 * Redraw the bolt for a new strike: a main channel starting `top` metres above its foot, `length` long,
 * with up to two forks. Clears the unused segments and uploads the buffers.
 */
export function traceBolt(top: number, length: number, width: number, drift: number) {
  const bolt = lightningBolt.mesh!;
  segmentCount = 0;
  addChannel(0, top, length, 26, width, 1, drift, 2);
  for (let i = segmentCount * 4; i < MAX_SEGMENTS * 4; i++) segmentBrightness[i] = 0;
  for (let i = segmentCount * 12; i < MAX_SEGMENTS * 12; i++) segmentPositions[i] = 0;
  (bolt.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  (bolt.geometry.attributes.aA as THREE.BufferAttribute).needsUpdate = true;
}
