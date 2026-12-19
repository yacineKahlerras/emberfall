// BodyKit: collects coloured body parts on bones, then merges them into one skinned mesh per material kind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { easeInOut } from '../../core/math';
import type { BoneBlend, MaterialKind } from './types';

/** Collects body parts (geometry, bone, colour, material kind) and binds them all to the skeleton at the end. */
export class BodyKit {
  private parts: { bone: THREE.Bone; geometry: THREE.BufferGeometry; kind: MaterialKind; blend?: BoneBlend }[] = [];
  private matrix = new THREE.Matrix4();
  private color = new THREE.Color();

  add(
    bone: THREE.Bone,
    shape: THREE.BufferGeometry,
    color: number,
    kind: MaterialKind,
    position: [number, number, number],
    rotation: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    blend?: BoneBlend,
  ) {
    const geometry = shape.clone();
    this.matrix.compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2])),
      new THREE.Vector3(...scale),
    );
    geometry.applyMatrix4(this.matrix);
    this.color.set(color);
    const vertexCount = geometry.attributes.position.count;
    const colors = new Float32Array(vertexCount * 3);
    const normals = geometry.attributes.normal;
    for (let i = 0; i < vertexCount; i++) {
      // baked "sky light": undersides a little darker, which reads as ambient occlusion
      const occlusion = kind === 'glow' ? 1 : 0.78 + 0.22 * (normals.getY(i) * 0.5 + 0.5);
      colors[i * 3] = this.color.r * occlusion;
      colors[i * 3 + 1] = this.color.g * occlusion;
      colors[i * 3 + 2] = this.color.b * occlusion;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push({ bone, geometry, kind, blend });
  }

  /** Bind everything to the skeleton. The root must be at the origin, unscaled. */
  build(root: THREE.Object3D, materials: Record<MaterialKind, THREE.Material>) {
    root.updateMatrixWorld(true);
    const bones: THREE.Bone[] = [];
    root.traverse((object) => {
      if ((object as THREE.Bone).isBone) bones.push(object as THREE.Bone);
    });
    const index = new Map(bones.map((blendBoneIndex, i) => [blendBoneIndex, i]));
    const byKind: Record<MaterialKind, THREE.BufferGeometry[]> = { matte: [], metal: [], glow: [], cloth: [] };
    for (const { bone, geometry, kind, blend } of this.parts) {
      const vertexCount = geometry.attributes.position.count;
      const skinIndices = new Uint16Array(vertexCount * 4),
        skinWeights = new Float32Array(vertexCount * 4);
      const positions = geometry.attributes.position;
      const boneIndex = index.get(bone)!,
        blendBoneIndex = blend ? index.get(blend.to)! : 0;
      for (let i = 0; i < vertexCount; i++) {
        let weight = 0;
        if (blend) {
          const y = positions.getY(i);
          const blendProgress = Math.min(1, Math.max(0, (y - blend.from) / (blend.until - blend.from)));
          weight = easeInOut(blendProgress) * (blend.max ?? 1);
        }
        skinIndices[i * 4] = boneIndex;
        skinWeights[i * 4] = 1 - weight;
        skinIndices[i * 4 + 1] = blendBoneIndex;
        skinWeights[i * 4 + 1] = weight;
      }
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      geometry.applyMatrix4(bone.matrixWorld);
      byKind[kind].push(geometry);
    }
    const skeleton = new THREE.Skeleton(bones);
    const meshes: THREE.SkinnedMesh[] = [];
    byKind.matte.push(...byKind.cloth);
    for (const kind of ['matte', 'metal', 'glow'] as MaterialKind[]) {
      if (!byKind[kind].length) continue;
      const mesh = new THREE.SkinnedMesh(mergeGeometries(byKind[kind]), materials[kind]);
      mesh.castShadow = kind !== 'glow';
      mesh.receiveShadow = kind !== 'glow';
      root.add(mesh);
      mesh.bind(skeleton);
      // a generous fixed bound: poses never leave it, and culling stays cheap
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
      meshes.push(mesh);
    }
    return meshes;
  }
}
