import * as THREE from 'three';
import { scene, timeUniform } from '../../core/engine';

/**
 * Pooled decals: one instanced quad mesh, per-instance data in a vec4 attribute (`aD`). The shaders
 * fade each decal from its birth time, so there is no per-frame CPU work, and one draw call per pool.
 */
export function createDecalPool(maxDecals: number, vertexMain: string, fragmentMain: string, renderOrder: number) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI); // flat, uv.y runs towards +z
  const data = new Float32Array(maxDecals * 4);
  for (let i = 0; i < maxDecals; i++) data[i * 4] = -1e4; // birth time: never
  const dataAttribute = new THREE.InstancedBufferAttribute(data, 4);
  dataAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aD', dataAttribute);
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    vertexShader: `
      attribute vec4 aD;
      uniform float uTime;
      varying vec2 vUv;
      varying vec4 vD;
      varying float vAge;
      ${vertexMain}`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec4 vD;
      varying float vAge;
      ${fragmentMain}`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, maxDecals);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < maxDecals; i++) mesh.setMatrixAt(i, zero);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  scene.add(mesh);
  let nextSlot = 0,
    dirtyFrom = maxDecals,
    dirtyTo = -1;
  return {
    mesh,
    /** Claim the next slot: write its matrix and data. Uploads only the touched range. */
    add(matrix: THREE.Matrix4, a: number, b: number, c: number, d: number) {
      const i = nextSlot;
      nextSlot = (nextSlot + 1) % maxDecals;
      mesh.setMatrixAt(i, matrix);
      data[i * 4] = a;
      data[i * 4 + 1] = b;
      data[i * 4 + 2] = c;
      data[i * 4 + 3] = d;
      dirtyFrom = Math.min(dirtyFrom, i);
      dirtyTo = Math.max(dirtyTo, i);
    },
    flush() {
      if (dirtyTo < 0) return;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(dirtyFrom * 16, (dirtyTo - dirtyFrom + 1) * 16);
      mesh.instanceMatrix.needsUpdate = true;
      dataAttribute.clearUpdateRanges();
      dataAttribute.addUpdateRange(dirtyFrom * 4, (dirtyTo - dirtyFrom + 1) * 4);
      dataAttribute.needsUpdate = true;
      dirtyFrom = maxDecals;
      dirtyTo = -1;
    },
  };
}

export type DecalPool = ReturnType<typeof createDecalPool>;
