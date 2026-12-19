import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Draw-call merging for rigid, jointed models (animals, monsters, props).
 *
 * Every lit part is baked into ONE geometry with its colour, roughness, metalness, emissive glow and
 * rim light stored per vertex, drawn with a "palette" MeshStandardMaterial that reads them back. For
 * animated models the joints (the groups the parts hang from) become the bones of a SkinnedMesh, each
 * vertex fully weighted to its joint: the joints keep animating exactly as before (same Object3Ds,
 * same rotations), but the whole model is a single draw call instead of one per (joint, material).
 *
 * Unlit (MeshBasicMaterial) parts are merged per material, so code that animates that material's
 * colour still works. Transparent, textured, shader or explicitly kept meshes stay as they are.
 */

const _diffuse = new THREE.Color();
const _emissive = new THREE.Color();
const _partToRoot = new THREE.Matrix4();
const _rootInverse = new THREE.Matrix4();

/** Rim light parameters per material, recorded by addRim() (body.ts) so merged parts keep their rim. */
export function rimOf(material: THREE.Material): THREE.Color | null {
  return (material.userData.rim as THREE.Color | undefined) ?? null;
}

const sharedPalettes = new Map<string, THREE.MeshStandardMaterial>();
/**
 * A palette material: diffuse from vertex colours, roughness/metalness/flash-mask from `aMat`,
 * baked emissive from `aEmis`, rim light from `aRim`. The material's own emissive (hit flashes)
 * is multiplied by the per-vertex flash mask, so only the parts that used to flash do.
 * `shared` instances are reused (critters that never flash); otherwise a fresh instance that
 * still shares the compiled program.
 */
export function paletteMaterial(side: THREE.Side = THREE.FrontSide, shared = true) {
  const key = `pal${side}`;
  if (shared) {
    const cached = sharedPalettes.get(key);
    if (cached) return cached;
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 aMat;\nattribute vec3 aEmis;\nattribute vec3 aRim;\nvarying vec4 vMat;\nvarying vec3 vEmis;\nvarying vec3 vRim;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\n vMat = aMat; vEmis = aEmis; vRim = aRim;',
      );
    shader.fragmentShader =
      'varying vec4 vMat;\nvarying vec3 vEmis;\nvarying vec3 vRim;\n' +
      shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vMat.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vMat.y;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance = totalEmissiveRadiance * vMat.z + vEmis;',
        )
        .replace(
          '#include <opaque_fragment>',
          `{ float rimK = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
           outgoingLight += vRim * rimK * diffuseColor.rgb; }
         #include <opaque_fragment>`,
        );
  };
  material.customProgramCacheKey = () => 'palette';
  material.userData.palette = true;
  if (shared) sharedPalettes.set(key, material);
  return material;
}

