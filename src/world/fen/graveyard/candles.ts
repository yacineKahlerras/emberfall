/**
 * Guttering candles left at Hollow Rest: two InstancedMeshes (wax, flame). The flames use the same
 * white-coloured, vertex-coloured, untonemapped basic material as every other glow piece, so the
 * atmosphere's night-glow pass finds them and makes them burn brighter as the light goes.
 */

import * as THREE from 'three';
import { groundY, nearGroup, rand, randRange, randomPick } from '../common';

const candles: { x: number; y: number; z: number; height: number; radius: number; phase: number }[] = [];

/** Wax colours: four shades of tallow, and (rarely) a red church candle. */
const WAX_COLORS = [0xe8dfc8, 0xd9cfb4, 0xc9bfa2, 0x9a8a72, 0x7a2a26];

/** A cluster of `count` candles of mixed heights around (x, z), standing on a surface at y (default: the ground). */
export function placeCandleCluster(x: number, z: number, count: number, y?: number, spread = 0.16) {
  const base = y ?? groundY(x, z);
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2,
      distance = i === 0 ? 0 : randRange(0.07, spread);
    const candleX = x + Math.cos(angle) * distance,
      candleZ = z + Math.sin(angle) * distance;
    candles.push({
      x: candleX,
      y: y === undefined ? groundY(candleX, candleZ) : base,
      z: candleZ,
      height: randRange(0.08, 0.26),
      radius: randRange(0.026, 0.042),
      phase: rand() * 100,
    });
  }
}

let flames: THREE.InstancedMesh | null = null;
// scratch objects for composing instance matrices
const scratchMatrix = new THREE.Matrix4(),
  scratchRotation = new THREE.Quaternion(),
  scratchScale = new THREE.Vector3(),
  scratchPosition = new THREE.Vector3();

export function buildCandles() {
  if (!candles.length) return;
  const count = candles.length;
  const waxMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true });
  // wax: body, a melted rim and a pool of drips at the foot, coloured per instance
  const body = new THREE.CylinderGeometry(1, 1.06, 1, 7).translate(0, 0.5, 0);
  const wax = new THREE.InstancedMesh(tint(body, 0xffffff), waxMaterial, count);
  const pool = new THREE.InstancedMesh(
    tint(new THREE.CylinderGeometry(1.7, 2.1, 0.02, 7).translate(0, 0.01, 0), 0xe0d6bc),
    waxMaterial,
    count,
  );
  candles.forEach((candle, i) => {
    wax.setMatrixAt(
      i,
      scratchMatrix.compose(
        scratchPosition.set(candle.x, candle.y, candle.z),
        scratchRotation.identity(),
        scratchScale.set(candle.radius, candle.height, candle.radius),
      ),
    );
    wax.setColorAt(i, new THREE.Color(rand() < 0.12 ? WAX_COLORS[4] : randomPick(WAX_COLORS.slice(0, 4))));
    pool.setMatrixAt(
      i,
      scratchMatrix.compose(
        scratchPosition.set(candle.x, candle.y, candle.z),
        scratchRotation.identity(),
        scratchScale.set(candle.radius, 1, candle.radius),
      ),
    );
  });
  const flameGeometry = tint(
    new THREE.ConeGeometry(0.5, 2.4, 5).translate(0, 1.2, 0),
    new THREE.Color(1.0, 0.42, 0.1).multiplyScalar(3.2),
  );
  // a hot white-yellow core at the base of the flame
  const colors = flameGeometry.attributes.color as THREE.BufferAttribute,
    positions = flameGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) if (positions.getY(i) < 0.6) colors.setXYZ(i, 4.2, 2.6, 0.9);
  flames = new THREE.InstancedMesh(
    flameGeometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    count,
  );
  for (const mesh of [wax, pool, flames]) {
    mesh.computeBoundingSphere();
    nearGroup.add(mesh);
  }
  flames.frustumCulled = false; // its matrices move every frame
  wax.castShadow = true;
  wax.receiveShadow = pool.receiveShadow = true;
  updateCandleFlames(0);
}

/** Flicker the flames. */
export function updateCandleFlames(time: number) {
  if (!flames) return;
  candles.forEach((candle, i) => {
    const flicker = 0.85 + Math.sin(time * 11 + candle.phase) * 0.08 + Math.sin(time * 23.7 + candle.phase * 3) * 0.06;
    const lean = Math.sin(time * 1.7 + candle.phase) * 0.12;
    scratchRotation.setFromAxisAngle(scratchPosition.set(Math.cos(candle.phase), 0, Math.sin(candle.phase)), lean);
    flames!.setMatrixAt(
      i,
      scratchMatrix.compose(
        scratchPosition.set(candle.x, candle.y + candle.height + 0.012, candle.z),
        scratchRotation,
        scratchScale.set(candle.radius * 0.7, candle.radius * 1.15 * flicker, candle.radius * 0.7),
      ),
    );
  });
  flames.instanceMatrix.needsUpdate = true;
}

/** Strips uv and gives every vertex the same colour. */
function tint(source: THREE.BufferGeometry, hex: THREE.ColorRepresentation) {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  const color = new THREE.Color(hex),
    vertexCount = geometry.attributes.position.count,
    colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
