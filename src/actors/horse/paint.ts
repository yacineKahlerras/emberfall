// Bakes the paint into vertex colours: each bone group's static parts merge into one mesh per material class.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, smoothstep } from '../../core/math';
import { BAKED_MATERIALS, MATERIAL_CLASS_OF_PAINT, MaterialClass } from './baked-materials';
import { valueNoise3d } from './noise';
import { horsePaints } from './paints';
import { COAT_PALETTE, SOCK_HEIGHTS } from './palette';
import { BoneGroupTag } from './types';

function paintVertex(
  paint: THREE.Material,
  tag: BoneGroupTag,
  localPos: THREE.Vector3,
  worldPos: THREE.Vector3,
  out: THREE.Color,
) {
  const legIndex = tag.kind === 'leg' ? tag.leg! : -1;
  const sockHeight =
    legIndex >= 0
      ? SOCK_HEIGHTS[legIndex] + Math.sin(Math.atan2(localPos.x, localPos.z) * 3 + legIndex * 2) * 0.022
      : -1;
  if (paint === horsePaints.coat) {
    out.copy(COAT_PALETTE.bay);
    if (tag.kind === 'body' || tag.kind === 'tail') {
      out.lerp(COAT_PALETTE.sooty, smoothstep(1.3, 1.56, worldPos.y) * 0.5);
      out.lerp(COAT_PALETTE.belly, smoothstep(1.02, 0.84, worldPos.y) * 0.5);
      out.lerp(COAT_PALETTE.light, clamp(1 - Math.abs(worldPos.y - 1.2) / 0.16, 0, 1) * 0.22);
      // dapples: soft rings of lighter hair over the barrel and quarters
      const dapple =
        smoothstep(0.62, 0.72, valueNoise3d(worldPos.x * 12 + 3, worldPos.y * 12, worldPos.z * 12)) *
        smoothstep(0.95, 1.15, worldPos.y) *
        (worldPos.z < 0.25 ? 1 : 0.4);
      out.lerp(COAT_PALETTE.light, dapple * 0.38);
    } else if (tag.kind === 'neck') {
      out.lerp(COAT_PALETTE.sooty, smoothstep(1.6, 2.0, worldPos.y) * 0.35 + smoothstep(1.4, 1.2, worldPos.y) * 0.25);
      out.lerp(
        COAT_PALETTE.light,
        smoothstep(0.6, 0.7, valueNoise3d(worldPos.x * 12, worldPos.y * 12 + 5, worldPos.z * 12)) * 0.2,
      );
    } else if (tag.kind === 'head') {
      out.lerp(COAT_PALETTE.muzzle, smoothstep(0.3, 0.44, localPos.z));
      out.lerp(COAT_PALETTE.sooty, smoothstep(0.02, 0.1, localPos.y) * smoothstep(0.2, 0.0, localPos.z) * 0.3);
    } else if (tag.kind === 'ear') out.lerp(COAT_PALETTE.black, smoothstep(0.07, 0.12, localPos.y));
    else if (legIndex >= 0) out.lerp(COAT_PALETTE.black, smoothstep(0.9, 0.64, worldPos.y)); // black points from above the knee
    if (legIndex >= 0 && worldPos.y < sockHeight) out.copy(COAT_PALETTE.white);
    return;
  }
  if (paint === horsePaints.points) {
    out.copy(legIndex >= 0 && worldPos.y < sockHeight ? COAT_PALETTE.white : COAT_PALETTE.black);
    return;
  }
  if (paint === horsePaints.hoof) {
    out
      .copy(SOCK_HEIGHTS[legIndex] > 0 ? COAT_PALETTE.horn : COAT_PALETTE.hornDark)
      .multiplyScalar(0.9 + valueNoise3d(Math.atan2(localPos.x, localPos.z) * 4, 0, legIndex) * 0.2);
    return;
  }
  if (paint === horsePaints.muzzle) {
    out
      .copy(COAT_PALETTE.muzzle)
      .lerp(
        COAT_PALETTE.nose,
        smoothstep(0.5, 0.8, valueNoise3d(localPos.x * 40, localPos.y * 40, localPos.z * 40)) * 0.6,
      );
    return;
  }
  const baseColor = (paint as THREE.MeshStandardMaterial).color;
  out.copy(baseColor);
  if (paint === horsePaints.leather || paint === horsePaints.tack)
    out.multiplyScalar(0.9 + valueNoise3d(localPos.x * 30, localPos.y * 30, localPos.z * 30) * 0.2);
  else if (paint === horsePaints.cloth || paint === horsePaints.wool)
    out.multiplyScalar(0.88 + valueNoise3d(localPos.x * 60, localPos.y * 60, localPos.z * 60) * 0.18);
  else if (paint === horsePaints.roll)
    out.multiplyScalar(
      0.8 + 0.2 * Math.sin(Math.atan2(localPos.y - 0.385, localPos.z + 0.33) * 3 + localPos.x * 6) ** 2,
    );
}

/** Merge each bone group's static parts into one mesh per material class, with the paint baked into vertex colours. */
export function bakePaint(root: THREE.Object3D, groupTags: Map<THREE.Object3D, BoneGroupTag>) {
  root.updateMatrixWorld(true);
  const groups: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) groups.push(object);
  });
  const vertex = new THREE.Vector3(),
    localPos = new THREE.Vector3(),
    worldPos = new THREE.Vector3(),
    color = new THREE.Color();
  for (const group of groups) {
    const tag = groupTags.get(group) ?? { kind: 'body' };
    const geometriesByClass = new Map<MaterialClass, THREE.BufferGeometry[]>();
    for (const mesh of group.children.slice() as THREE.Mesh[]) {
      if (!mesh.isMesh) continue;
      const paint = mesh.material as THREE.Material,
        materialClass = MATERIAL_CLASS_OF_PAINT.get(paint);
      if (!materialClass) continue;
      mesh.updateMatrix();
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      const keptAttributes =
        materialClass === 'hair' ? ['position', 'normal', 'color', 'aSway', 'aPhase'] : ['position', 'normal'];
      for (const attributeName of Object.keys(geometry.attributes))
        if (!keptAttributes.includes(attributeName)) geometry.deleteAttribute(attributeName);
      if (materialClass !== 'hair' && materialClass !== 'eye') {
        const positions = geometry.attributes.position,
          colors = new Float32Array(positions.count * 3);
        for (let i = 0; i < positions.count; i++) {
          vertex.fromBufferAttribute(positions, i);
          localPos.copy(vertex).applyMatrix4(mesh.matrix);
          worldPos.copy(vertex).applyMatrix4(mesh.matrixWorld);
          paintVertex(paint, tag, localPos, worldPos, color);
          colors.set([color.r, color.g, color.b], i * 3);
        }
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      geometry.applyMatrix4(mesh.matrix);
      if (!geometriesByClass.has(materialClass)) geometriesByClass.set(materialClass, []);
      geometriesByClass.get(materialClass)!.push(geometry);
      group.remove(mesh);
    }
    for (const [materialClass, geometries] of geometriesByClass) {
      const mergedMesh = new THREE.Mesh(mergeGeometries(geometries), BAKED_MATERIALS[materialClass]);
      mergedMesh.castShadow = materialClass !== 'eye';
      group.add(mergedMesh);
    }
  }
}
