import * as THREE from 'three';
import { scene } from '../core/engine';
import { RAPIER, world } from '../core/physics';
import { angleDelta, damp } from '../core/math';
import { Humanoid, type Look } from './humanoid';
import { game } from '../game/state';
import { heightAt } from '../world/layout';

export interface Talk { lines: string[]; onEnd?: () => void }

export class Npc {
  model: Humanoid;
  position: THREE.Vector3;
  yaw: number;
  private homeYaw: number;
  private body: RAPIER.RigidBody;
  private wpIndex = 0;
  private waitT = 0;
  private speed = 0;
  talking = false;
  marker: THREE.Mesh;
  markerKind: 'none' | 'new' | 'turnin' = 'none';

  constructor(
    public name: string,
    look: Look,
    x: number, z: number, yaw: number,
    public talk: () => Talk,
    private waypoints: THREE.Vector3[] = [],
    private walkSpeed = 1.6,
    scale = 1,
    private chatter = false,
  ) {
    this.model = new Humanoid(look, scale);
    this.position = new THREE.Vector3(x, heightAt(x, z), z);
    this.yaw = this.homeYaw = yaw;
    scene.add(this.model.root);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.position.y + 0.85, z));
    world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), this.body);
    // Quest marker: a glowing gold diamond above the head
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 0.6), toneMapped: false }));
    this.marker.scale.set(0.8, 1.4, 0.8);
    this.marker.visible = false;
    scene.add(this.marker);
  }

  /** Move somewhere new (out of sight) and take up a new walking route. */
  relocate(x: number, z: number, route: THREE.Vector3[] = [], speed = this.walkSpeed) {
    this.position.set(x, heightAt(x, z), z);
    this.waypoints = route;
    this.wpIndex = 0;
    this.walkSpeed = speed;
    this.speed = 0;
    this.body.setTranslation({ x, y: this.position.y + 0.85, z }, true);
  }

  update(dt: number) {
    const p = game.player;
    // villagers out of range sleep, detached from the scene graph
    if (!this.talking && (Math.abs(this.position.x - p.position.x) > 100 || Math.abs(this.position.z - p.position.z) > 100)) {
      if (this.model.root.parent) { this.model.root.removeFromParent(); this.marker.removeFromParent(); }
      return;
    }
    if (!this.model.root.parent) { scene.add(this.model.root); scene.add(this.marker); }
    const toP = p.position.clone().sub(this.position).setY(0);
    const near = toP.length() < 5;
    let want = 0;
    if (this.talking || (near && !this.waypoints.length)) {
      this.yaw += angleDelta(this.yaw, Math.atan2(toP.x, toP.z)) * damp(6, dt);
    } else if (this.waypoints.length && !this.talking) {
      if (this.waitT > 0) this.waitT -= dt;
      else {
        const wp = this.waypoints[this.wpIndex];
        const d = wp.clone().sub(this.position).setY(0);
        if (d.length() < 0.4) {
          this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
          this.waitT = this.walkSpeed > 3 ? 0 : 1 + Math.random() * 2;
        } else {
          d.normalize();
          // ease in/out of walking instead of snapping to full speed
          const slow = Math.min(1, d.length() / 0.8);
          want = this.walkSpeed * Math.max(0.35, slow);
          this.speed += (want - this.speed) * damp(4, dt);
          this.position.addScaledVector(d, this.speed * dt);
          this.position.y = heightAt(this.position.x, this.position.z);
          this.yaw += angleDelta(this.yaw, Math.atan2(d.x, d.z)) * damp(5, dt);
        }
      }
    } else {
      this.yaw += angleDelta(this.yaw, this.homeYaw) * damp(2, dt);
    }
    if (want === 0) this.speed = 0;
    this.body.setNextKinematicTranslation({ x: this.position.x, y: this.position.y + 0.85, z: this.position.z });
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
    const chatting = this.chatter && Math.sin(game.time * 0.7 + this.position.x) > -0.2;
    // glance at the player when they come close
    const dist = toP.length();
    let look: number | undefined;
    if (dist < 7 && dist > 0.1) {
      const rel = angleDelta(this.yaw, Math.atan2(toP.x, toP.z));
      if (Math.abs(rel) < 1.9) look = Math.max(-1.1, Math.min(1.1, rel));
    }
    this.model.update(dt, { speed: this.speed, grounded: true, talk: this.talking || chatting ? 1 : 0, look });

    this.marker.visible = this.markerKind !== 'none';
    if (this.marker.visible) {
      this.marker.position.copy(this.position).add(new THREE.Vector3(0, 2.6 + Math.sin(game.time * 3) * 0.12, 0));
      this.marker.rotation.y += dt * 2;
      const c = (this.marker.material as THREE.MeshBasicMaterial).color;
      if (this.markerKind === 'new') c.setRGB(4, 2.6, 0.6);
      else c.setRGB(1.2, 2.6, 4);
    }
  }
}
