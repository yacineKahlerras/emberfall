// Birds circling overhead in a flock, flapping in bursts.
import * as THREE from 'three';
import { addPart } from '../add-part';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import { skinMerge } from '../merge';
import { critterMaterials } from './materials';
import { capsule, sphere } from './shapes';

// ---------- Birds circling overhead ----------
export class Flock {
  birds: {
    group: THREE.Group;
    leftWing: THREE.Object3D;
    rightWing: THREE.Object3D;
    phaseOffset: number;
    radius: number;
    height: number;
  }[] = [];
  private time = rng() * 100;
  constructor(
    private centerX: number,
    private centerZ: number,
    count: number,
    private radius: number,
    private height: number,
    private speed: number,
  ) {
    const bodyGeometry = capsule(0.06, 0.2);
    // swept wing: wide at the shoulder, pointed at the tip
    const wingGeometry = new THREE.BufferGeometry();
    wingGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, 0.09, 0, 0, -0.06, 0.24, 0.02, 0.02, 0.24, 0.02, 0.02, 0, 0, -0.06, 0.48, -0.01, -0.12],
        3,
      ),
    );
    wingGeometry.computeVertexNormals();
    const tailGeometry = new THREE.ConeGeometry(0.06, 0.14, 3).rotateX(-Math.PI / 2).scale(1, 0.2, 1);
    const wingMaterial = new THREE.MeshStandardMaterial({ color: 0x4a4540, side: THREE.DoubleSide, roughness: 0.8 });
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      addPart(group, bodyGeometry, critterMaterials.grey, 0, 0, 0, 1, 1, 1, Math.PI / 2);
      addPart(group, sphere(0.05), critterMaterials.grey, 0, 0.02, 0.14);
      addPart(group, tailGeometry, critterMaterials.grey, 0, 0, -0.2);
      const leftWing = new THREE.Group(),
        rightWing = new THREE.Group();
      addPart(leftWing, wingGeometry, wingMaterial, 0, 0, 0);
      addPart(rightWing, wingGeometry, wingMaterial, 0, 0, 0).scale.x = -1;
      group.add(leftWing, rightWing);
      skinMerge(group, { slack: 2.6 }); // wings swing out: a roomier bound
      group.traverse((object) => {
        object.castShadow = false;
      });
      scene.add(group);
      this.birds.push({
        group: group,
        leftWing: leftWing,
        rightWing: rightWing,
        phaseOffset: (i / count) * 1.2 + rng() * 0.3,
        radius: radius + range(-4, 4),
        height: Math.max(0, heightAt(centerX, centerZ)) + height + range(-3, 3),
      });
    }
  }
  private isShown = true;
  update(dt: number) {
    this.time += dt;
    const playerPos = game.player.position;
    const isNear = Math.abs(this.centerX - playerPos.x) < 140 && Math.abs(this.centerZ - playerPos.z) < 140;
    if (isNear !== this.isShown) {
      this.isShown = isNear;
      for (const bird of this.birds) {
        if (isNear) scene.add(bird.group);
        else bird.group.removeFromParent();
      }
    }
    if (!isNear) return;
    for (const bird of this.birds) {
      const angle = this.time * this.speed + bird.phaseOffset;
      const x = this.centerX + Math.cos(angle) * bird.radius,
        z = this.centerZ + Math.sin(angle) * bird.radius;
      bird.group.position.set(x, bird.height + Math.sin(angle * 3) * 1.2, z);
      const direction = Math.sign(this.speed);
      bird.group.rotation.y = Math.atan2(-Math.sin(angle) * direction, Math.cos(angle) * direction);
      bird.group.rotation.z = -0.25;
      const flapBurst = Math.sin(this.time * 0.6 + bird.phaseOffset * 5) > 0.1 ? 1 : 0.12;
      const flap = Math.sin(this.time * 11 + bird.phaseOffset * 7) * flapBurst + (1 - flapBurst) * 0.1;
      bird.leftWing.rotation.z = flap * 0.6;
      bird.rightWing.rotation.z = -flap * 0.6;
    }
  }
}
