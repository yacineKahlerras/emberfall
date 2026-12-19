// A pool of short-lived particles drawn as one instanced mesh: spawn them, and they fly, fall,
// bounce, spin, shrink and recycle themselves.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { heightAt } from '../../world/layout';

// ---------- Particle pools ----------
export interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  color: THREE.Color;
  gravity: number;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  drag: number;
  floor: boolean;
  grow: boolean;
}

/** Mark the first `length` values of an attribute for upload; the rest are past the draw count. */
function uploadFirst(attribute: THREE.BufferAttribute, length: number) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, length);
  attribute.needsUpdate = true;
}

export class ParticlePool {
  mesh: THREE.InstancedMesh;
  items: Particle[] = [];
  private matrix = new THREE.Matrix4();
  private quaternion = new THREE.Quaternion();
  private scale = new THREE.Vector3();
  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    public max: number,
    shadows = false,
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.setColorAt(0, new THREE.Color());
    scene.add(this.mesh);
  }
  private free: Particle[] = [];
  spawn(options: Partial<Particle> & { pos: THREE.Vector3 }) {
    if (this.items.length >= this.max) this.free.push(this.items.shift()!);
    const life = options.life ?? 0.6;
    const particle = this.free.pop() ?? {
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      max: 0,
      size: 0,
      color: new THREE.Color(),
      gravity: 0,
      spin: new THREE.Vector3(),
      rot: new THREE.Euler(),
      drag: 0,
      floor: false,
      grow: false,
    };
    particle.pos.copy(options.pos);
    if (options.vel) particle.vel.copy(options.vel);
    else particle.vel.set(0, 0, 0);
    particle.life = particle.max = life;
    particle.size = options.size ?? 0.1;
    if (options.color) particle.color.copy(options.color);
    else particle.color.setRGB(1, 1, 1);
    particle.gravity = options.gravity ?? 0;
    if (options.spin) particle.spin.copy(options.spin);
    else particle.spin.set(range(-8, 8), range(-8, 8), range(-8, 8));
    particle.rot.set(rng() * 6, rng() * 6, 0);
    particle.drag = options.drag ?? 1.5;
    particle.floor = options.floor ?? false;
    particle.grow = options.grow ?? false;
    this.items.push(particle);
  }
  update(dt: number) {
    let count = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const particle = this.items[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        this.free.push(particle);
        this.items.splice(i, 1);
        continue;
      }
      particle.vel.y -= particle.gravity * dt;
      particle.vel.multiplyScalar(Math.max(0, 1 - particle.drag * dt));
      particle.pos.addScaledVector(particle.vel, dt);
      if (particle.floor) {
        const groundY = heightAt(particle.pos.x, particle.pos.z) + particle.size * 0.5;
        if (particle.pos.y < groundY) {
          particle.pos.y = groundY;
          particle.vel.y *= -0.3;
          particle.vel.x *= 0.6;
          particle.vel.z *= 0.6;
          particle.spin.multiplyScalar(0.6);
        }
      }
      particle.rot.x += particle.spin.x * dt;
      particle.rot.y += particle.spin.y * dt;
      particle.rot.z += particle.spin.z * dt;
    }
    for (const particle of this.items) {
      const lifeLeft = particle.life / particle.max;
      const scale =
        particle.size *
        (particle.grow
          ? (1 + (1 - lifeLeft) * 3) * Math.min(1, lifeLeft * 4)
          : particle.floor
            ? Math.min(1, lifeLeft * 3)
            : lifeLeft);
      this.quaternion.setFromEuler(particle.rot);
      this.scale.set(scale, scale, scale);
      this.matrix.compose(particle.pos, this.quaternion, this.scale);
      this.mesh.setMatrixAt(count, this.matrix);
      this.mesh.setColorAt(count, particle.color);
      count++;
    }
    this.mesh.count = count;
    // upload only the live instances (nothing at all when the pool is empty: none are drawn)
    if (count === 0) return;
    uploadFirst(this.mesh.instanceMatrix, count * 16);
    if (this.mesh.instanceColor) uploadFirst(this.mesh.instanceColor, count * 3);
  }
}
