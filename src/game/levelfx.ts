import * as THREE from 'three';
import { scene } from '../core/engine';

/**
 * Level-up pillar: a column of warm light drops onto the knight, swells, then thins away
 * while a ring of light spreads over the ground. Additive, ~1.8 s, self-animating.
 */
const BEAM_HEIGHT = 46;
const beamGeo = new THREE.CylinderGeometry(1, 1, BEAM_HEIGHT, 32, 1, true).translate(0, BEAM_HEIGHT / 2, 0);
const ringGeo = new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2);

const makeBeamMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(1.5, 1.0, 0.38) } },
    vertexShader: /* glsl */ `
    varying vec2 vUv; varying float vFacing;
    void main() {
      vUv = uv;
      vec3 n = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vFacing = abs(dot(n, normalize(-mv.xyz)));
      gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: /* glsl */ `
    uniform float uA, uT; uniform vec3 uC; varying vec2 vUv; varying float vFacing;
    void main() {
      float core = pow(vFacing, 2.2);                      // bright in the middle, soft at the sides
      float up = smoothstep(1.0, 0.25, vUv.y) * smoothstep(0.0, 0.02, vUv.y);
      float streak = 0.75 + 0.25 * sin(vUv.x * 50.0 + vUv.y * 6.0 - uT * 9.0);
      float rise = 0.8 + 0.2 * sin(vUv.y * 60.0 - uT * 22.0);
      gl_FragColor = vec4(uC * core * up * streak * rise * uA, 1.0);
    }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

let activePillars = 0;
export function pillarOfLight(at: THREE.Vector3) {
  const group = new THREE.Group();
  group.position.copy(at);
  const outer = new THREE.Mesh(beamGeo, makeBeamMaterial());
  const inner = new THREE.Mesh(beamGeo, makeBeamMaterial());
  (inner.material as THREE.ShaderMaterial).uniforms.uC.value.setRGB(1.8, 1.5, 0.95);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.4, 0.95, 0.4),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.08;
  for (const mesh of [outer, inner, ring]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
  }
  group.add(outer, inner, ring);
  scene.add(group);
  activePillars++;
  const startTime = performance.now();
  const LIFETIME = 1.8;
  const animate = () => {
    const elapsed = (performance.now() - startTime) / 1000;
    const progress = elapsed / LIFETIME;
    if (progress >= 1) {
      scene.remove(group);
      for (const mesh of [outer, inner]) (mesh.material as THREE.Material).dispose();
      ringMat.dispose();
      activePillars--;
      return;
    }
    // slam in fast, hold, then thin to a thread and fade
    const slamIn = Math.min(1, elapsed / 0.12);
    const fadeOut = THREE.MathUtils.smoothstep(progress, 0.45, 1);
    const radius = (0.3 + 0.8 * (1 - Math.pow(1 - slamIn, 3))) * (1 - fadeOut * 0.85);
    outer.scale.set(radius * 1.1, 0.15 + 0.85 * (1 - Math.pow(1 - slamIn, 2)), radius * 1.1);
    inner.scale.set(radius * 0.4, outer.scale.y, radius * 0.4);
    const alpha = slamIn * (1 - fadeOut);
    for (const [mesh, strength] of [
      [outer, 0.22],
      [inner, 0.7],
    ] as const) {
      const uniforms = (mesh.material as THREE.ShaderMaterial).uniforms;
      uniforms.uA.value = alpha * strength;
      uniforms.uT.value = elapsed;
    }
    const ringProgress = Math.min(1, elapsed / 1.1);
    ring.scale.setScalar(0.5 + 5 * (1 - Math.pow(1 - ringProgress, 3)));
    ringMat.opacity = (1 - ringProgress) * 0.55;
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
export const pillarsActive = () => activePillars;
