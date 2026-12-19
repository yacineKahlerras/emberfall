// PartList: collects coloured gear parts by material kind and merges them, plus small geometry helpers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Gear geometry. Parts are collected by kind (one material each) and merged, so a whole sword or a
 * whole set of pauldrons costs one draw call per material instead of one per rivet.
 */
export type Vec3Tuple = [number, number, number];
const scratchMatrix = new THREE.Matrix4(),
  scratchQuaternion = new THREE.Quaternion(),
  scratchEuler = new THREE.Euler(),
  scratchColor = new THREE.Color();
const scratchVector = new THREE.Vector3(),
  scratchScale = new THREE.Vector3();

export class PartList<K extends string = string> {
  private partsByKind = new Map<K, THREE.BufferGeometry[]>();
  constructor(private shouldBakeOcclusion = true) {}

  /** Add a part. `rot` is an Euler (XYZ) or a quaternion; `pre` is applied to the geometry first. */
  add(
    kind: K,
    shape: THREE.BufferGeometry,
    color: number | THREE.Color,
    position: Vec3Tuple = [0, 0, 0],
    rotation: Vec3Tuple | THREE.Quaternion = [0, 0, 0],
    scale: Vec3Tuple = [1, 1, 1],
    preTransform?: THREE.Matrix4,
  ) {
    let geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    for (const attributeName of Object.keys(geometry.attributes))
      if (attributeName !== 'position' && attributeName !== 'normal') geometry.deleteAttribute(attributeName);
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    if (preTransform) geometry.applyMatrix4(preTransform);
    if (Array.isArray(rotation))
      scratchQuaternion.setFromEuler(scratchEuler.set(rotation[0], rotation[1], rotation[2]));
    else scratchQuaternion.copy(rotation);
    scratchMatrix.compose(scratchVector.set(...position), scratchQuaternion, scratchScale.set(...scale));
    geometry.applyMatrix4(scratchMatrix);
    if (typeof color === 'number') scratchColor.set(color);
    else scratchColor.copy(color);
    const vertexCount = geometry.attributes.position.count,
      normals = geometry.attributes.normal;
    const colors = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) {
      // the same baked sky light as the body kit: undersides a touch darker
      const occlusion = this.shouldBakeOcclusion ? 0.78 + 0.22 * (normals.getY(i) * 0.5 + 0.5) : 1;
      colors[i * 3] = scratchColor.r * occlusion;
      colors[i * 3 + 1] = scratchColor.g * occlusion;
      colors[i * 3 + 2] = scratchColor.b * occlusion;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    let list = this.partsByKind.get(kind);
    if (!list) this.partsByKind.set(kind, (list = []));
    list.push(geometry);
    if (shape !== geometry && !shape.userData.keep) shape.dispose();
    return geometry;
  }

  /** Raw, already-placed geometry (position + normal). */
  raw(kind: K, geometry: THREE.BufferGeometry, color: number | THREE.Color) {
    return this.add(kind, geometry, color);
  }

  /** Run `fn` over every vertex of a kind (bending parts onto a curved surface, say). */
  map(kind: K, visitVertex: (v: THREE.Vector3) => void) {
    for (const geometry of this.partsByKind.get(kind) ?? []) {
      const positions = geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i++) {
        scratchVector.fromBufferAttribute(positions, i);
        visitVertex(scratchVector);
        positions.setXYZ(i, scratchVector.x, scratchVector.y, scratchVector.z);
      }
      geometry.computeVertexNormals();
    }
  }

  /** One merged geometry for a kind, or an empty one. The parts are consumed. */
  take(kind: K): THREE.BufferGeometry {
    const list = this.partsByKind.get(kind);
    this.partsByKind.delete(kind);
    if (!list?.length) return emptyGeometry();
    const merged = list.length === 1 ? list[0] : mergeGeometries(list)!;
    if (list.length > 1) for (const part of list) part.dispose();
    merged.computeBoundingSphere();
    return merged;
  }
}

export function emptyGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute([], 3));
  return geometry;
}

/** Orientation that turns a part's +Y axis to point along `dir`. */
export const orientYAlong = (x: number, y: number, z: number) =>
  new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());
