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

const _c = new THREE.Color();
const _e = new THREE.Color();
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

/** Rim light parameters per material, recorded by addRim() (body.ts) so merged parts keep their rim. */
export function rimOf(m: THREE.Material): THREE.Color | null {
  return (m.userData.rim as THREE.Color | undefined) ?? null;
}

const palettes = new Map<string, THREE.MeshStandardMaterial>();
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
    const hit = palettes.get(key);
    if (hit) return hit;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute vec4 aMat;\nattribute vec3 aEmis;\nattribute vec3 aRim;\nvarying vec4 vMat;\nvarying vec3 vEmis;\nvarying vec3 vRim;\n' +
      sh.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\n vMat = aMat; vEmis = aEmis; vRim = aRim;',
      );
    sh.fragmentShader =
      'varying vec4 vMat;\nvarying vec3 vEmis;\nvarying vec3 vRim;\n' +
      sh.fragmentShader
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
  m.customProgramCacheKey = () => 'palette';
  m.userData.palette = true;
  if (shared) palettes.set(key, m);
  return m;
}

/** Can this material's look be expressed by the palette material? */
function paletteable(m: THREE.Material) {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || (s as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return false;
  if (
    s.transparent ||
    s.opacity < 1 ||
    s.alphaTest > 0 ||
    s.map ||
    s.emissiveMap ||
    s.normalMap ||
    s.roughnessMap ||
    s.metalnessMap ||
    s.alphaMap ||
    s.aoMap
  )
    return false;
  if (s.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && !rimOf(s)) return false; // custom shader we can't reproduce
  if (s.wireframe || !s.colorWrite || !s.depthWrite) return false;
  return true;
}

/**
 * A copy of `geo` transformed by `matrix`, non-indexed, with position + normal and the palette attributes
 * for material `mat` (flat-shaded materials get face normals baked in).
 */
function bakePalette(
  geo: THREE.BufferGeometry,
  mat: THREE.MeshStandardMaterial,
  matrix: THREE.Matrix4,
  flash: boolean,
) {
  return paletteAttrs(strip(geo, matrix, mat.flatShading, mat.vertexColors), mat, flash);
}

/** Write the palette attributes for material `mat` into `g` (in place; its vertex colours are multiplied in). */
export function paletteAttrs(g: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, flash: boolean) {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3),
    am = new Float32Array(n * 4),
    em = new Float32Array(n * 3),
    rim = new Float32Array(n * 3);
  _c.copy(mat.color);
  _e.copy(mat.emissive).multiplyScalar(mat.emissiveIntensity);
  const r = rimOf(mat);
  const vc = mat.vertexColors ? g.attributes.color : null;
  for (let i = 0; i < n; i++) {
    const vr = vc ? vc.getX(i) : 1,
      vg = vc ? vc.getY(i) : 1,
      vb = vc ? vc.getZ(i) : 1;
    col[i * 3] = _c.r * vr;
    col[i * 3 + 1] = _c.g * vg;
    col[i * 3 + 2] = _c.b * vb;
    am[i * 4] = mat.roughness;
    am[i * 4 + 1] = mat.metalness;
    am[i * 4 + 2] = flash ? 1 : 0;
    am[i * 4 + 3] = 0;
    em[i * 3] = _e.r;
    em[i * 3 + 1] = _e.g;
    em[i * 3 + 2] = _e.b;
    if (r) {
      rim[i * 3] = r.r;
      rim[i * 3 + 1] = r.g;
      rim[i * 3 + 2] = r.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(am, 4));
  g.setAttribute('aEmis', new THREE.BufferAttribute(em, 3));
  g.setAttribute('aRim', new THREE.BufferAttribute(rim, 3));
  return g;
}

/** Non-indexed copy with only position, normal (and colour if asked), transformed. */
function strip(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, flat: boolean, keepColor = false) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes))
    if (k !== 'position' && k !== 'normal' && !(keepColor && k === 'color')) g.deleteAttribute(k);
  if (keepColor && !g.attributes.color)
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  g.morphAttributes = {};
  g.clearGroups();
  g.applyMatrix4(matrix);
  if (flat || !g.attributes.normal) {
    g.deleteAttribute('normal');
    g.computeVertexNormals(); // non-indexed: these are the face normals, i.e. flat shading
  }
  return g;
}

