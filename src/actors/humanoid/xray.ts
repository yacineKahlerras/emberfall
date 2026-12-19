// X-ray silhouettes: a see-through twin of every mesh, drawn only where something hides the character.
import * as THREE from 'three';
import type { Humanoid } from './humanoid';

/**
 * Silhouette that shows through anything standing between the camera and this character.
 * Each mesh gets a child twin drawn only where it is hidden (depth test inverted). The stencil keeps
 * the silhouette off the character's own visible pixels and stops overlapping parts stacking up.
 */
export function addXraySilhouettes(humanoid: Humanoid, color: THREE.Color, opacity: number) {
  const xrayMaterial = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    depthFunc: THREE.GreaterDepth,
    fog: false,
    stencilWrite: true,
    stencilRef: 0,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.IncrementStencilOp,
  });
  const meshes: THREE.Mesh[] = [];
  humanoid.root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && !mesh.userData.xray) meshes.push(mesh);
  });
  for (const mesh of meshes) {
    const material = mesh.material as THREE.Material;
    if (
      (material as THREE.MeshBasicMaterial).transparent ||
      (material as THREE.Material).blending === THREE.AdditiveBlending
    )
      continue; // glows, trails
    // the character's own pixels mark the stencil so the silhouette never draws over them
    material.stencilWrite = true;
    material.stencilRef = 1;
    material.stencilFunc = THREE.AlwaysStencilFunc;
    material.stencilZPass = THREE.ReplaceStencilOp;
    let twin: THREE.Mesh;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      const skinned = mesh as THREE.SkinnedMesh;
      const skinnedTwin = new THREE.SkinnedMesh(skinned.geometry, xrayMaterial);
      skinnedTwin.bindMode = skinned.bindMode;
      skinnedTwin.bind(skinned.skeleton, skinned.bindMatrix);
      twin = skinnedTwin;
    } else twin = new THREE.Mesh(mesh.geometry, xrayMaterial);
    twin.userData.xray = true;
    twin.renderOrder = 20;
    twin.frustumCulled = false;
    twin.castShadow = twin.receiveShadow = false;
    mesh.add(twin);
  }
}
