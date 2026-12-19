// A slow sweep that stops tiny meshes (eyes, buttons, buckles) from casting shadows: they are hidden
// inside their owner's shadow anyway and each one costs a draw call in the shadow pass.
import * as THREE from 'three';
import { scene } from '../engine';

/** World-space bounding radius below which a (non-instanced) mesh stops casting shadows. */
export const TINY_CASTER = 0.07;
const alreadySwept = new WeakSet<THREE.Object3D>();
const worldScale = new THREE.Vector3();
let tinyShadowsOff = 0;
/** How many meshes the sweep has stopped casting shadows so far. */
export const tinyShadowsOffCount = () => tinyShadowsOff;
export function sweepShadows() {
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.castShadow || alreadySwept.has(object) || (mesh as THREE.InstancedMesh).isInstancedMesh)
      return;
    const geometry = mesh.geometry;
    const vertexCount = geometry.attributes.position?.count ?? 0;
    if (!vertexCount) return; // filled in later (gear): look again next sweep
    alreadySwept.add(object);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (!geometry.boundingSphere || !(geometry.boundingSphere.radius > 0)) return;
    mesh.getWorldScale(worldScale);
    // never shrink by scale: something that pops in from scale 0 must not lose its shadow for good
    if (
      geometry.boundingSphere.radius *
        Math.max(1, Math.abs(worldScale.x), Math.abs(worldScale.y), Math.abs(worldScale.z)) <
      TINY_CASTER
    ) {
      mesh.castShadow = false;
      tinyShadowsOff++;
    }
  });
}
