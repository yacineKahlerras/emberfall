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
export const horizonUniforms = {
  uHaze: { value: new THREE.Color(0.76, 0.46, 0.26) },
  uHazeMul: { value: 1 },
  uLightDir: { value: new THREE.Vector3(0, 1, 0) },
  uLightC: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) },
};

/** A landmark peak: world position, height h, width w, and how sharp its summit is. */
type Peak = { x: number; z: number; h: number; w: number; sharp: number };
// landmark peaks (world xz; north is -Z)
const PEAKS: Peak[] = [
  { x: -230, z: -1010, h: 370, w: 120, sharp: 1.35 }, // the Pale Spire, behind the keep
  { x: -390, z: -960, h: 250, w: 170, sharp: 1 },
  { x: 820, z: 600, h: 330, w: 200, sharp: 1.1 }, // Whitecrown, over the fen
  { x: -940, z: 400, h: 255, w: 190, sharp: 1.2 },
];

/** One ring-shaped mountain range: vertex rows from the inner foot (r0) to the outer edge (r1). */
function buildRangeRing(
  r0: number,
  r1: number,
  heightLow: number,
  heightHigh: number,
  noiseFrequency: number,
  segs: number,
  rows: number,
  haze: number,
  seed: number,
) {
  const positions: number[] = [],
    hazeValues: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const rowFraction = j / rows;
    // profile across the range: rises from the inner foot to the crest at ~40%, falls away behind
    const envelope = Math.pow(Math.sin(Math.PI * Math.min(1, rowFraction / 0.8)), 0.75) * (rowFraction < 0.8 ? 1 : 0);
    for (let i = 0; i < segs; i++) {
      const angle = (i / segs) * Math.PI * 2;
      // jitter radius and angle a little so the facets don't line up into rings
      const radiusJitter = (fbm(i * 0.37 + seed, j * 1.7) * 0.5 * (r1 - r0)) / rows;
      const radius = r0 + (r1 - r0) * rowFraction + radiusJitter;
      const x = Math.sin(angle) * radius,
        z = Math.cos(angle) * radius;
      const noise = fbm(x * noiseFrequency + seed, z * noiseFrequency - seed, 4);
      const detailNoise = fbm(x * noiseFrequency * 3.1 - seed, z * noiseFrequency * 3.1 + seed, 2);
      let height =
        envelope *
        (heightLow +
          (heightHigh - heightLow) * Math.pow(Math.min(1, Math.max(0, 0.5 + noise * 0.85)), 1.3) +
          detailNoise * 18);
      for (const peak of PEAKS) {
        const peakDistance = Math.hypot(x - peak.x, z - peak.z) / peak.w;
        if (peakDistance < 3)
          height = Math.max(
            height,
            peak.h * Math.exp(-Math.pow(peakDistance, peak.sharp) * 1.6) * (0.92 + 0.08 * detailNoise) +
              envelope * heightLow * 0.3,
          );
      }
      positions.push(x, j === 0 ? -60 : height - 25, z);
      hazeValues.push(haze);
    }
  }
  return { positions, hazeValues, indices, segs, rows };
}

export function buildHorizon() {
  const ranges = [
    buildRangeRing(470, 760, 70, 175, 0.0042, 220, 7, 0.5, 11.3), // the near range: darker, bluish
    buildRangeRing(800, 1150, 130, 330, 0.0028, 240, 8, 0.72, 4.7), // the far range: paler, snow on the crests
  ];
  const positions: number[] = [],
    hazeValues: number[] = [],
    indices: number[] = [];
  for (const range of ranges) {
    const firstVertex = positions.length / 3;
    positions.push(...range.positions);
    hazeValues.push(...range.hazeValues);
    for (let j = 0; j < range.rows; j++)
      for (let i = 0; i < range.segs; i++) {
        const a = firstVertex + j * range.segs + i,
          b = firstVertex + j * range.segs + ((i + 1) % range.segs);
        const c = a + range.segs,
          d = b + range.segs;
        indices.push(a, c, b, b, c, d);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aHaze', new THREE.Float32BufferAttribute(hazeValues, 1));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms: horizonUniforms,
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
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'horizon-ranges';
  scene.add(mesh);
}
