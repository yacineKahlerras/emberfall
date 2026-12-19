import * as THREE from 'three';
import { heightAt, WORLD_SIZE } from '../layout';

/**
 * Ground height of the actual terrain triangles (the render mesh is a 2 m grid: heightAt between
 * vertices is the noise, not the flat triangle you see). Used to lay prints flush on the ground.
 */

const GRID_SEGMENTS = 360,
  CELL = WORLD_SIZE / GRID_SEGMENTS,
  HALF = WORLD_SIZE / 2;

/** Height of the rendered terrain triangle under (x, z); writes that triangle's normal into `normal`. */
export function meshGroundHeight(x: number, z: number, normal: THREE.Vector3) {
  const gridX = (x + HALF) / CELL,
    gridZ = (z + HALF) / CELL;
  const cellX = Math.floor(gridX),
    cellZ = Math.floor(gridZ);
  const u = gridX - cellX,
    v = gridZ - cellZ;
  const x0 = cellX * CELL - HALF,
    z0 = cellZ * CELL - HALF;
  const heightA = heightAt(x0, z0),
    heightB = heightAt(x0, z0 + CELL),
    heightD = heightAt(x0 + CELL, z0);
  // the plane's diagonal runs from (x0, z0+CELL) to (x0+CELL, z0)
  if (u + v <= 1) {
    normal.set(-(heightD - heightA) / CELL, 1, -(heightB - heightA) / CELL).normalize();
    return heightA + (heightD - heightA) * u + (heightB - heightA) * v;
  }
  const heightC = heightAt(x0 + CELL, z0 + CELL);
  normal.set(-(heightC - heightB) / CELL, 1, -(heightC - heightD) / CELL).normalize();
  return heightC + (heightB - heightC) * (1 - u) + (heightD - heightC) * (1 - v);
}