/** Can this material's look be expressed by the palette material? */
function isPaletteable(material: THREE.Material) {
  const standard = material as THREE.MeshStandardMaterial;
  if (!standard.isMeshStandardMaterial || (standard as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return false;
  if (
    standard.transparent ||
    standard.opacity < 1 ||
    standard.alphaTest > 0 ||
    standard.map ||
    standard.emissiveMap ||
    standard.normalMap ||
    standard.roughnessMap ||
    standard.metalnessMap ||
    standard.alphaMap ||
    standard.aoMap
  )
    return false;
  if (standard.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && !rimOf(standard)) return false; // custom shader we can't reproduce
  if (standard.wireframe || !standard.colorWrite || !standard.depthWrite) return false;
  return true;
}

/**
 * A copy of `geometry` transformed by `matrix`, non-indexed, with position + normal and the palette attributes
 * for `material` (flat-shaded materials get face normals baked in).
 */
function bakePalette(
  geometry: THREE.BufferGeometry,
  material: THREE.MeshStandardMaterial,
  matrix: THREE.Matrix4,
  flash: boolean,
) {
  return paletteAttrs(stripGeometry(geometry, matrix, material.flatShading, material.vertexColors), material, flash);
}

/** Write the palette attributes for `material` into `geometry` (in place; its vertex colours are multiplied in). */
export function paletteAttrs(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, flash: boolean) {
  const vertexCount = geometry.attributes.position.count;
  const colors = new Float32Array(vertexCount * 3),
    materialParams = new Float32Array(vertexCount * 4),
    emissive = new Float32Array(vertexCount * 3),
    rimLight = new Float32Array(vertexCount * 3);
  _diffuse.copy(material.color);
  _emissive.copy(material.emissive).multiplyScalar(material.emissiveIntensity);
  const rim = rimOf(material);
  const vertexColors = material.vertexColors ? geometry.attributes.color : null;
  for (let i = 0; i < vertexCount; i++) {
    const vertexRed = vertexColors ? vertexColors.getX(i) : 1,
      vertexGreen = vertexColors ? vertexColors.getY(i) : 1,
      vertexBlue = vertexColors ? vertexColors.getZ(i) : 1;
    colors[i * 3] = _diffuse.r * vertexRed;
    colors[i * 3 + 1] = _diffuse.g * vertexGreen;
    colors[i * 3 + 2] = _diffuse.b * vertexBlue;
    materialParams[i * 4] = material.roughness;
    materialParams[i * 4 + 1] = material.metalness;
    materialParams[i * 4 + 2] = flash ? 1 : 0;
    materialParams[i * 4 + 3] = 0;
    emissive[i * 3] = _emissive.r;
    emissive[i * 3 + 1] = _emissive.g;
    emissive[i * 3 + 2] = _emissive.b;
    if (rim) {
      rimLight[i * 3] = rim.r;
      rimLight[i * 3 + 1] = rim.g;
      rimLight[i * 3 + 2] = rim.b;
    }
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aMat', new THREE.BufferAttribute(materialParams, 4));
  geometry.setAttribute('aEmis', new THREE.BufferAttribute(emissive, 3));
  geometry.setAttribute('aRim', new THREE.BufferAttribute(rimLight, 3));
  return geometry;
}

/** Non-indexed copy with only position, normal (and colour if asked), transformed. */
function stripGeometry(source: THREE.BufferGeometry, matrix: THREE.Matrix4, isFlatShaded: boolean, keepColor = false) {
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(geometry.attributes))
    if (name !== 'position' && name !== 'normal' && !(keepColor && name === 'color')) geometry.deleteAttribute(name);
  if (keepColor && !geometry.attributes.color)
    geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3),
    );
  geometry.morphAttributes = {};
  geometry.clearGroups();
  geometry.applyMatrix4(matrix);
  if (isFlatShaded || !geometry.attributes.normal) {
    geometry.deleteAttribute('normal');
    geometry.computeVertexNormals(); // non-indexed: these are the face normals, i.e. flat shading
  }
  return geometry;
}