function skinAttrs(g: THREE.BufferGeometry, bone: number) {
  const n = g.attributes.position.count;
  const si = new Uint16Array(n * 4),
    sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    si[i * 4] = bone;
    sw[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
}

export interface MergeOpts {
  /** Meshes to leave alone (animated on their own, toggled, swapped...). Their children are still merged. */
  keep?: (m: THREE.Mesh) => boolean;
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
function collect(root: THREE.Object3D, keep?: (m: THREE.Mesh) => boolean) {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh) return;
    if (m.userData.xray || !m.visible || Array.isArray(m.material)) return;
    if (m.children.length || keep?.(m)) return;
    if (!m.geometry.attributes.position || m.geometry.attributes.position.count === 0) return;
    if (m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const mat = m.material as THREE.Material;
    if (paletteable(mat)) list.push(m);
    else if (
      (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial &&
      !(mat as THREE.MeshBasicMaterial).map &&
      !(mat as THREE.MeshBasicMaterial).alphaMap
    )
      list.push(m);
  });
  return list;
}

/**
 * Merge an animated model into skinned meshes driven by its own joints (see the file comment).
 * Call once the model is fully built, with every joint at its rest pose. Hiding a joint (visible = false)
 * still hides the parts that hang from it.
 */
export function skinMerge(root: THREE.Object3D, opts: MergeOpts = {}): Merged {
  const parts = collect(root, opts.keep);
  const out: Merged = { lit: [], palettes: [], unlit: [] };
  if (parts.length < 2) return out;
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const bones: THREE.Object3D[] = [];
  const index = new Map<THREE.Object3D, number>();
  const boneOf = (o: THREE.Object3D) => {
    let i = index.get(o);
    if (i === undefined) {
      i = bones.length;
      bones.push(o);
      index.set(o, i);
    }
    return i;
  };
  type Bucket = { geos: THREE.BufferGeometry[]; shadow: boolean; receive: boolean };
  const lit = new Map<THREE.Side, Bucket>();
  const unlit = new Map<THREE.Material, Bucket>();
  for (const m of parts) {
    const parent = m.parent!;
    const bi = boneOf(parent);
    // into root space (the bind pose)
    _m.multiplyMatrices(_inv, m.matrixWorld);
    const mat = m.material as THREE.Material;
    let g: THREE.BufferGeometry, bucket: Bucket | undefined;
    if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      g = strip(m.geometry, _m, false, mat.vertexColors);
      bucket = unlit.get(mat);
      if (!bucket) unlit.set(mat, (bucket = { geos: [], shadow: false, receive: false }));
    } else {
      g = bakePalette(m.geometry, mat as THREE.MeshStandardMaterial, _m, !!opts.flash?.has(mat));
      bucket = lit.get(mat.side);
      if (!bucket) lit.set(mat.side, (bucket = { geos: [], shadow: false, receive: false }));
    }
    skinAttrs(g, bi);
    bucket.geos.push(g);
    bucket.shadow ||= m.castShadow;
    bucket.receive ||= m.receiveShadow;
    parent.remove(m);
  }
  // bone inverses from the joints' current (rest) world matrices
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[]);
  const sk = skeleton as THREE.Skeleton & { update(): void };
  const update = sk.update.bind(sk);
  // a hidden joint hides what hangs from it: collapse its bone (degenerate triangles are never drawn)
  sk.update = () => {
    update();
    for (let i = 0; i < bones.length; i++) {
      let o: THREE.Object3D | null = bones[i];
      while (o && o !== root) {
        if (!o.visible) break;
        o = o.parent;
      }
      if (o && o !== root) sk.boneMatrices?.fill(0, i * 16, i * 16 + 16);
    }
  };
  const slack = opts.slack ?? 1.4;
  const make = (geos: THREE.BufferGeometry[], mat: THREE.Material, b: Bucket) => {
    const geo = mergeGeometries(geos)!;
    geo.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.castShadow = b.shadow;
    mesh.receiveShadow = b.receive;
    root.add(mesh);
    mesh.bind(skeleton, root.matrixWorld);
    const s = geo.boundingSphere!;
    mesh.boundingSphere = new THREE.Sphere(s.center.clone(), s.radius * slack + 0.05);
    return mesh;
  };
  for (const [side, b] of lit) {
    const mat = paletteMaterial(side, !opts.own);
    out.palettes.push(mat);
    out.lit.push(make(b.geos, mat, b));
  }
  for (const [mat, b] of unlit) out.unlit.push(make(b.geos, mat, b));
  return out;
}

