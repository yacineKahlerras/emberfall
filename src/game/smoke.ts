import * as THREE from 'three';
import { scene, camera, SUN_DIR } from '../core/engine';
import { range, rng } from '../core/math';

/**
 * Chimney smoke as soft, lit billboards.
 *
 * Each puff is a camera-facing sprite with a wispy procedural texture that
 * rotates, grows and fades as it rises and drifts downwind. The side facing
 * the sun is warm and bright, the far side cool grey, so the column reads as
 * a volume instead of flat cut-outs.
 */

const MAX = 2200;

function puffTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  // many soft blobs inside a round falloff = a cauliflower-like puff
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2,
      d = Math.sqrt(Math.random()) * S * 0.26;
    const x = S / 2 + Math.cos(a) * d,
      y = S / 2 + Math.sin(a) * d;
    const r = S * (0.1 + Math.random() * 0.16);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const o = 0.16 + Math.random() * 0.14;
    grd.addColorStop(0, `rgba(255,255,255,${o})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const geo = new THREE.BufferGeometry();
const pos = new Float32Array(MAX * 3);
const size = new Float32Array(MAX);
const alpha = new Float32Array(MAX);
const rot = new Float32Array(MAX);
const tone = new Float32Array(MAX);
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('aRot', new THREE.BufferAttribute(rot, 1).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('aTone', new THREE.BufferAttribute(tone, 1).setUsage(THREE.DynamicDrawUsage));

const mat = new THREE.ShaderMaterial({
  uniforms: {
    uMap: { value: puffTexture() },
    uScale: { value: window.innerHeight },
    uSun: { value: new THREE.Vector3() }, // sun direction in view space
    uLit: { value: new THREE.Color(1.0, 0.86, 0.72) },
    uShade: { value: new THREE.Color(0.42, 0.45, 0.52) },
    ...THREE.UniformsLib.fog,
  },
  vertexShader: /* glsl */ `
    attribute float aSize, aAlpha, aRot, aTone;
    uniform float uScale;
    varying float vAlpha, vRot, vTone;
    #include <fog_pars_vertex>
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uScale * projectionMatrix[1][1] * 0.5 / max(-mvPosition.z, 0.1);
      gl_Position = projectionMatrix * mvPosition;
      vAlpha = aAlpha * smoothstep(1.0, 4.0, -mvPosition.z); // don't block the camera
      vRot = aRot; vTone = aTone;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uMap;
    uniform vec3 uSun, uLit, uShade;
    varying float vAlpha, vRot, vTone;
    #include <fog_pars_fragment>
    void main() {
      vec2 p = gl_PointCoord - 0.5;
      float c = cos(vRot), s = sin(vRot);
      vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
      float a = texture2D(uMap, q).a;
      // fake volume lighting: the side of the puff facing the sun is brighter
      vec2 toSun = normalize(uSun.xy + 1e-4);
      float lit = clamp(0.55 + dot(vec2(p.x, -p.y), toSun) * 1.4, 0.0, 1.0);
      vec3 col = mix(uShade, uLit, lit) * vTone;
      gl_FragColor = vec4(col, a * vAlpha);
      #include <fog_fragment>
    }`,
  transparent: true,
  depthWrite: false,
  fog: true,
});
const points = new THREE.Points(geo, mat);
points.frustumCulled = false;
scene.add(points);

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  s0: number;
  s1: number;
  spin: number;
  r: number;
  tone: number;
}
const puffs: Puff[] = [];
const sources: { p: THREE.Vector3; acc: number; dark: boolean }[] = [];
const WIND = new THREE.Vector3(0.55, 0, 0.18);

export function addSmokeSource(p: THREE.Vector3, dark = false) {
  sources.push({ p: p.clone(), acc: rng(), dark });
}

const tmp = new THREE.Vector3();
export function updateSmoke(dt: number, t: number) {
  // emit from chimneys near the camera
  for (const s of sources) {
    if (s.p.distanceToSquared(camera.position) > 150 * 150) continue;
    s.acc += dt * 4.5;
    while (s.acc > 1 && puffs.length < MAX) {
      s.acc -= 1;
      puffs.push({
        x: s.p.x + range(-0.12, 0.12),
        y: s.p.y - 0.6,
        z: s.p.z + range(-0.12, 0.12),
        vx: range(-0.1, 0.1),
        vy: range(0.9, 1.3),
        vz: range(-0.1, 0.1),
        age: 0,
        life: range(6, 8.5),
        s0: range(0.5, 0.8),
        s1: range(3.2, 4.6),
        spin: range(-0.35, 0.35),
        r: rng() * 6.28,
        tone: s.dark ? range(0.45, 0.6) : range(0.85, 1.0),
      });
    }
  }
  // simulate: rise, slow down, get carried by the wind, swirl
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.age += dt;
    if (p.age >= p.life) {
      puffs[i] = puffs[puffs.length - 1];
      puffs.pop();
      continue;
    }
    const k = p.age / p.life;
    const windK = Math.min(1, p.age * 0.35);
    const swirl = Math.sin(t * 0.7 + p.r * 3 + p.age * 0.9) * 0.25;
    p.x += (p.vx + WIND.x * windK + swirl * 0.4) * dt;
    p.z += (p.vz + WIND.z * windK + Math.cos(t * 0.6 + p.r * 2) * 0.12) * dt;
    p.y += p.vy * (1 - k * 0.6) * dt;
    p.r += p.spin * dt;
  }
  // write out
  const n = puffs.length;
  for (let i = 0; i < n; i++) {
    const p = puffs[i];
    const k = p.age / p.life;
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
    size[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(k);
    alpha[i] = Math.min(1, p.age * 2.5) * Math.pow(1 - k, 1.6) * 0.8;
    rot[i] = p.r;
    tone[i] = p.tone * (0.92 + k * 0.12);
  }
  geo.setDrawRange(0, n);
  for (const name of ['position', 'aSize', 'aAlpha', 'aRot', 'aTone'])
    (geo.attributes[name] as THREE.BufferAttribute).needsUpdate = true;
  // sun direction in view space for the lighting
  tmp.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
  mat.uniforms.uSun.value.copy(tmp);
  mat.uniforms.uScale.value = window.innerHeight;
}
