// Paints the world map's picture from the terrain once: meadows, forests, fen, rock, snow, water,
// roads and towns, hill-shaded and aged like old parchment.
import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import { MAP_SPAN } from '../fog';
import {
  heightAt,
  roadDistance,
  edgeRadius,
  CITY,
  CASTLE,
  LAKE,
  FOREST_W,
  FOREST_E,
  FOREST_S,
  PINES_W,
  MARSH,
  MARSH_WATER,
  distanceToCastle,
} from '../../world/layout';
import { mapCanvas } from './map-dom';

export const mapTerrain = { isBaked: false };

export function bakeMap() {
  const MAP_PIXELS = 448;
  mapCanvas.width = mapCanvas.height = MAP_PIXELS;
  const ctx = mapCanvas.getContext('2d')!;
  const img = ctx.createImageData(MAP_PIXELS, MAP_PIXELS);
  const color = new THREE.Color(),
    layerColor = new THREE.Color();
  const parchment = new THREE.Color(0xe8d6a8);
  const forests = [FOREST_W, FOREST_E, FOREST_S, PINES_W];
  for (let j = 0; j < MAP_PIXELS; j++) {
    for (let i = 0; i < MAP_PIXELS; i++) {
      const x = ((i / (MAP_PIXELS - 1)) * 2 - 1) * MAP_SPAN,
        z = ((j / (MAP_PIXELS - 1)) * 2 - 1) * MAP_SPAN;
      const height = heightAt(x, z);
      // hillshade from the slope toward the north-west light
      const slopeX = (heightAt(x + 4, z) - heightAt(x - 4, z)) / 2,
        slopeZ = (heightAt(x, z + 4) - heightAt(x, z - 4)) / 2;
      const shade = 1 + (-slopeX - slopeZ) * 0.06;
      color.setHex(0x9bbf6a);
      const forest = Math.max(
        ...forests.map((f) => 1 - smoothstep(f.r * 0.75, f.r * 1.05, Math.hypot(x - f.x, z - f.z))),
      );
      color.lerp(layerColor.setHex(0x4c7a3a), forest * 0.85);
      const fen = 1 - smoothstep(MARSH.r * 0.6, MARSH.r * 1.15, Math.hypot(x - MARSH.x, z - MARSH.z));
      color.lerp(layerColor.setHex(0x6f7a46), fen * 0.8);
      color.lerp(layerColor.setHex(0xa89a88), smoothstep(8, 16, height));
      color.lerp(layerColor.setHex(0xf4f1ea), smoothstep(26, 38, height));
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r || (fen > 0.2 && height < MARSH_WATER + 0.05))
        color.setHex(fen > 0.2 ? 0x4a6a62 : 0x5a9ab8);
      if (roadDistance(x, z) < 2.6) color.setHex(0xb08a5a);
      if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r * 0.6 || distanceToCastle(x, z) < CASTLE.half)
        color.lerp(layerColor.setHex(0x8a7e72), 0.7);
      color.multiplyScalar(shade);
      // age it like an old parchment map, darker past the edge of the world
      color.lerp(parchment, 0.28);
      const radius = Math.hypot(x, z),
        edge = edgeRadius(x, z);
      color.multiplyScalar(1 - smoothstep(edge - 30, edge + 10, radius) * 0.25);
      const pixelIndex = (j * MAP_PIXELS + i) * 4;
      img.data[pixelIndex] = Math.min(255, color.r * 255);
      img.data[pixelIndex + 1] = Math.min(255, color.g * 255);
      img.data[pixelIndex + 2] = Math.min(255, color.b * 255);
      img.data[pixelIndex + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  mapTerrain.isBaked = true;
}

/** World (x, z) to percent across and down the map. */
export const toMap = (x: number, z: number) => [((x / MAP_SPAN) * 0.5 + 0.5) * 100, ((z / MAP_SPAN) * 0.5 + 0.5) * 100];