/**
 * Merge a static group (it may move or be hidden as a whole) into one palette mesh plus one mesh per
 * unlit material, in the group's own space. Meshes for which `keep` is true stay as they are.
 */
export function staticMerge(group: THREE.Object3D, opts: Pick<MergeOpts, 'keep' | 'own' | 'flash'> = {}): Merged {
  const parts = collect(group, opts.keep);
  const out: Merged = { lit: [], palettes: [], unlit: [] };
  if (parts.length < 2) return out;
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  type Bucket = { geos: THREE.BufferGeometry[]; shadow: boolean; receive: boolean };
  const lit = new Map<THREE.Side, Bucket>();
  const unlit = new Map<THREE.Material, Bucket>();
  for (const m of parts) {
    _m.multiplyMatrices(_inv, m.matrixWorld);
    const mat = m.material as THREE.Material;
    let g: THREE.BufferGeometry, bucket: Bucket | undefined;
    if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      g = strip(m.geometry, _m, false, mat.vertexColors);
      bucket = unlit.get(mat);
      if (!bucket) unlit.set(mat, (bucket = { geos: [], shadow: false, receive: false }));
    } else {
      g = bakePalette(m.geometry, mat as THREE.MeshStandardMaterial, _m, !!opts.flash?.has(mat));
      bucket = lit.get(mat.side);
      if (!bucket) lit.set(mat.side, (bucket = { geos: [], shadow: false, receive: false }));
    }
    bucket.geos.push(g);
    bucket.shadow ||= m.castShadow;
    bucket.receive ||= m.receiveShadow;
    m.parent!.remove(m);
  }
  const make = (geos: THREE.BufferGeometry[], mat: THREE.Material, b: Bucket) => {
    const mesh = new THREE.Mesh(mergeGeometries(geos)!, mat);
    mesh.castShadow = b.shadow;
    mesh.receiveShadow = b.receive;
    group.add(mesh);
    return mesh;
  };
  for (const [side, b] of lit) {
    const mat = paletteMaterial(side, !opts.own);
    out.palettes.push(mat);
    out.lit.push(make(b.geos, mat, b));
  }
  for (const [mat, b] of unlit) out.unlit.push(make(b.geos, mat, b));
  return out;
}

/**
 * Merge the direct mesh children of each group under `root` per material (keeping the original
 * materials, so code that tints or fades them still works). For props whose materials are animated.
 */
export function mergeByMaterial(root: THREE.Object3D, keep?: (m: THREE.Mesh) => boolean) {
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) groups.push(o);
  });
  for (const g of groups) {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of g.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || m.children.length || Array.isArray(m.material) || !m.visible || keep?.(m)) continue;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh) continue;
      const mat = m.material as THREE.Material;
      if ((mat as THREE.MeshStandardMaterial).map || (mat as THREE.MeshStandardMaterial).alphaMap) continue; // UVs are dropped
      let l = byMat.get(mat);
      if (!l) byMat.set(mat, (l = []));
      l.push(m);
    }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        return strip(m.geometry, m.matrix, false, mat.vertexColors);
      });
      const merged = new THREE.Mesh(mergeGeometries(geos)!, mat);
      merged.castShadow = list.some((m) => m.castShadow);
      merged.receiveShadow = list.some((m) => m.receiveShadow);
      merged.renderOrder = list[0].renderOrder;
      for (const m of list) g.remove(m);
      g.add(merged);
    }
  }
}
