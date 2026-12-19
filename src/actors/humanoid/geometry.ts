// Swapping a mesh's geometry in place, keeping its x-ray silhouette twin in step.
import type * as THREE from 'three';

/** Give a mesh new geometry (disposing the old) and keep its x-ray silhouette twin in step. */
export function swapGeometry(mesh: THREE.Mesh, g: THREE.BufferGeometry) {
  const old = mesh.geometry;
  mesh.geometry = g;
  for (const c of mesh.children) if (c.userData.xray) (c as THREE.Mesh).geometry = g;
  mesh.visible = g.attributes.position.count > 0;
  if (old !== g && !old.userData.keep) old.dispose();
}
