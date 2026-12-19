/** The glowing blue rune strokes of the tomb, gathered from every room and merged into one mesh. */
import * as THREE from 'three';
import { hdr } from '../../core/batch';

export const runeMat = new THREE.MeshBasicMaterial({ color: hdr(0x4ab8ff, 2.2), toneMapped: false });
export const runeGeos: THREE.BufferGeometry[] = [];
export const runeBox = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  runeGeos.push(g);
};

export function mergeParts(parts: THREE.BufferGeometry[]) {
  const g = new THREE.BufferGeometry();
  const pos: number[] = [],
    nor: number[] = [];
  for (const p of parts) {
    const q = p.index ? p.toNonIndexed() : p;
    const a = q.attributes.position.array,
      n = q.attributes.normal.array;
    for (let i = 0; i < a.length; i++) {
      pos.push(a[i]);
      nor.push(n[i]);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** All the rune strokes as one glowing mesh. */
export function buildRuneMesh() {
  return new THREE.Mesh(mergeParts(runeGeos), runeMat);
}
