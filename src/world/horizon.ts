import * as THREE from 'three';
import { scene } from '../core/engine';
import { fbm } from '../core/math';

/**
 * Distant mountain ranges beyond the edge of the map, so the horizon reads as layered ranges fading into
 * the air instead of one ridge: a nearer, darker range, a farther and paler one with snow on its peaks,
 * and two landmarks (a snow spire behind Ravenhold in the north, a broad white massif in the south-east).
 * One mesh, one draw call, no fog: the shader does its own aerial perspective toward the horizon colour
 * that atmosphere.ts feeds it every frame (fog colour: so day, dusk, night, mood and rain all carry over).
 */
export const horizonU = {
  uHaze: { value: new THREE.Color(0.76, 0.46, 0.26) },
  uHazeMul: { value: 1 },
  uLightDir: { value: new THREE.Vector3(0, 1, 0) },
  uLightC: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) },
};

type Bump = { x: number; z: number; h: number; w: number; sharp: number };
// landmark peaks (world xz; north is -Z)
const PEAKS: Bump[] = [
  { x: -230, z: -1010, h: 370, w: 120, sharp: 1.35 }, // the Pale Spire, behind the keep
  { x: -390, z: -960, h: 250, w: 170, sharp: 1 },
  { x: 820, z: 600, h: 330, w: 200, sharp: 1.1 }, // Whitecrown, over the fen
  { x: -940, z: 400, h: 255, w: 190, sharp: 1.2 },
];

function ring(
  r0: number,
  r1: number,
  hLo: number,
  hHi: number,
  freq: number,
  segs: number,
  rows: number,
  haze: number,
  seed: number,
) {
  const pos: number[] = [],
    hz: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const rho = j / rows;
    // profile across the range: rises from the inner foot to the crest at ~40%, falls away behind
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, rho / 0.8)), 0.75) * (rho < 0.8 ? 1 : 0);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      // jitter radius and angle a little so the facets don't line up into rings
      const jr = (fbm(i * 0.37 + seed, j * 1.7) * 0.5 * (r1 - r0)) / rows;
      const r = r0 + (r1 - r0) * rho + jr;
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      const n = fbm(x * freq + seed, z * freq - seed, 4);
      const n2 = fbm(x * freq * 3.1 - seed, z * freq * 3.1 + seed, 2);
      let h = env * (hLo + (hHi - hLo) * Math.pow(Math.min(1, Math.max(0, 0.5 + n * 0.85)), 1.3) + n2 * 18);
      for (const p of PEAKS) {
        const d = Math.hypot(x - p.x, z - p.z) / p.w;
        if (d < 3) h = Math.max(h, p.h * Math.exp(-Math.pow(d, p.sharp) * 1.6) * (0.92 + 0.08 * n2) + env * hLo * 0.3);
      }
      pos.push(x, j === 0 ? -60 : h - 25, z);
      hz.push(haze);
    }
  }
  return { pos, hz, idx, segs, rows };
}

export function buildHorizon() {
  const parts = [
    ring(470, 760, 70, 175, 0.0042, 220, 7, 0.5, 11.3), // the near range: darker, bluish
    ring(800, 1150, 130, 330, 0.0028, 240, 8, 0.72, 4.7), // the far range: paler, snow on the crests
  ];
  const pos: number[] = [],
    hz: number[] = [],
    idx: number[] = [];
  for (const p of parts) {
    const base = pos.length / 3;
    pos.push(...p.pos);
    hz.push(...p.hz);
    for (let j = 0; j < p.rows; j++)
      for (let i = 0; i < p.segs; i++) {
        const a = base + j * p.segs + i,
          b = base + j * p.segs + ((i + 1) % p.segs);
        const c = a + p.segs,
          d = b + p.segs;
        idx.push(a, c, b, b, c, d);
      }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aHaze', new THREE.Float32BufferAttribute(hz, 1));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: horizonU,
    vertexShader: /* glsl */ `
      attribute float aHaze;
      varying vec3 vW;
      varying float vHaze;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vHaze = aHaze;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaze, uLightDir, uLightC, uAmb;
      uniform float uHazeMul;
      varying vec3 vW;
      varying float vHaze;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        // faceted, low-poly shading from screen-space derivatives
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        if (n.y < 0.0) n = -n;
        float y = vW.y;
        vec3 col = mix(vec3(0.05, 0.07, 0.07), vec3(0.17, 0.15, 0.16), smoothstep(20.0, 150.0, y));
        // snow on the higher crests and the landmarks, only on faces that can hold it
        float snowLine = 190.0 + (hash(floor(vW.xz / 40.0)) - 0.5) * 40.0;
        float snow = smoothstep(snowLine - 10.0, snowLine + 10.0, y) * smoothstep(0.25, 0.55, n.y);
        col = mix(col, vec3(0.85, 0.88, 0.95), snow);
        vec3 lit = col * (uAmb + uLightC * max(dot(n, uLightDir), 0.0));
        // aerial perspective: farther = paler, and the air is thicker low down
        float hz = clamp(vHaze * uHazeMul, 0.0, 0.97);
        hz = mix(hz, 1.0, (1.0 - smoothstep(0.0, 260.0, y)) * 0.35 * (1.0 - hz));
        gl_FragColor = vec4(mix(lit, uHaze, hz), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'horizon-ranges';
  scene.add(mesh);
}
