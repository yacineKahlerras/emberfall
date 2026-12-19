// The Player class: the knight's state (health, position, actions in progress) and the per-frame update,
// which runs the steps in the other files of this folder in a fixed order.
import * as THREE from 'three';
import { scene, grade } from '../../core/engine';
import { RAPIER, world } from '../../core/physics';
import { rng } from '../../core/math';
import { Humanoid, emitStep } from '../humanoid';
import { SwordTrail, fx, damageNumber } from '../../game/fx';
import { flaskMesh } from '../../game/combat';
import { levelDamageMultiplier } from '../../game/progress';
import { game, type Hittable } from '../../game/state';
import { SPAWN, heightAt } from '../../world/layout';
import { ride } from '../horse';
import { KnightGear, type GearState } from '../gear';
import { COMBO, type MoveName } from './moves';
import { CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS, scratchPoint } from './constants';
import type { AttackState, DamageOpts, DamageResult, DrinkState, LeapState, MantleState, RollState } from './types';
import { applyArmorTier, knightGearState, upgradeToEmberblade } from './appearance';
import { takeDamage } from './damage';
import { findSoftTarget } from './targeting';
import { readControls } from './controls';
import { tickTimers } from './timers';
import { updateFlask } from './flask';
import { updateShield } from './shield';
import { startDodgeRoll, updateRoll } from './dodge';
import { updateAttackButton } from './attack-input';
import { startAbilities } from './abilities';
import { updateGroundSpeed, updateFacing, applySteering } from './movement';
import { updateAttack } from './attack';
import { keepLeapMomentum, landPlungeAttack, updateLeapSlam } from './ground-slam';
import { updateSwimStroke } from './swim';
import { tryStartMantle, updateMantle } from './mantle';
import { updateJumpAndGravity } from './jump';
import { collideAndMove } from './collide';
import { regenerateHealth } from './health';
import { animateKnight } from './animate';
import { updateSwordEffects } from './sword-fx';

export class Player {
  model = new Humanoid({
    skin: 0xe0ac8a,
    shirt: 0x2c4a8a,
    pants: 0x3b3027,
    boots: 0x2a1f18,
    armor: 0xa7b0bb,
    helmet: 0xb3bcc6,
    plume: 0xc0392b,
    cape: 0x2c4a8a,
    sword: 'iron',
    shield: 0x2c4a8a,
    shieldRim: 0xb3bcc6,
  });
  position = new THREE.Vector3(SPAWN.x, heightAt(SPAWN.x, SPAWN.z), SPAWN.z);
  velocity = new THREE.Vector3();
  verticalVelocity = 0;
  yaw = Math.PI;
  isGrounded = true;
  hp = 120;
  maxHp = 120;
  damageMult = 1;
  swordName = 'Iron Sword';
  cooldowns = [0, 0, 0];
  comboHits = 0;
  // --- internal state below: public only so the step files in this folder can read and write it ---
  comboHitsTimer = 0;
  rigidBody: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  attackState: AttackState | null = null;
  comboIndex = 0;
  comboResetTimer = 0;
  rollState: RollState | null = null;
  leapState: LeapState | null = null;
  isPlunging = false;
  attackHeldTime = -1; // seconds the attack button has been held, -1 when up
  charge = 0; // 0..1 while charging
  isChargeFull = false;
  blockAmount = 0;
  timeSinceBlockRaised = 99;
  slowTimer = 0;
  hurtAmount = 0;
  invulnerableTime = 0;
  timeSinceDamage = 99;
  timeDead: number | null = null;
  // --- life details ---
  fallStartHeight = 0; // highest point of the current fall
  landingSquash = 0; // 0..1 landing squash, decays
  pivotTimer = 0; // quick turn-around skid
  hurtDirection = 0; // model-space angle the last blow came from
  timeSinceCombat = 0; // seconds since the last sign of a fight (guard stays up a while)
  lookRetargetTimer = 0; // re-pick the point of interest a few times a second
  lookTarget: THREE.Vector3 | null = null;
  lookTargetHeight = 1.5; // height of the look target's eyes / centre above its feet
  lookYaw = 0;
  lookPitch = 0;
  swordTrail = new SwordTrail();
  bladeTipWorld = new THREE.Vector3();
  bladeBaseWorld = new THREE.Vector3();
  spinOffset = 0;
  bladeMaterial: THREE.MeshStandardMaterial | null = null;
  bladeBaseEmissive = new THREE.Color(0, 0, 0);
  bladeBaseEmissiveIntensity = 0;
  isSprinting = false;
  /** Purchases and milestones, worn on the model. */
  readonly gear: KnightGear;
  /** Set while a calm activity (fishing) has the knight's hands full: no moving, attacks, abilities or flask. */
  isHandsBusy = false;
  /** ---- rest (rest.ts): 0..1 sitting on the ground by a campfire; the rest ritual drives it. */
  restSitAmount = 0;
  /** In deep water: floating at the surface, stroking along; no fighting. */
  isSwimming = false;
  swimBlend = 0; // 0..1 blend of the swimming body
  strokePhase = 0; // breaststroke phase 0..1
  strokeEffort = 0; // 0 treading .. 1 stroking forward
  wakeTimer = 0;
  /** Hauling up onto a ledge. */
  mantleState: MantleState | null = null;
  ledgePushTime = 0; // seconds spent pushing into a ledge on foot
  get mantling() {
    return this.mantleState !== null;
  }

