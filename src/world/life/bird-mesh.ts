/** Builds the songbirds: one instanced sparrow mesh whose wings flap on the GPU, and the flocks that use it. */
import * as THREE from 'three';
import { scene, timeUniform } from '../../core/engine';
import { CITY, HAMLET } from '../layout';
import { BIRDS_PER_FLOCK, HIDDEN_MATRIX, flocks, type Flock } from './bird-flocks';

export let birdMesh: THREE.InstancedMesh | null = null;
export let birdFlapAttribute: THREE.InstancedBufferAttribute | null = null;

export function buildBirds() {
  // body, head, tail and two wings in one little mesh; wing vertices are flagged so they flap on the GPU
  const positions: number[] = [],
    wingFlags: number[] = [],
    colors: number[] = [];
  const brown = [0.42, 0.3, 0.2],
    belly = [0.72, 0.62, 0.48],
    dark = [0.25, 0.19, 0.14];
  const addTriangle = (a: number[], b: number[], c: number[], color: number[], wingFlag: number) => {
    positions.push(...a, ...b, ...c);
    wingFlags.push(wingFlag, wingFlag, wingFlag);
    colors.push(...color, ...color, ...color);
  };
  const BIRD_SIZE = 1.0; // scale: a sparrow
  const scaled = (x: number, y: number, z: number) => [x * BIRD_SIZE, y * BIRD_SIZE, z * BIRD_SIZE];
  // body: a little diamond
  const nose = scaled(0, 0.12, 0.13),
    tail = scaled(0, 0.1, -0.12),
    back = scaled(0, 0.17, 0),
    underside = scaled(0, 0.06, 0),
    left = scaled(-0.06, 0.11, 0),
    right = scaled(0.06, 0.11, 0);
  for (const [a, b] of [
    [nose, left],
    [left, tail],
    [tail, right],
    [right, nose],
  ]) {
    addTriangle(a, b, back, brown, 0);
    addTriangle(b, a, underside, belly, 0);
  }
  // head
  const headTop = scaled(0, 0.19, 0.1);
  addTriangle(scaled(-0.035, 0.16, 0.08), scaled(0.035, 0.16, 0.08), headTop, brown, 0);
  addTriangle(scaled(0, 0.16, 0.15), scaled(-0.035, 0.16, 0.08), headTop, brown, 0);
  addTriangle(scaled(0.035, 0.16, 0.08), scaled(0, 0.16, 0.15), headTop, brown, 0);
  // tail
  addTriangle(scaled(-0.03, 0.12, -0.1), scaled(0.03, 0.12, -0.1), scaled(0, 0.13, -0.22), dark, 0);
  // wings
  for (const side of [-1, 1])
    addTriangle(
      scaled(side * 0.04, 0.15, 0.06),
      scaled(side * 0.04, 0.15, -0.06),
      scaled(side * 0.2, 0.15, -0.02),
      dark,
      side,
    );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aWing', new THREE.Float32BufferAttribute(wingFlags, 1));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const flockSpots: [number, number, number][] = [
    [CITY.x, CITY.z, 30],
    [CITY.x + 18, CITY.z + 26, 16],
    [-45, 85, 14],
    [40, 95, 16],
    [-60, 32, 14],
    [HAMLET.x, HAMLET.z, 22],
    [28, 128, 14],
  ];
  const birdCount = flockSpots.length * BIRDS_PER_FLOCK;
  birdFlapAttribute = new THREE.InstancedBufferAttribute(new Float32Array(birdCount * 2), 2); // x = flap amount, y = phase
  birdFlapAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aFlap', birdFlapAttribute);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      'uniform float uTime;\nattribute float aWing;\nattribute vec2 aFlap;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
      if (abs(aWing) > 0.5) {
        // folded along the back when perched, beating fast in flight (with short glides)
        float beat = sin(uTime * 34.0 + aFlap.y) * (0.75 + 0.25 * sin(uTime * 3.0 + aFlap.y));
        float ang = mix(-0.15, beat * 1.1, aFlap.x);
        float fold = mix(0.35, 1.0, aFlap.x);
        float wx = (transformed.x) * fold;
        transformed.x = wx * cos(ang);
        transformed.y += abs(wx) * sin(ang);
      }`,
      );
  };
  material.customProgramCacheKey = () => 'lifeBirds';
  birdMesh = new THREE.InstancedMesh(geometry, material, birdCount);
  birdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  birdMesh.frustumCulled = false;
  birdMesh.castShadow = false;
  scene.add(birdMesh);
  let instance = 0;
  for (const [centerX, centerZ, radius] of flockSpots) {
    const flock: Flock = {
      centerX,
      centerZ,
      radius,
      perches: [],
      birds: [],
      calmTimer: 0,
      firstInstance: instance,
      isActive: false,
    };
    for (let k = 0; k < BIRDS_PER_FLOCK; k++, instance++) {
      flock.birds.push({
        x: centerX,
        y: 0,
        z: centerZ,
        yaw: Math.random() * 6.28,
        flying: 0,
        flightTime: 0,
        flightDuration: 1,
        takeOffDelay: 0,
        peckTimer: Math.random() * 5,
        hopTimer: 0,
        fromX: 0,
        fromY: 0,
        fromZ: 0,
        midX: 0,
        midY: 0,
        midZ: 0,
        toX: 0,
        toY: 0,
        toZ: 0,
      });
      birdFlapAttribute.setXY(instance, 0, Math.random() * 6.28);
    }
    flocks.push(flock);
  }
  // park every bird out of sight until its group gets perches
  for (let k = 0; k < birdCount; k++) birdMesh.setMatrixAt(k, HIDDEN_MATRIX);
}
