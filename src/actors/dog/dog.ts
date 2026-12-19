// The Dog class: its rig, physics body and state. The work is done by update.ts, brain.ts and animation/.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { scene } from '../../core/engine';
import { RAPIER, world } from '../../core/physics';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import type { Enemy } from '../enemies';
import { HIP_HEIGHT } from './constants';
import { buildDogModel } from './model';
import { DogLeg, DogState } from './types';
import { stepDog } from './update';

/** The dog. Most fields are internal state shared with the update, brain and animation steps in this folder. */
export class Dog {
  root = new THREE.Group();
  body = new THREE.Group();
  neck = new THREE.Group();
  head = new THREE.Group();
  jaw = new THREE.Group();
  tongue!: THREE.Mesh;
  ears: THREE.Group[] = [];
  legs: DogLeg[] = [];
  tail: THREE.Group[] = [];
  pos: THREE.Vector3;
  yaw = 0;
  // internal: the fields below are used by the update, brain, locomotion and animation steps
  velocity = new THREE.Vector3();
  verticalSpeed = 0;
  isGrounded = true;
  speed = 0;
  gaitPhase = 0;
  animTime = 0;
  state: DogState = 'idle';
  timeInState = 0; // time in state
  stillTime = 0; // time spent resting
  goal = new THREE.Vector3();
  targetEnemy: Enemy | null = null;
  biteCooldown = 0;
  backOffTime = 0;
  barkCooldown = 0;
  sniffAmount = 0;
  pantAmount = 0;
  happiness = 0.6;
  earSwing = 0;
  earSwingVelocity = 0;
  lastBodyHeight = HIP_HEIGHT;
  zoomDirection = 1;
  isPawDown = [true, true, true, true];
  yawnTime = 0; // >0 while yawning
  scratchTime = 0; // >0 while scratching an ear with a hind paw
  idleTimer = 4 + Math.random() * 6;
  distToPlayer = 0;
  poseBlend = { sit: 0, lie: 0, bow: 0 };
  rigidBody: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controller = world.createCharacterController(0.03);
  jawSnap = 0;
  turnRate = 0;
  /** debug: freeze in a pose ('sit' | 'lie' | 'bow' | null) */
  hold: 'sit' | 'lie' | 'bow' | null = null;

  constructor(x: number, z: number) {
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    buildDogModel(this);
    scene.add(this.root);
    this.controller.enableAutostep(0.3, 0.15, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    this.controller.setSlideEnabled(true);
    this.rigidBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.pos.y + 0.36, z),
    );
    // a sensor: walls stop the dog, but the player (and the camera) pass through it
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.14, 0.2).setSensor(true), this.rigidBody);
  }

  bark(loud = false) {
    if (this.barkCooldown > 0) return;
    this.barkCooldown = loud ? 0.45 : 0.9;
    this.jawSnap = 1;
    if (this.pos.distanceToSquared(game.player.position) < 900) sfx.bark();
  }

  setState(next: DogState) {
    if (this.state === next) return;
    this.state = next;
    this.timeInState = 0;
  }

  update(dt: number) {
    stepDog(this, dt);
  }

  teleport(x: number, z: number) {
    this.pos.set(x, heightAt(x, z), z);
    this.rigidBody.setTranslation({ x, y: this.pos.y + 0.36, z }, true);
    this.rigidBody.setNextKinematicTranslation({ x, y: this.pos.y + 0.36, z });
    this.speed = 0;
  }
}
