// The Critter class: one animal's rig and state. It moves with behaviour.ts and animates with animation.ts.
import * as THREE from 'three';
import { addPart } from '../add-part';
import { scene } from '../../core/engine';
import { range, rng } from '../../core/math';
import { RAPIER, world } from '../../core/physics';
import { heightAt } from '../../world/layout';
import { skinMerge } from '../merge';
import { animateCritter } from './animation';
import { moveCritter } from './behaviour';
import { SPECIES_BODY_BUILDERS } from './bodies/builders';
import { capsule, sphere } from './shapes';
import { SOLID_BODY_HALF_EXTENTS, Species, SPECIES_TRAITS, SpeciesTraits } from './species';

/** One animal. Most fields are internal state shared with behaviour.ts, animation.ts and bodies/. */
export class Critter {
  root = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  legs: THREE.Object3D[] = [];
  tail: THREE.Object3D | null = null;
  pos: THREE.Vector3;
  /** Where the ground height was last looked up, and that height (a resting animal needs no new lookup). */
  groundX = NaN;
  groundZ = NaN;
  groundY = 0;
  yaw = rng() * Math.PI * 2;
  wanderTarget: THREE.Vector3 | null = null;
  waitTime = range(0, 3);
  gaitPhase = rng() * 10;
  grazeAmount = 0;
  traits: SpeciesTraits;
  animTime = rng() * 10;
  wings: THREE.Object3D[] = [];
  flightAmount = 0; // pigeons: 0 on the ground, >0 airborne
  landingSpot: THREE.Vector3 | null = null;

  rigidBody: RAPIER.RigidBody | null = null;
  bodyHalfHeight = 0;

  constructor(
    public kind: Species,
    x: number,
    z: number,
    public homeArea: { x: number; z: number; r: number },
  ) {
    this.traits = SPECIES_TRAITS[kind];
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.root.add(this.body);
    this.buildModel();
    scene.add(this.root);
    // tiny animals don't need to cast shadows (they double the draw calls)
    if (['chicken', 'cat', 'rabbit', 'duck', 'pigeon', 'squirrel'].includes(kind))
      this.root.traverse((object) => {
        object.castShadow = false;
      });
    const halfExtents = SOLID_BODY_HALF_EXTENTS[kind];
    if (halfExtents) {
      this.bodyHalfHeight = halfExtents[1];
      this.rigidBody = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.pos.y + halfExtents[1], z),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(halfExtents[0], halfExtents[1], halfExtents[2]), this.rigidBody);
    }
  }

  /** internal: four legs on hip pivots (used by the body builders). */
  addFourLegs(
    x: number,
    z: number,
    y: number,
    radius: number,
    length: number,
    material: THREE.Material,
    hoofMaterial?: THREE.Material,
  ) {
    for (const [sx, sz] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * x, y, sz * z);
      addPart(pivot, capsule(radius, length), material, 0, -length / 2 - radius * 0.5, 0);
      if (hoofMaterial)
        addPart(pivot, sphere(radius * 1.1), hoofMaterial, 0, -length - radius * 0.6, 0.02, 1, 0.6, 1.2);
      this.body.add(pivot);
      this.legs.push(pivot);
    }
  }

  private buildModel() {
    SPECIES_BODY_BUILDERS[this.kind](this);
    this.root.traverse((object) => {
      object.castShadow = true;
    });
    // the whole animal is one skinned mesh driven by its joints: one draw call (was one per joint and material)
    skinMerge(this.root);
  }

  update(dt: number) {
    const { speed, dist } = moveCritter(this, dt);
    animateCritter(this, dt, speed, dist);
  }
}
