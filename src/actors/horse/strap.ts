// A thin leather strap (reins, stirrup leathers) rebuilt every frame between two points.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { lerp } from '../../core/math';
import { strapMaterial } from './paints';

// scratch for Strap.set (straps are rebuilt one at a time)
const point = new THREE.Vector3(),
  ahead = new THREE.Vector3(),
  tangent = new THREE.Vector3(),
  side = new THREE.Vector3(),
  binormal = new THREE.Vector3();
/** The point `progress` of the way along a strap from `start` to `end`, sagging by `sag` in the middle. */
const pointAt = (start: THREE.Vector3, end: THREE.Vector3, sag: number, progress: number, out: THREE.Vector3) =>
  out.lerpVectors(start, end, progress).setY(lerp(start.y, end.y, progress) - sag * 4 * progress * (1 - progress));

/** A thin leather strap hung between two points (reins, stirrup leathers), rebuilt every frame. */
export class Strap {
  mesh: THREE.Mesh;
  private positions: THREE.BufferAttribute;
  private normals: THREE.BufferAttribute;
  constructor(
    private pointCount: number,
    private radius: number,
  ) {
    const geometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(pointCount * 9), 3);
    this.normals = new THREE.BufferAttribute(new Float32Array(pointCount * 9), 3);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', this.normals);
    const indices: number[] = [];
    for (let i = 0; i < pointCount - 1; i++)
      for (let k = 0; k < 3; k++) {
        const ringVertex = i * 3 + k,
          nextVertex = i * 3 + ((k + 1) % 3);
        indices.push(ringVertex, nextVertex, ringVertex + 3, nextVertex, nextVertex + 3, ringVertex + 3);
      }
    geometry.setIndex(indices);
    this.mesh = new THREE.Mesh(geometry, strapMaterial);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  set(start: THREE.Vector3, end: THREE.Vector3, sag: number) {
    for (let i = 0; i < this.pointCount; i++) {
      const progress = i / (this.pointCount - 1);
      pointAt(start, end, sag, progress, point);
      pointAt(start, end, sag, Math.min(1, progress + 0.02), ahead);
      pointAt(start, end, sag, Math.max(0, progress - 0.02), tangent);
      tangent.subVectors(ahead, tangent).normalize();
      side.set(0, 1, 0).cross(tangent);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      binormal.crossVectors(tangent, side);
      for (let j = 0; j < 3; j++) {
        const angle = (j / 3) * Math.PI * 2;
        const nx = side.x * Math.cos(angle) + binormal.x * Math.sin(angle),
          ny = side.y * Math.cos(angle) + binormal.y * Math.sin(angle),
          nz = side.z * Math.cos(angle) + binormal.z * Math.sin(angle);
        this.positions.setXYZ(
          i * 3 + j,
          point.x + nx * this.radius,
          point.y + ny * this.radius,
          point.z + nz * this.radius,
        );
        this.normals.setXYZ(i * 3 + j, nx, ny, nz);
      }
    }
    this.positions.needsUpdate = this.normals.needsUpdate = true;
  }
}
