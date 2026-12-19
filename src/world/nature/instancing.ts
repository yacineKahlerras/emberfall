import * as THREE from 'three';
import { scene } from '../../core/engine';
import { distanceCull } from '../../core/perf';

/**
 * Instanced meshes split into 40 m chunks, so frustum culling (camera and
 * shadow map) skips the parts of the forest that aren't around you.
 */
/** Distance limits for small props: hidden beyond `far`; with `lod`, a low-poly twin takes over past `lodAt`. */
export interface FarCull {
  far: number;
  lod?: THREE.BufferGeometry;
  lodAt?: number;
}
export function addInstancedChunks(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  tints?: THREE.Color[],
  castsShadows = true,
  depthMaterial?: THREE.Material,
  farCull?: FarCull,
) {
  // dense lists get small chunks (good culling), sparse lists big ones (few draw calls)
  const CELL = matrices.length > 1500 ? 45 : matrices.length > 400 ? 80 : 400;
  const cells = new Map<string, number[]>();
  const position = new THREE.Vector3();
  matrices.forEach((matrix, i) => {
    position.setFromMatrixPosition(matrix);
    const key = `${Math.floor(position.x / CELL)},${Math.floor(position.z / CELL)}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = []));
    cell.push(i);
  });
  for (const indices of cells.values()) {
    const makeChunk = (chunkGeometry: THREE.BufferGeometry) => {
      const mesh = new THREE.InstancedMesh(chunkGeometry, material, indices.length);
      indices.forEach((source, i) => {
        mesh.setMatrixAt(i, matrices[source]);
        if (tints) mesh.setColorAt(i, tints[source]);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = castsShadows;
      if (depthMaterial) mesh.customDepthMaterial = depthMaterial;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const mesh = makeChunk(geometry);
    if (farCull?.lod) {
      distanceCull(mesh, farCull.lodAt!);
      distanceCull(makeChunk(farCull.lod), farCull.far, farCull.lodAt!);
    } else if (farCull) distanceCull(mesh, farCull.far);
  }
}

/**
 * Small plants shrink away into the ground between `from` and `to` metres from the camera (per
 * instance), so the chunk that is culled past `to` (see FarCull) never pops.
 */
export function shrinkWithDistance<M extends THREE.Material>(material: M, from: number, to: number): M {
  const previousOnBeforeCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previousOnBeforeCompile.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 io = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        transformed *= 1.0 - smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}, distance(io, cameraPosition));
      }
      #endif`,
    );
  };
  const baseCacheKey = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${baseCacheKey()}far${from}-${to}`;
  return material;
}
