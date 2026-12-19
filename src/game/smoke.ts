import * as THREE from 'three';
import { scene, camera, KEY_LIGHT_DIR } from '../core/engine';
import { range, rng } from '../core/math';

/**
 * Chimney smoke as soft, lit billboards.
 *
 * Each puff is a camera-facing sprite with a wispy procedural texture that
 * rotates, grows and fades as it rises and drifts downwind. The side facing
 * the sun is warm and bright, the far side cool grey, so the column reads as
 * a volume instead of flat cut-outs.
 */

const MAX_PUFFS = 2200;

function makePuffTexture() {
  const texSize = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = texSize;
  const ctx = canvas.getContext('2d')!;
  // many soft blobs inside a round falloff = a cauliflower-like puff
  for (let i = 0; i < 46; i++) {
    const angle = Math.random() * Math.PI * 2,
      dist = Math.sqrt(Math.random()) * texSize * 0.26;
    const x = texSize / 2 + Math.cos(angle) * dist,
      y = texSize / 2 + Math.sin(angle) * dist;
    const radius = texSize * (0.1 + Math.random() * 0.16);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    const opacity = 0.16 + Math.random() * 0.14;
    gradient.addColorStop(0, `rgba(255,255,255,${opacity})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, texSize, texSize);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

const puffGeometry = new THREE.BufferGeometry();
const puffPositions = new Float32Array(MAX_PUFFS * 3);
const puffSizes = new Float32Array(MAX_PUFFS);
const puffAlphas = new Float32Array(MAX_PUFFS);
const puffRotations = new Float32Array(MAX_PUFFS);
const puffTones = new Float32Array(MAX_PUFFS);
puffGeometry.setAttribute('position', new THREE.BufferAttribute(puffPositions, 3).setUsage(THREE.DynamicDrawUsage));
puffGeometry.setAttribute('aSize', new THREE.BufferAttribute(puffSizes, 1).setUsage(THREE.DynamicDrawUsage));
puffGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(puffAlphas, 1).setUsage(THREE.DynamicDrawUsage));
puffGeometry.setAttribute('aRot', new THREE.BufferAttribute(puffRotations, 1).setUsage(THREE.DynamicDrawUsage));
puffGeometry.setAttribute('aTone', new THREE.BufferAttribute(puffTones, 1).setUsage(THREE.DynamicDrawUsage));
const puffAttributes = Object.values(puffGeometry.attributes) as THREE.BufferAttribute[];

const puffMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uMap: { value: makePuffTexture() },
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
const puffPoints = new THREE.Points(puffGeometry, puffMaterial);
puffPoints.frustumCulled = false;
scene.add(puffPoints);

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startSize: number;
  endSize: number;
  spin: number;
  rotation: number;
  tone: number;
}
const puffs: Puff[] = [];
const sources: { position: THREE.Vector3; emitAccumulator: number; isDark: boolean }[] = [];
const WIND = new THREE.Vector3(0.55, 0, 0.18);

export function addSmokeSource(position: THREE.Vector3, isDark = false) {
  sources.push({ position: position.clone(), emitAccumulator: rng(), isDark });
}

const _sunViewDir = new THREE.Vector3();
export function updateSmoke(dt: number, time: number) {
  // emit from chimneys near the camera
  for (const source of sources) {
    if (source.position.distanceToSquared(camera.position) > 150 * 150) continue;
    source.emitAccumulator += dt * 4.5;
    while (source.emitAccumulator > 1 && puffs.length < MAX_PUFFS) {
      source.emitAccumulator -= 1;
      puffs.push({
        x: source.position.x + range(-0.12, 0.12),
        y: source.position.y - 0.6,
        z: source.position.z + range(-0.12, 0.12),
        vx: range(-0.1, 0.1),
        vy: range(0.9, 1.3),
        vz: range(-0.1, 0.1),
        age: 0,
        life: range(6, 8.5),
        startSize: range(0.5, 0.8),
        endSize: range(3.2, 4.6),
        spin: range(-0.35, 0.35),
        rotation: rng() * 6.28,
        tone: source.isDark ? range(0.45, 0.6) : range(0.85, 1.0),
      });
    }
  }
  // simulate: rise, slow down, get carried by the wind, swirl
  for (let i = puffs.length - 1; i >= 0; i--) {
    const puff = puffs[i];
    puff.age += dt;
    if (puff.age >= puff.life) {
      puffs[i] = puffs[puffs.length - 1];
      puffs.pop();
      continue;
    }
    const lifeProgress = puff.age / puff.life;
    const windStrength = Math.min(1, puff.age * 0.35);
    const swirl = Math.sin(time * 0.7 + puff.rotation * 3 + puff.age * 0.9) * 0.25;
    puff.x += (puff.vx + WIND.x * windStrength + swirl * 0.4) * dt;
    puff.z += (puff.vz + WIND.z * windStrength + Math.cos(time * 0.6 + puff.rotation * 2) * 0.12) * dt;
    puff.y += puff.vy * (1 - lifeProgress * 0.6) * dt;
    puff.rotation += puff.spin * dt;
  }
  // write out
  const count = puffs.length;
  for (let i = 0; i < count; i++) {
    const puff = puffs[i];
    const lifeProgress = puff.age / puff.life;
    puffPositions[i * 3] = puff.x;
    puffPositions[i * 3 + 1] = puff.y;
    puffPositions[i * 3 + 2] = puff.z;
    puffSizes[i] = puff.startSize + (puff.endSize - puff.startSize) * Math.sqrt(lifeProgress);
    puffAlphas[i] = Math.min(1, puff.age * 2.5) * Math.pow(1 - lifeProgress, 1.6) * 0.8;
    puffRotations[i] = puff.rotation;
    puffTones[i] = puff.tone * (0.92 + lifeProgress * 0.12);
  }
  puffGeometry.setDrawRange(0, count);
  // upload only the live puffs (nothing while there are none: nothing is drawn)
  if (count > 0)
    for (const attribute of puffAttributes) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  // sun direction in view space for the lighting
  _sunViewDir.copy(KEY_LIGHT_DIR).transformDirection(camera.matrixWorldInverse);
  puffMaterial.uniforms.uSun.value.copy(_sunViewDir);
  puffMaterial.uniforms.uScale.value = window.innerHeight;
}
