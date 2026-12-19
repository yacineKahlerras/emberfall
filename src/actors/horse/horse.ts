// The Horse class: its rig, physics bodies and state, and placing it in the world.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { clamp } from '../../core/math';
import { RAPIER, world } from '../../core/physics';
import { interactables, type Interactable } from '../../game/interact';
import { heightAt } from '../../world/layout';
import { BARREL_REST_HEIGHT, HORSE_HOME, HORSE_NAME } from './constants';
import { buildHorseModel } from './model/build';
import { Strap } from './strap';
import { HorseLeg } from './types';

const tempQuat = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0);

export class Horse {
  root = new THREE.Group();
  body = new THREE.Group();
  neck = new THREE.Group();
  head = new THREE.Group();
  mane = new THREE.Group();
  ears: THREE.Group[] = [];
  tail: THREE.Group[] = [];
  legs: HorseLeg[] = [];
  seat = new THREE.Object3D();
  bitAnchors = [new THREE.Object3D(), new THREE.Object3D()];
  pommelAnchor = new THREE.Object3D();
  stirrups: { group: THREE.Group; anchor: THREE.Vector3; restPosition: THREE.Vector3; strap: Strap }[] = [];
  reins = [new Strap(9, 0.0105), new Strap(9, 0.0105)];
  position = new THREE.Vector3();
  prevPos = new THREE.Vector3();
  yaw = HORSE_HOME.yaw;
  speed = 0; // commanded forward speed
  groundSpeed = 0; // measured ground speed
  turnRate = 0;
  verticalSpeed = 0;
  gaitPhase = Math.random();
  animTime = 0;
  state: 'idle' | 'come' = 'idle';
  stuckTime = 0;
  dodgeTime = 0;
  grazeWanted = 0;
  grazeTimer = 6;
  restLegBlend = 0;
  stillTime = 0;
  earFlickTimers = [1, 2];
  earFlickAmounts = [0, 0];
  swishTimer = 3;
  swishAmount = 0;
  frontHeight = BARREL_REST_HEIGHT + 0.22;
  hindHeight = BARREL_REST_HEIGHT + 0.14;
  lookYaw = 0;
  headShakeTime = 0; // >0 during an idle head shake
  idleTimer = 5 + Math.random() * 6;
  isSwappingRestLeg = false;
  restingLeg = 3; // which hind leg is cocked at rest (swaps now and then)
  earYaw = [0, 0];
  treadmillSpeed: number | null = null; // debug: run the gait in place at this speed
  rigidBody: RAPIER.RigidBody;
  probeCollider: RAPIER.Collider;
  solidCollider: RAPIER.Collider;
  interactable: Interactable;
  isShown = true;

  /** internal: standing on a floor or bridge, not the terrain (set by the gait animation). */
  isOnFlatFloor = false;
  /** Set by driveHorse() while refusing deep water ahead. */
  isBalking = false;
  grazeBlend = 0; // 0..1 how far the head is lowered to graze (eases toward grazeWanted)

  constructor(x: number, z: number, onMount: () => void) {
    this.position.set(x, heightAt(x, z), z);
    this.prevPos.copy(this.position);
    buildHorseModel(this);
    scene.add(this.root);
    this.rigidBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.position.y + 0.8, z),
    );
    // a sensor capsule the controller walks about; a solid box the player bumps into
    this.probeCollider = world.createCollider(RAPIER.ColliderDesc.capsule(0.35, 0.45).setSensor(true), this.rigidBody);
    this.solidCollider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.3, 0.55, 0.95).setTranslation(0, 0.25, 0),
      this.rigidBody,
    );
    this.interactable = {
      pos: new THREE.Vector3(),
      radius: 2.8,
      label: `Mount ${HORSE_NAME}`,
      enabled: true,
      use: () => onMount(),
    };
    interactables.push(this.interactable);
    this.place();
  }

  /** Where a hoof's ground is, relative to the root, at (x, z) in the root frame. internal: used by the footfall planner. */
  groundOffsetAt(x: number, z: number) {
    if (this.isOnFlatFloor) return 0;
    const sinYaw = Math.sin(this.yaw),
      cosYaw = Math.cos(this.yaw);
    const worldX = this.position.x + sinYaw * z + cosYaw * x,
      worldZ = this.position.z + cosYaw * z - sinYaw * x;
    return clamp(heightAt(worldX, worldZ) - this.position.y, -0.35, 0.35);
  }

  teleport(x: number, z: number, yaw = this.yaw, y?: number) {
    this.position.set(x, y ?? heightAt(x, z), z);
    this.prevPos.copy(this.position);
    this.yaw = yaw;
    this.speed = this.groundSpeed = this.turnRate = 0;
    this.rigidBody.setTranslation({ x, y: this.position.y + 0.8, z }, true);
    this.place();
  }

  place() {
    this.rigidBody.setNextKinematicTranslation({ x: this.position.x, y: this.position.y + 0.8, z: this.position.z });
    const rotation = tempQuat.setFromAxisAngle(UP, this.yaw);
    this.rigidBody.setNextKinematicRotation({ x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w });
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
  }
}
