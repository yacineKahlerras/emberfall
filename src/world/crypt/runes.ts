/** The glowing blue rune strokes of the tomb, gathered from every room and merged into one mesh. */
import * as THREE from 'three';
import { hdrColor } from '../../core/batch';

export const runeMaterial = new THREE.MeshBasicMaterial({ color: hdrColor(0x4ab8ff, 2.2), toneMapped: false });
export const runeGeometries: THREE.BufferGeometry[] = [];
export const addRuneBox = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
) => {
  const geometry = new THREE.BoxGeometry(w, h, d);
  geometry.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  runeGeometries.push(geometry);
};

export function mergeGeometryParts(parts: THREE.BufferGeometry[]) {
  const merged = new THREE.BufferGeometry();
  const positions: number[] = [],
    normals: number[] = [];
  for (const part of parts) {
    const flat = part.index ? part.toNonIndexed() : part;
    const partPositions = flat.attributes.position.array,
      partNormals = flat.attributes.normal.array;
    for (let i = 0; i < partPositions.length; i++) {
      positions.push(partPositions[i]);
      normals.push(partNormals[i]);
    }
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

/** All the rune strokes as one glowing mesh. */
export function buildRuneMesh() {
  return new THREE.Mesh(mergeGeometryParts(runeGeometries), runeMaterial);
}
