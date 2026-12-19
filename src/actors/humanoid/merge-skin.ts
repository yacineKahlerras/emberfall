// Merging a character's skin and metal body meshes into one skinned draw call (NPCs and enemies).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paletteAttrs, paletteMaterial } from '../merge';
import type { Humanoid } from './humanoid';

/**
 * Skin and metal in ONE skinned draw call (a per-vertex palette material keeps both looks), for NPCs and
 * enemies. Not for the knight: gear.ts rebuilds and player.ts re-tints the metal mesh on its own. Hit flashes
 * and fades still work: the palette material takes the matte and metal materials' place in `materials`.
 */
export function mergeSkinMeshes(humanoid: Humanoid) {
  const [matte, metal] = humanoid.materials;
  if (!matte || !metal || matte.transparent || metal.transparent || matte.flatShading) return;
  const parts = humanoid.root.children.filter(
    (child) =>
      (child as THREE.SkinnedMesh).isSkinnedMesh &&
      ((child as THREE.SkinnedMesh).material === matte || (child as THREE.SkinnedMesh).material === metal),
  ) as THREE.SkinnedMesh[];
  if (parts.length < 2) return;
  const palette = paletteMaterial(THREE.FrontSide, false);
  palette.userData.baseE = 0x000000;
  palette.userData.baseI = 0;
  const geometry = mergeGeometries(
    parts.map((part) => paletteAttrs(part.geometry.clone(), part.material as THREE.MeshStandardMaterial, true)),
  )!;
  const mesh = new THREE.SkinnedMesh(geometry, palette);
  mesh.castShadow = mesh.receiveShadow = true;
  humanoid.root.add(mesh);
  mesh.bind(parts[0].skeleton, parts[0].bindMatrix);
  mesh.boundingSphere = parts[0].boundingSphere!.clone();
  for (const part of parts) {
    humanoid.root.remove(part);
    part.geometry.dispose();
  }
  humanoid.materials = [palette, ...humanoid.materials.slice(2)];
}