function addSkinAttributes(geometry: THREE.BufferGeometry, bone: number) {
  const vertexCount = geometry.attributes.position.count;
  const skinIndices = new Uint16Array(vertexCount * 4),
    skinWeights = new Float32Array(vertexCount * 4);
  for (let i = 0; i < vertexCount; i++) {
    skinIndices[i * 4] = bone;
    skinWeights[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

export interface MergeOpts {
  /** Meshes to leave alone (animated on their own, toggled, swapped...). Their children are still merged. */
  keep?: (mesh: THREE.Mesh) => boolean;
  /** Lit materials whose parts react to the palette material's emissive (hit flash). Default: none. */
  flash?: Set<THREE.Material>;
  /** Give this model its own palette material (needed when it flashes). Default: a shared one. */
  own?: boolean;
  /** Bound radius multiplier for culling (joints swing parts outward). Default 1.4. */
  slack?: number;
}

export interface Merged {
  /** The lit palette mesh per material side (usually one), or null when nothing was lit. */
  lit: THREE.Mesh[];
  /** Palette materials created/used (for flashing). */
  palettes: THREE.MeshStandardMaterial[];
  /** Merged unlit meshes, one per original MeshBasicMaterial. */
  unlit: THREE.Mesh[];
}

/** Collect the mergeable leaf meshes under root. */
function collectMergeableMeshes(root: THREE.Object3D, keep?: (mesh: THREE.Mesh) => boolean) {
  const list: THREE.Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh)
      return;
    if (mesh.userData.xray || !mesh.visible || Array.isArray(mesh.material)) return;
    if (mesh.children.length || keep?.(mesh)) return;
    if (!mesh.geometry.attributes.position || mesh.geometry.attributes.position.count === 0) return;
    if (mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const material = mesh.material as THREE.Material;
    if (isPaletteable(material)) list.push(mesh);
    else if (
      (material as THREE.MeshBasicMaterial).isMeshBasicMaterial &&
      !(material as THREE.MeshBasicMaterial).map &&
      !(material as THREE.MeshBasicMaterial).alphaMap
    )
      list.push(mesh);
  });
  return list;
}

/**
 * Merge an animated model into skinned meshes driven by its own joints (see the file comment).
 * Call once the model is fully built, with every joint at its rest pose. Hiding a joint (visible = false)
 * still hides the parts that hang from it.
 */
export function skinMerge(root: THREE.Object3D, opts: MergeOpts = {}): Merged {
  const parts = collectMergeableMeshes(root, opts.keep);
  const out: Merged = { lit: [], palettes: [], unlit: [] };
  if (parts.length < 2) return out;
  root.updateMatrixWorld(true);
  _rootInverse.copy(root.matrixWorld).invert();
  const bones: THREE.Object3D[] = [];
  const boneIndices = new Map<THREE.Object3D, number>();
  const boneIndexOf = (joint: THREE.Object3D) => {
    let boneNumber = boneIndices.get(joint);
    if (boneNumber === undefined) {
      boneNumber = bones.length;
      bones.push(joint);
      boneIndices.set(joint, boneNumber);
    }
    return boneNumber;
  };
  type Bucket = { geometries: THREE.BufferGeometry[]; shadow: boolean; receive: boolean };
  const lit = new Map<THREE.Side, Bucket>();
  const unlit = new Map<THREE.Material, Bucket>();
  for (const mesh of parts) {
    const parent = mesh.parent!;
    const boneIndex = boneIndexOf(parent);
    // into root space (the bind pose)
    _partToRoot.multiplyMatrices(_rootInverse, mesh.matrixWorld);
    const material = mesh.material as THREE.Material;
    let geometry: THREE.BufferGeometry, bucket: Bucket | undefined;
    if ((material as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      geometry = stripGeometry(mesh.geometry, _partToRoot, false, material.vertexColors);
      bucket = unlit.get(material);
      if (!bucket) unlit.set(material, (bucket = { geometries: [], shadow: false, receive: false }));
    } else {
      geometry = bakePalette(
        mesh.geometry,
        material as THREE.MeshStandardMaterial,
        _partToRoot,
        !!opts.flash?.has(material),
      );
      bucket = lit.get(material.side);
      if (!bucket) lit.set(material.side, (bucket = { geometries: [], shadow: false, receive: false }));
    }
    addSkinAttributes(geometry, boneIndex);
    bucket.geometries.push(geometry);
    bucket.shadow ||= mesh.castShadow;
    bucket.receive ||= mesh.receiveShadow;
    parent.remove(mesh);
  }
  // bone inverses from the joints' current (rest) world matrices
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[]);
  const skeletonWithHook = skeleton as THREE.Skeleton & { update(): void };
  const updateBones = skeletonWithHook.update.bind(skeletonWithHook);
  // a hidden joint hides what hangs from it: collapse its bone (degenerate triangles are never drawn)
  skeletonWithHook.update = () => {
    updateBones();
    for (let boneNumber = 0; boneNumber < bones.length; boneNumber++) {
      let joint: THREE.Object3D | null = bones[boneNumber];
      while (joint && joint !== root) {
        if (!joint.visible) break;
        joint = joint.parent;
      }
      if (joint && joint !== root) skeletonWithHook.boneMatrices?.fill(0, boneNumber * 16, boneNumber * 16 + 16);
    }
  };
  const slack = opts.slack ?? 1.4;
  const makeSkinnedMesh = (geometries: THREE.BufferGeometry[], material: THREE.Material, bucket: Bucket) => {
    const merged = mergeGeometries(geometries)!;
    merged.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(merged, material);
    mesh.castShadow = bucket.shadow;
    mesh.receiveShadow = bucket.receive;
    root.add(mesh);
    mesh.bind(skeleton, root.matrixWorld);
    const sphere = merged.boundingSphere!;
    mesh.boundingSphere = new THREE.Sphere(sphere.center.clone(), sphere.radius * slack + 0.05);
    return mesh;
  };
  for (const [side, bucket] of lit) {
    const material = paletteMaterial(side, !opts.own);
    out.palettes.push(material);
    out.lit.push(makeSkinnedMesh(bucket.geometries, material, bucket));
  }
  for (const [material, bucket] of unlit) out.unlit.push(makeSkinnedMesh(bucket.geometries, material, bucket));
  return out;
}

/**
 * Merge a static group (it may move or be hidden as a whole) into one palette mesh plus one mesh per
 * unlit material, in the group's own space. Meshes for which `keep` is true stay as they are.
 */
export function staticMerge(group: THREE.Object3D, opts: Pick<MergeOpts, 'keep' | 'own' | 'flash'> = {}): Merged {
  const parts = collectMergeableMeshes(group, opts.keep);
  const out: Merged = { lit: [], palettes: [], unlit: [] };
  if (parts.length < 2) return out;
  group.updateMatrixWorld(true);
  _rootInverse.copy(group.matrixWorld).invert();
  type Bucket = { geometries: THREE.BufferGeometry[]; shadow: boolean; receive: boolean };
  const lit = new Map<THREE.Side, Bucket>();
  const unlit = new Map<THREE.Material, Bucket>();
  for (const mesh of parts) {
    _partToRoot.multiplyMatrices(_rootInverse, mesh.matrixWorld);
    const material = mesh.material as THREE.Material;
    let geometry: THREE.BufferGeometry, bucket: Bucket | undefined;
    if ((material as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      geometry = stripGeometry(mesh.geometry, _partToRoot, false, material.vertexColors);
      bucket = unlit.get(material);
      if (!bucket) unlit.set(material, (bucket = { geometries: [], shadow: false, receive: false }));
    } else {
      geometry = bakePalette(
        mesh.geometry,
        material as THREE.MeshStandardMaterial,
        _partToRoot,
        !!opts.flash?.has(material),
      );
      bucket = lit.get(material.side);
      if (!bucket) lit.set(material.side, (bucket = { geometries: [], shadow: false, receive: false }));
    }
    bucket.geometries.push(geometry);
    bucket.shadow ||= mesh.castShadow;
    bucket.receive ||= mesh.receiveShadow;
    mesh.parent!.remove(mesh);
  }
  const makeMesh = (geometries: THREE.BufferGeometry[], material: THREE.Material, bucket: Bucket) => {
    const mesh = new THREE.Mesh(mergeGeometries(geometries)!, material);
    mesh.castShadow = bucket.shadow;
    mesh.receiveShadow = bucket.receive;
    group.add(mesh);
    return mesh;
  };
  for (const [side, bucket] of lit) {
    const material = paletteMaterial(side, !opts.own);
    out.palettes.push(material);
    out.lit.push(makeMesh(bucket.geometries, material, bucket));
  }
  for (const [material, bucket] of unlit) out.unlit.push(makeMesh(bucket.geometries, material, bucket));
  return out;
}

/**
 * Merge the direct mesh children of each group under `root` per material (keeping the original
 * materials, so code that tints or fades them still works). For props whose materials are animated.
 */
export function mergeByMaterial(root: THREE.Object3D, keep?: (mesh: THREE.Mesh) => boolean) {
  const groups: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) groups.push(object);
  });
  for (const group of groups) {
    const meshesByMaterial = new Map<THREE.Material, THREE.Mesh[]>();
    for (const child of group.children) {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || mesh.children.length || Array.isArray(mesh.material) || !mesh.visible || keep?.(mesh))
        continue;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) continue;
      const material = mesh.material as THREE.Material;
      if ((material as THREE.MeshStandardMaterial).map || (material as THREE.MeshStandardMaterial).alphaMap) continue; // UVs are dropped
      let meshes = meshesByMaterial.get(material);
      if (!meshes) meshesByMaterial.set(material, (meshes = []));
      meshes.push(mesh);
    }
    for (const [material, sameMaterialMeshes] of meshesByMaterial) {
      if (sameMaterialMeshes.length < 2) continue;
      const geometries = sameMaterialMeshes.map((mesh) => {
        mesh.updateMatrix();
        return stripGeometry(mesh.geometry, mesh.matrix, false, material.vertexColors);
      });
      const merged = new THREE.Mesh(mergeGeometries(geometries)!, material);
      merged.castShadow = sameMaterialMeshes.some((mesh) => mesh.castShadow);
      merged.receiveShadow = sameMaterialMeshes.some((mesh) => mesh.receiveShadow);
      merged.renderOrder = sameMaterialMeshes[0].renderOrder;
      for (const mesh of sameMaterialMeshes) group.remove(mesh);
      group.add(merged);
    }
  }
}
