import * as THREE from 'three';
import { scene } from '../core/engine';

/**
 * Level-up pillar: a column of warm light drops onto the knight, swells, then thins away
 * while a ring of light spreads over the ground. Additive, ~1.8 s, self-animating.
 */
const H = 46;
const beamGeo = new THREE.CylinderGeometry(1, 1, H, 32, 1, true).translate(0, H / 2, 0);
const ringGeo = new THREE.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2);

const beamMat = () =>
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

let active = 0;
export function pillarOfLight(at: THREE.Vector3) {
  const g = new THREE.Group();
  g.position.copy(at);
  const outer = new THREE.Mesh(beamGeo, beamMat());
  const inner = new THREE.Mesh(beamGeo, beamMat());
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
  for (const m of [outer, inner, ring]) {
    m.frustumCulled = false;
    m.renderOrder = 5;
  }
  g.add(outer, inner, ring);
  scene.add(g);
  active++;
  const t0 = performance.now();
  const LIFE = 1.8;
  const step = () => {
    const t = (performance.now() - t0) / 1000;
    const k = t / LIFE;
    if (k >= 1) {
      scene.remove(g);
      for (const m of [outer, inner]) (m.material as THREE.Material).dispose();
      ringMat.dispose();
      active--;
      return;
    }
    // slam in fast, hold, then thin to a thread and fade
    const inK = Math.min(1, t / 0.12);
    const outK = THREE.MathUtils.smoothstep(k, 0.45, 1);
    const r = (0.3 + 0.8 * (1 - Math.pow(1 - inK, 3))) * (1 - outK * 0.85);
    outer.scale.set(r * 1.1, 0.15 + 0.85 * (1 - Math.pow(1 - inK, 2)), r * 1.1);
    inner.scale.set(r * 0.4, outer.scale.y, r * 0.4);
    const a = inK * (1 - outK);
    for (const [m, s] of [
      [outer, 0.22],
      [inner, 0.7],
    ] as const) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uA.value = a * s;
      u.uT.value = t;
    }
    const rk = Math.min(1, t / 1.1);
    ring.scale.setScalar(0.5 + 5 * (1 - Math.pow(1 - rk, 3)));
    ringMat.opacity = (1 - rk) * 0.55;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
export const pillarsActive = () => active;
