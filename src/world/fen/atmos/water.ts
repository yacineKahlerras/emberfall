/** The fen's black water: one big disc whose shader reads a baked depth map. */

import * as THREE from 'three';
import { MARSH } from '../../layout';
import { WATER_LEVEL, farGroup, groundY } from '../common';
import { marshWaterMaterial } from '../materials';

export const WATER_RADIUS = MARSH.r * 1.25;

/** Size (texels per side) of the baked water-depth texture. */
const DEPTH_MAP_SIZE = 192;

export function buildWater() {
  // bake the water depth over the fen so the shader can clear up the shallows and fade out at the banks
  const half = WATER_RADIUS + 2,
    size = DEPTH_MAP_SIZE;
  const data = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = MARSH.x + (i / (size - 1) - 0.5) * 2 * half,
        z = MARSH.z + (j / (size - 1) - 0.5) * 2 * half;
      data[(j * size + i) * 4] = WATER_LEVEL - groundY(x, z);
    }
  const depthTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  depthTexture.magFilter = depthTexture.minFilter = THREE.LinearFilter;
  depthTexture.wrapS = depthTexture.wrapT = THREE.ClampToEdgeWrapping;
  depthTexture.needsUpdate = true;
  const material = marshWaterMaterial({
    center: new THREE.Vector2(MARSH.x, MARSH.z),
    radius: WATER_RADIUS,
    depthTex: depthTexture,
    half,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(WATER_RADIUS, 96).rotateX(-Math.PI / 2), material);
  mesh.position.set(MARSH.x, WATER_LEVEL, MARSH.z);
  mesh.renderOrder = 1;
  farGroup.add(mesh);
}
