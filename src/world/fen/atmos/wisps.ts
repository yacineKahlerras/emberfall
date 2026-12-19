/** Will-o'-wisps and fireflies: one GPU-animated point cloud (see wispMaterial). */

import * as THREE from 'three';
import { GRAVEYARD, MARSH } from '../../layout';
import { WATER_LEVEL, groundY, isBlocked, nearGroup, rand, randRange } from '../common';
import { chapelAltar } from '../chapel';
import { wispMaterial } from '../materials';
import { MAIN_WALK } from '../boardwalk';

/** Point kinds, as the shader reads aKind. */
const WISP_CORE = 0,
  WISP_HALO = 1,
  FIREFLY = 2;

/** Per-point attribute arrays, filled in build order. */
interface WispPoints {
  positions: number[];
  phases: number[];
  sizes: number[];
  wanders: number[];
  kinds: number[];
  maxSizes: number[];
  colors: number[];
}

function addPoint(
  points: WispPoints,
  x: number,
  y: number,
  z: number,
  phase: number,
  size: number,
  wander: number,
  kind: number,
  maxSize: number,
  color: THREE.Color,
) {
  points.positions.push(x, y, z);
  points.phases.push(phase);
  points.sizes.push(size);
  points.wanders.push(wander);
  points.kinds.push(kind);
  points.maxSizes.push(maxSize);
  points.colors.push(color.r, color.g, color.b);
}

/** One wisp: a bright core, a soft glow and a wide faint halo, all wandering together. */
function addWisp(points: WispPoints, x: number, z: number, wander: number) {
  const y = Math.max(groundY(x, z), WATER_LEVEL) + randRange(0.9, 1.8),
    phase = rand() * 100;
  const hue = rand() < 0.75 ? new THREE.Color(0.35, 1.0, 0.9) : new THREE.Color(0.45, 0.75, 1.0);
  addPoint(points, x, y, z, phase, 0.26, wander, WISP_CORE, 28, hue.clone().multiplyScalar(3.2));
  addPoint(points, x, y, z, phase, 0.9, wander, WISP_CORE, 70, hue.clone().multiplyScalar(0.55));
  addPoint(points, x, y, z, phase, 2.8, wander, WISP_HALO, 180, hue.clone().multiplyScalar(0.16));
}

function scatterWaterWisps(points: WispPoints) {
  for (let attempt = 0, placed = 0; attempt < 300 && placed < 7; attempt++) {
    const angle = rand() * Math.PI * 2,
      distance = Math.sqrt(rand()) * MARSH.r * 0.95;
    const x = MARSH.x + Math.cos(angle) * distance,
      z = MARSH.z + Math.sin(angle) * distance;
    if (WATER_LEVEL - groundY(x, z) < 0.3 || isBlocked(x, z, 1)) continue;
    addWisp(points, x, z, randRange(2.5, 5));
    placed++;
  }
}

function placeLandmarkWisps(points: WispPoints) {
  const walkMiddle = MAIN_WALK[2];
  addWisp(points, walkMiddle[0] + 3, walkMiddle[1] + 3.5, 2.5);
  addWisp(points, chapelAltar.x - 6, chapelAltar.z - 8.5, 1.5);
  addWisp(points, chapelAltar.x + 1, chapelAltar.z + 8.5, 1.5);
  addWisp(points, GRAVEYARD.x + 6, GRAVEYARD.z - 6, 2);
  addWisp(points, GRAVEYARD.x - 7, GRAVEYARD.z + 4, 2);
}

function scatterFireflies(points: WispPoints) {
  for (let attempt = 0, placed = 0; attempt < 600 && placed < 110; attempt++) {
    const angle = rand() * Math.PI * 2,
      distance = Math.sqrt(rand()) * MARSH.r * 1.1;
    const x = MARSH.x + Math.cos(angle) * distance,
      z = MARSH.z + Math.sin(angle) * distance;
    if (isBlocked(x, z, 0)) continue;
    addPoint(
      points,
      x,
      Math.max(groundY(x, z), WATER_LEVEL) + randRange(0.4, 2.4),
      z,
      rand() * 100,
      0.16,
      randRange(0.6, 1.6),
      FIREFLY,
      9,
      new THREE.Color(1.1, 1.8, 0.45),
    );
    placed++;
  }
}

let wisps: THREE.Points | null = null;
export function buildWisps() {
  const points: WispPoints = {
    positions: [],
    phases: [],
    sizes: [],
    wanders: [],
    kinds: [],
    maxSizes: [],
    colors: [],
  };
  // over open water, along the boardwalk, at the chapel windows, among the graves
  scatterWaterWisps(points);
  placeLandmarkWisps(points);
  // fireflies: dim green sparks blinking over the reeds
  scatterFireflies(points);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.positions, 3));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(points.phases, 1));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(points.sizes, 1));
  geometry.setAttribute('aWander', new THREE.Float32BufferAttribute(points.wanders, 1));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(points.kinds, 1));
  geometry.setAttribute('aMax', new THREE.Float32BufferAttribute(points.maxSizes, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(points.colors, 3));
  wisps = new THREE.Points(geometry, wispMaterial());
  wisps.frustumCulled = false;
  wisps.renderOrder = 5;
  nearGroup.add(wisps);
}

/** Tells the wisps where the player is, so they can shy away. */
export function setWispPlayer(playerPosition: THREE.Vector3) {
  if (wisps) ((wisps.material as THREE.ShaderMaterial).uniforms.uPlayer.value as THREE.Vector3).copy(playerPosition);
}
