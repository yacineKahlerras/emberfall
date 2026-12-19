// The baked ground map: a float texture over the whole map holding height, grass density, dryness and
// leafy canopy, read by the grass shader, the lake and the ambient particles.
import * as THREE from 'three';
import { canopySpots } from '../nature';
import { fbm, smoothstep } from '../../core/math';
import {
  CASTLE,
  CITY,
  LAKE,
  WORLD_SIZE,
  distanceToCastle,
  distanceToCity,
  distanceToLake,
  heightAt,
  roadDistance,
  MARSH,
  MARSH_WATER,
  GRASS_CLEAR,
} from '../layout';

/** Baked ground map (R height, G grass, B dryness, A canopy), shared with the lake and the ambient particles. */
export const groundMap = { value: null as THREE.DataTexture | null };

/** Grass density 0..1 at (x, z) from the baked ground map (0 before the grass is built). */
export function grassDensity(x: number, z: number) {
  const texture = groundMap.value;
  if (!texture) return 0;
  const size = texture.image.width,
    data = texture.image.data as unknown as Float32Array;
  const i = Math.round((x / WORLD_SIZE + 0.5) * (size - 1)),
    j = Math.round((z / WORLD_SIZE + 0.5) * (size - 1));
  if (i < 0 || j < 0 || i >= size || j >= size) return 0;
  return data[(j * size + i) * 4 + 1];
}

export function bakeGroundMap(size: number) {
  // R = height, G = grass density, B = dryness (yellow tint), A = leafy canopy overhead (falling leaves)
  const canopy = new Float32Array(size * size);
  const cellSize = WORLD_SIZE / (size - 1);
  for (const tree of canopySpots) {
    const centerI = Math.round((tree.x / WORLD_SIZE + 0.5) * (size - 1)),
      centerJ = Math.round((tree.z / WORLD_SIZE + 0.5) * (size - 1));
    const dropRadius = tree.r * 1.7; // leaves drift: the drop zone is wider than the crown
    const radiusInCells = Math.ceil(dropRadius / cellSize);
    for (let dj = -radiusInCells; dj <= radiusInCells; dj++)
      for (let di = -radiusInCells; di <= radiusInCells; di++) {
        const i = centerI + di,
          j = centerJ + dj;
        if (i < 0 || j < 0 || i >= size || j >= size) continue;
        const cover = 1 - (Math.hypot(di, dj) * cellSize) / dropRadius;
        if (cover > 0) canopy[j * size + i] = Math.max(canopy[j * size + i], Math.min(1, cover * 1.6));
      }
  }
  const data = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1) - 0.5) * WORLD_SIZE,
        z = (j / (size - 1) - 0.5) * WORLD_SIZE;
      const height = heightAt(x, z);
      let density = 1;
      density = Math.min(density, smoothstep(2.6, 4.6, roadDistance(x, z)));
      density = Math.min(
        density,
        smoothstep(CITY.r - 7, CITY.r - 2, distanceToCity(x, z)) * 0.85 + (distanceToCity(x, z) > CITY.r ? 0.15 : 0),
      );
      density = Math.min(density, smoothstep(CASTLE.half + 1, CASTLE.half + 5, distanceToCastle(x, z)));
      density = Math.min(density, smoothstep(LAKE.r + 1, LAKE.r + 3.5, distanceToLake(x, z)));
      density = Math.min(density, 1 - smoothstep(8, 13, height));
      if (Math.hypot(x - MARSH.x, z - MARSH.z) < MARSH.r * 1.3)
        density = Math.min(density, smoothstep(MARSH_WATER + 0.15, MARSH_WATER + 0.5, height));
      for (const clearing of GRASS_CLEAR)
        if (Math.abs(x - clearing.x) < clearing.r && Math.abs(z - clearing.z) < clearing.r)
          density = Math.min(
            density,
            smoothstep(clearing.r * 0.45, clearing.r, Math.hypot(x - clearing.x, z - clearing.z)),
          );
      density *= 0.75 + 0.25 * smoothstep(-0.4, 0.3, fbm(x * 0.08, z * 0.08, 2)); // patchy meadows
      const texel = (j * size + i) * 4;
      data[texel] = height;
      data[texel + 1] = density;
      data[texel + 2] = smoothstep(0.15, 0.55, fbm(x * 0.013 + 9, z * 0.013, 2));
      data[texel + 3] = canopy[j * size + i];
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