  constructor() {
    scene.add(this.model.root);
    this.gear = new KnightGear(this.model); // before the x-ray twins, so gear gets silhouettes too
    this.model.enableXray();
    this.rigidBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        this.position.x,
        this.position.y + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS,
        this.position.z,
      ),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS),
      this.rigidBody,
    );
    this.bladeMaterial = (this.model.blade?.material as THREE.MeshStandardMaterial) ?? null;
    this.flaskModel = flaskMesh(1);
    this.flaskModel.position.set(0, -0.1, 0.06);
    this.flaskModel.rotation.x = -0.6;
    this.flaskModel.visible = false;
    this.model.rig.handL.add(this.flaskModel);
    // footfalls: a sound hook for every plant, and a puff of dust off running feet
    this.model.stepHook = (foot, weight) => {
      (foot ? this.model.rig.footL : this.model.rig.footR).getWorldPosition(scratchPoint);
      scratchPoint.y = Math.min(scratchPoint.y, this.position.y + 0.06);
      const isRunning = Math.hypot(this.velocity.x, this.velocity.z) > 6.5;
      emitStep(scratchPoint, isRunning ? Math.max(weight, 0.65) : weight, 'player');
      if (isRunning && !ride.isRiding) fx.dust(scratchPoint, rng() < 0.5 ? 1 : 2);
    };
    this.syncModelTransform();
  }

  get alive() {
    return this.timeDead === null;
  }
  get attacking() {
    return this.attackState !== null || this.leapState !== null;
  }
  get blocking() {
    return this.blockAmount > 0.5;
  }
  /** Damage multiplier including a shrine blessing. */
  get totalDamageMultiplier() {
    return this.damageMult * levelDamageMultiplier() * (this.blessingTimeLeft > 0 ? 1.35 : 1);
  }
  /** Drinking from the flask: a committed second, healing flows in near the end. */
  drinkState: DrinkState | null = null;
  flaskModel: THREE.Group | null = null;
  get drinking() {
    return this.drinkState !== null;
  }
  blessingTimeLeft = 0;
  cooldownMultiplier = 1;
  bless(sec: number) {
    this.blessingTimeLeft = sec;
  }
  /** Rolling, attacking, leaping, drinking or hauling up a ledge. */
  get isBusy() {
    return !!(this.attackState || this.rollState || this.leapState || this.drinkState || this.mantleState);
  }

  /** Armor finish by tier: plain steel, blued, dark blued, gilded. */
  armorTier(tier: number) {
    applyArmorTier(this, tier);
  }

  /** Everything the knight's look depends on. */
  gearState(): GearState {
    return knightGearState(this);
  }
  /** Put on everything in the current state without a "new gear" moment (after loading a save). */
  syncGear() {
    this.gear.update(0, this.gearState(), true);
  }

  upgradeSword() {
    upgradeToEmberblade(this);
  }

  heal(amount: number) {
    if (!this.alive) return;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp > before)
      damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.1, 0)), `+${Math.round(this.hp - before)}`, 'heal');
  }

  slow(seconds: number) {
    this.slowTimer = Math.max(this.slowTimer, seconds);
    damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'Webbed!', 'info');
  }

  takeDamage(amount: number, from: THREE.Vector3, opts: DamageOpts = {}): DamageResult {
    return takeDamage(this, amount, from, opts);
  }

  respawn() {
    this.timeDead = null;
    this.hp = this.maxHp;
    this.cooldowns.fill(0);
    this.teleport(SPAWN.x, SPAWN.z, Math.PI);
    game.mode = 'play';
  }

  teleport(x: number, z: number, yaw = this.yaw, y?: number) {
    this.position.set(x, y ?? heightAt(x, z) + 0.1, z);
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.yaw = yaw;
    this.mantleState = null;
    this.rigidBody.setTranslation({ x, y: this.position.y + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS, z }, true);
    this.syncModelTransform();
  }

  /** Soft lock: the closest enemy roughly in front, if any. */
  findSoftTarget(direction: THREE.Vector3, range = 6, cone = 1.4): Hittable | null {
    return findSoftTarget(this, direction, range, cone);
  }

  faceSoftTarget(direction: THREE.Vector3) {
    const target = this.findSoftTarget(direction);
    const faceDirection = target ? target.position.clone().sub(this.position).setY(0) : direction;
    this.yaw = Math.atan2(faceDirection.x, faceDirection.z);
  }

  startMove(move: MoveName, direction: THREE.Vector3) {
    this.attackState = { move, time: 0, hitIndex: 0, isNextQueued: false, hasWhooshed: false, spinStart: 0 };
    this.faceSoftTarget(direction);
  }

  startNextComboMove(direction: THREE.Vector3) {
    const move = COMBO[this.comboIndex % COMBO.length];
    this.comboIndex++;
    this.startMove(move, direction);
  }

  setBladeGlow(amount: number, color = new THREE.Color(1, 0.45, 0.1)) {
    if (!this.bladeMaterial) return;
    this.bladeMaterial.emissive.copy(this.bladeBaseEmissive).lerp(color, Math.min(1, amount * 1.5));
    this.bladeMaterial.emissiveIntensity = this.bladeBaseEmissiveIntensity + amount * 4;
  }

  /** One frame of the knight, step by step. The order matters: each step sees what the earlier ones did. */
  update(dt: number) {
    const frame = readControls(this); // also enters / leaves deep water, before deciding what the knight may do
    tickTimers(this, dt);
    frame.isBusy = this.isBusy;
    updateFlask(this, frame, dt);
    updateShield(this, frame, dt);
    startDodgeRoll(this, frame);
    updateAttackButton(this, frame, dt);
    startAbilities(this, frame);
    updateGroundSpeed(this, frame, dt);

    // the action in progress overrides the walking speed
    this.spinOffset = 0;
    if (this.attackState) updateAttack(this, frame, dt);
    else if (this.rollState) updateRoll(this, frame, dt);
    else if (this.leapState) keepLeapMomentum(this, frame);
    else if (this.isSwimming) updateSwimStroke(this, frame, dt);

    updateFacing(this, frame, dt);
    applySteering(this, frame, dt);
    tryStartMantle(this, frame, dt);
    if (this.mantleState) {
      updateMantle(this, dt);
    } else {
      updateJumpAndGravity(this, frame, dt);
      collideAndMove(this, frame, dt);
    }
    landPlungeAttack(this);
    updateLeapSlam(this, dt);
    regenerateHealth(this, dt);
    animateKnight(this, frame, dt);
    updateSwordEffects(this, dt);
    grade.uniforms.uHurt.value = Math.max(this.alive ? 0 : 0.6, grade.uniforms.uHurt.value - dt * 1.8);
    this.gear.update(dt, this.gearState(), game.mode === 'start');
  }

  syncModelTransform() {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw + this.spinOffset;
  }
}
