// The glowing ribbon a swung blade leaves behind (the knight's sword, a galloping horse's streak).
import * as THREE from 'three';
import { scene } from '../../core/engine';

// ---------- Sword trail ----------
export class SwordTrail {
  private segmentCount = 16;
  private points: { base: THREE.Vector3; tip: THREE.Vector3; age: number }[] = [];
  private geometry = new THREE.BufferGeometry();
  private mesh: THREE.Mesh;
  color = new THREE.Color(0.7, 1.1, 2.0);
  constructor() {
    const vertexCount = this.segmentCount * 2;
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertexCount * 4), 4));
    const indices: number[] = [];
    for (let i = 0; i < this.segmentCount - 1; i++) {
      const a = i * 2,
        b = a + 1,
        c = a + 2,
        d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geometry.setIndex(indices);
    this.mesh = new THREE.Mesh(
      this.geometry,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  update(dt: number, base: THREE.Vector3, tip: THREE.Vector3, active: boolean) {
    for (const point of this.points) point.age += dt;
    if (active) this.points.unshift({ base: base.clone(), tip: tip.clone(), age: 0 });
    while (
      this.points.length > this.segmentCount ||
      (this.points.length && this.points[this.points.length - 1].age > 0.14)
    )
      this.points.pop();
    const positions = this.geometry.attributes.position as THREE.BufferAttribute;
    const colors = this.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < this.segmentCount; i++) {
      const point = this.points[Math.min(i, this.points.length - 1)];
      if (!point) {
        positions.setXYZ(i * 2, 0, -999, 0);
        positions.setXYZ(i * 2 + 1, 0, -999, 0);
        continue;
      }
      positions.setXYZ(i * 2, point.base.x, point.base.y, point.base.z);
      positions.setXYZ(i * 2 + 1, point.tip.x, point.tip.y, point.tip.z);
      const fade = i < this.points.length ? Math.max(0, 1 - point.age / 0.14) * (1 - i / this.segmentCount) : 0;
      colors.setXYZW(
        i * 2,
        this.color.r * fade * 0.2,
        this.color.g * fade * 0.2,
        this.color.b * fade * 0.2,
        fade * 0.2,
      );
      colors.setXYZW(i * 2 + 1, this.color.r * fade, this.color.g * fade, this.color.b * fade, fade);
    }
    positions.needsUpdate = colors.needsUpdate = true;
  }
}
