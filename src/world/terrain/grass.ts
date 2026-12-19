// The field of grass blades that follows the player: tiles of instanced blades that hop around a ring.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { setBender } from '../wind';
import { lakeGround } from '../lake';
import { mulberry32, rng } from '../../core/math';
import { perfHooks, grassDensitySetting, updatePerf } from '../../core/perf';
import { heightAt } from '../layout';
import { groundMap, bakeGroundMap } from './ground-map';
import { grassCutUniforms, tidyCuts } from './grass-cuts';
import { GRASS_RADIUS, grassUniforms, createGrassMaterial } from './grass-material';

/**
 * Dense grass that follows the player.
 *
 * Blades live in a 5x5 ring of 17 m tiles around the camera (one InstancedMesh each, sharing one
 * material). A tile that falls more than half the ring behind the player jumps to the far side, so the
 * field is always centred on the player; tiles beyond the grass radius are skipped and the rest are
 * frustum-culled on their own bounds. In the vertex shader every blade looks up the ground height and
 * grass density from a baked texture and sways in the wind. Blades near the player bend away from
 * their feet. Far away, the painted ground colour takes over.
 */
const TILES_PER_SIDE = 5,
  TILE_SIZE = 17,
  RING_SIZE = TILES_PER_SIDE * TILE_SIZE; // ring covers GRASS_RADIUS + half a tile in every direction
/** The original field: 80k blades over a (2 * GRASS_RADIUS)^2 square. Same density per square metre here. */
const BLADES_PER_TILE = Math.round((80000 / (4 * GRASS_RADIUS * GRASS_RADIUS)) * TILE_SIZE * TILE_SIZE);
interface GrassTile {
  mesh: THREE.Mesh;
  geometry: THREE.InstancedBufferGeometry;
  /** Column and row of this tile within the ring. */
  i: number;
  j: number;
  /** World-space corner the tile currently sits at (NaN before the first placement). */
  originX: number;
  originZ: number;
}
const grassTiles: GrassTile[] = [];
const grassRoot = new THREE.Group();

/** A curved, tapered blade with 4 segments (local: x = width, y = height). */
function createBladeGeometry() {
  const SEGS = 4,
    BLADE_HEIGHT = 1;
  const vertices: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= SEGS; i++) {
    const along = i / SEGS;
    const halfWidth = 0.045 * (1 - along * 0.92);
    vertices.push(-halfWidth, along * BLADE_HEIGHT, 0, halfWidth, along * BLADE_HEIGHT, 0);
  }
  for (let i = 0; i < SEGS; i++) {
    const first = i * 2;
    indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  blade.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Array(vertices.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  blade.setIndex(indices);
  return blade;
}

export function buildGrass() {
  const blade = createBladeGeometry();

  // the old single field drew 80k x 4 numbers from the shared seeded rng: keep the sequence, so every
  // later placement (critters, enemy camps) stays exactly where it was
  for (let i = 0; i < 80000 * 4; i++) rng();
  const bladeRandom = mulberry32(4242);

  const ground = bakeGroundMap(1024);
  groundMap.value = ground;
  lakeGround(ground);
  const material = createGrassMaterial(ground);

  grassRoot.name = 'grass';
  for (let j = 0; j < TILES_PER_SIDE; j++)
    for (let i = 0; i < TILES_PER_SIDE; i++) {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = blade.index;
      geometry.setAttribute('position', blade.attributes.position);
      geometry.setAttribute('normal', blade.attributes.normal);
      const bladeData = new Float32Array(BLADES_PER_TILE * 4);
      for (let k = 0; k < BLADES_PER_TILE; k++) {
        bladeData[k * 4] = bladeRandom() * TILE_SIZE; // tile-local x
        bladeData[k * 4 + 1] = bladeRandom() * TILE_SIZE; // tile-local z
        bladeData[k * 4 + 2] = bladeRandom() * Math.PI * 2; // facing
        bladeData[k * 4 + 3] = bladeRandom(); // random per blade (also its density threshold)
      }
      geometry.setAttribute('aBlade', new THREE.InstancedBufferAttribute(bladeData, 4));
      geometry.instanceCount = BLADES_PER_TILE;
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(TILE_SIZE / 2, 0, TILE_SIZE / 2), TILE_SIZE);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      grassRoot.add(mesh);
      grassTiles.push({ mesh, geometry, i, j, originX: NaN, originZ: NaN });
    }
  scene.add(grassRoot);
  perfHooks.grassDensity = setGrassCount;
  setGrassCount(grassDensitySetting());
}

/** Quality presets: draw only the first `fraction` of each tile's (random-order) blades. */
function setGrassCount(fraction: number) {
  const bladeCount = Math.round(BLADES_PER_TILE * Math.min(1, Math.max(0.1, fraction)));
  for (const tile of grassTiles) tile.geometry.instanceCount = bladeCount;
}

/** Place every tile within half a ring of (cx, cz); re-measure a tile's height range when it moves. */
function placeGrass(cx: number, cz: number) {
  const reach = GRASS_RADIUS * 0.98;
  for (const tile of grassTiles) {
    const localX = tile.i * TILE_SIZE,
      localZ = tile.j * TILE_SIZE;
    const originX = localX + RING_SIZE * Math.round((cx - localX - TILE_SIZE / 2) / RING_SIZE);
    const originZ = localZ + RING_SIZE * Math.round((cz - localZ - TILE_SIZE / 2) / RING_SIZE);
    if (originX !== tile.originX || originZ !== tile.originZ) {
      tile.originX = originX;
      tile.originZ = originZ;
      tile.mesh.position.set(originX, 0, originZ);
      tile.mesh.updateMatrix();
      tile.mesh.matrixWorld.copy(tile.mesh.matrix);
      // bounds: the tile's ground height range, plus the tallest, most bent blade
      let lowest = Infinity,
        highest = -Infinity;
      for (let b = 0; b <= 4; b++)
        for (let a = 0; a <= 4; a++) {
          const height = heightAt(originX + (a / 4) * TILE_SIZE, originZ + (b / 4) * TILE_SIZE);
          lowest = Math.min(lowest, height);
          highest = Math.max(highest, height);
        }
      const bounds = tile.geometry.boundingSphere!;
      bounds.center.set(TILE_SIZE / 2, (lowest + highest) / 2 + 0.4, TILE_SIZE / 2);
      bounds.radius = Math.hypot(TILE_SIZE * 0.5 + 1.2, TILE_SIZE * 0.5 + 1.2, (highest - lowest) / 2 + 1);
    }
    // tiles wholly outside the grass radius draw nothing: skip them
    const nearestX = Math.max(originX, Math.min(cx, originX + TILE_SIZE)),
      nearestZ = Math.max(originZ, Math.min(cz, originZ + TILE_SIZE));
    tile.mesh.visible = Math.hypot(nearestX - cx, nearestZ - cz) < reach;
  }
}

let framesSinceCutTidy = 0;
export function updateGrass(center: THREE.Vector3, player: THREE.Vector3) {
  grassUniforms.uCenter.value.set(center.x, center.z);
  placeGrass(center.x, center.z);
  updatePerf(); // the per-frame budget work (src/core/perf.ts); a no-op if main.ts already called it this frame
  grassUniforms.uPlayer.value.copy(player);
  setBender(0, player.x, player.y, player.z, 1.5); // the player always parts the grass; life.ts fills the other slots
  if (grassCutUniforms.uCutN.value && (framesSinceCutTidy += 1) > 60) {
    framesSinceCutTidy = 0;
    tidyCuts();
  } // drop grown-back cuts
}
