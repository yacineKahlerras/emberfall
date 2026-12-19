// A small hand lantern a villager carries after dark; it swings like a pendulum as they walk.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { glowSprite } from '../fx';
import { game } from '../state';

// ---------- hand lantern ----------
const lanternGeometries = {
  frame: new THREE.BoxGeometry(0.17, 0.05, 0.17),
  glass: new THREE.BoxGeometry(0.12, 0.17, 0.12),
  ring: new THREE.TorusGeometry(0.045, 0.012, 4, 8),
};
const lanternMaterials = {
  frame: new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.6, metalness: 0.6 }),
  glass: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.5, 0.9), toneMapped: false }),
};
/** A small lantern carried in a hand (positioned each frame; hangs straight down). */
export class Lantern {
  root = new THREE.Group();
  private glow: THREE.Sprite;
  private sway = 0;
  private swaySpeed = 0;
  private lastPosition = new THREE.Vector3();
  constructor() {
    const top = new THREE.Mesh(lanternGeometries.frame, lanternMaterials.frame);
    top.position.y = -0.1;
    const bottom = new THREE.Mesh(lanternGeometries.frame, lanternMaterials.frame);
    bottom.position.y = -0.32;
    const glass = new THREE.Mesh(lanternGeometries.glass, lanternMaterials.glass);
    glass.position.y = -0.21;
    const ring = new THREE.Mesh(lanternGeometries.ring, lanternMaterials.frame);
    ring.position.y = -0.04;
    this.glow = glowSprite(new THREE.Color(1.5, 0.85, 0.35), 1.5);
    this.glow.position.y = -0.21;
    this.root.add(top, bottom, glass, ring, this.glow);
  }
  /** Hang from `hand` (or hide with null). */
  update(dt: number, hand: THREE.Object3D | null, lit: boolean) {
    if (!hand || !lit) {
      if (this.root.parent) this.root.removeFromParent();
      return;
    }
    if (!this.root.parent) {
      scene.add(this.root);
      hand.getWorldPosition(this.lastPosition);
    }
    hand.getWorldPosition(this.root.position);
    this.root.position.y -= 0.06;
    // a pendulum pushed by the hand's motion
    const handSpeedX = (this.root.position.x - this.lastPosition.x) / Math.max(dt, 1e-3);
    this.lastPosition.copy(this.root.position);
    this.swaySpeed += (-this.sway * 40 - this.swaySpeed * 5 - handSpeedX * 0.6) * Math.min(dt, 0.05);
    this.sway += this.swaySpeed * Math.min(dt, 0.05);
    this.root.rotation.z = Math.max(-0.5, Math.min(0.5, this.sway));
    this.glow.material.opacity = 0.75 + Math.sin(game.time * 11 + this.root.id) * 0.08;
  }
}
