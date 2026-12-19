// The Humanoid class: one animated character body (knight, villager, skeleton...) with its bones, weapon and
// shield, and the per-frame update that runs the animation steps in the other files of this folder in order.
import * as THREE from 'three';
import { buildBody, type Rig } from '../body';
import { IRON_PALETTE, type SwordPalette } from '../forge';
import type { Look } from './appearance';
import { IDLE_POSE, type Pose } from './pose';
import type { FidgetKeyframe } from './fidget-poses';
import type { AnimState, GaitStyle } from './types';
import { REST_HIP_HEIGHT } from './proportions';
import { buildRig } from './rig';
import { addXraySilhouettes } from './xray';
import { mergeSkinMeshes } from './merge-skin';
import { buildBow, buildStaff, buildSword, reforgeSword } from './weapons';
import { buildShield } from './shield';
import { startAnimFrame, updateGait } from './gait';
import { buildUpperBodyTarget } from './upper-body';
import { updateFidgets } from './fidgets';
import { applyActionAndFlinch } from './reactions';
import { poseArms } from './arms';
import { poseHeadAndTorso } from './head';
import { poseLegs } from './legs';
import { poseSwimming } from './swim';
import { poseSeated } from './seating';
import { updateCapeAndPlume } from './cape-plume';

export class Humanoid {
  root = new THREE.Group();
  readonly rig: Rig;
  shield: THREE.Group | null = null;
  // --- internal fields marked "internal" are public only so the step files in this folder can use them ---
  /** internal: the shield's face-holder, turned when blocking (shield.ts, arms.ts) */
  shieldHolder: THREE.Group | null = null;
  staffOrb: THREE.Mesh | null = null;
  /** internal: 0..1 smoothed shield raise (arms.ts) */
  shieldBlockBlend = 0;
  sword: THREE.Group | null = null;
  blade: THREE.Mesh | null = null;
  /** The longsword's merged parts (grip, gold trim, blade, gems, ember edge), when it has one. */
  swordParts: Record<'grip' | 'trim' | 'blade' | 'gem' | 'edge', THREE.Mesh> | null = null;
  /** internal: the sword's metal colours, for re-forging (weapons.ts) */
  swordPalette: SwordPalette = IRON_PALETTE;
  bladeTip = new THREE.Object3D();
  bladeBase = new THREE.Object3D();
  materials: THREE.MeshStandardMaterial[] = [];
  /** internal: the cape's spring pivot (cape-plume.ts) */
  cape: THREE.Group | null = null;
  /** The cape's spring pivot (its cloth is the first child), for gear that rides on it. */
  get capePivot() {
    return this.cape;
  }
  /** The shield's face-holder and its paint / rim / gold materials (knights). */
  shieldParts: {
    holder: THREE.Group;
    face: THREE.MeshStandardMaterial;
    rim: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
  } | null = null;
  // --- internal animation state (read and written by the step files) ---
  glowMaterial: THREE.MeshBasicMaterial | null = null;
  gaitPhase = Math.random();
  currentPose: Pose = { ...IDLE_POSE };
  time = Math.random() * 10;
  smoothedSpeed = 0;
  hipHeight = REST_HIP_HEIGHT;
  previousYaw = 0;
  turnRate = 0;
  headYaw = 0;
  glanceYaw = 0;
  glanceTimer = 2;
  blinkTimer = 1 + Math.random() * 3;
  /** Called at the end of update() when a foot plants: 0 right, 1 left; weight 0..1. */
  stepHook: ((foot: 0 | 1, weight: number) => void) | null = null;
  style: GaitStyle = { stoop: 0, swing: 1, bounce: 1, cadence: 1 };
  isFootPlanted = [true, true];
  pendingStepWeights = [0, 0];
  previousSpeed = 0;
  acceleration = 0;
  startStopLean = 0;
  startStopLeanVelocity = 0;
  exertion = 0;
  breathPhase = Math.random() * 10;
  headPitch = 0;
  activeFidget: { keys: FidgetKeyframe[]; time: number; duration: number } | null = null;
  fidgetTimer = 5 + Math.random() * 5;
  lastFidgetName = '';
  /** Head yaw, pitch and roll offsets from the current fidget (and a side-hit flinch). */
  fidgetHeadOffsets = [0, 0, 0];
  capeLiftVelocity = 0;
  capeSideSwing = 0;
  capeSideSwingVelocity = 0;
  plumePitch = 0;
  plumePitchVelocity = 0;
  plumeRoll = 0;
  plumeRollVelocity = 0;
  carrySway = 0;
  carrySwayVelocity = 0;
  previousHipHeight = REST_HIP_HEIGHT;
  mouthOpen = 0;
  speakTime = 0;
  waveTime = 0;
  isSwordStowed = false;
  swimBob = 0;

  constructor(
    public look: Look,
    public scale = 1,
  ) {
    this.rig = buildRig(this.root, look);

    const built = buildBody(look, this.rig);
    this.materials = built.materials;
    this.cape = built.cape;
    this.glowMaterial = built.glow;
    for (const material of this.materials) {
      material.userData.baseE = 0x000000;
      material.userData.baseI = 0;
    }

    if (look.sword === 'iron' || look.sword === 'rusty') buildSword(this, look.sword === 'rusty');
    else if (look.sword === 'staff') buildStaff(this);
    else if (look.sword === 'bow') buildBow(this);
    if (look.shield !== undefined) buildShield(this, look.shield, look.shieldRim ?? 0x9aa4b0, !!look.bony);
    this.root.scale.setScalar(scale);
  }

  /**
   * Silhouette that shows through anything standing between the camera and this character.
   * Each mesh gets a child twin drawn only where it is hidden (depth test inverted). The stencil keeps
   * the silhouette off the character's own visible pixels and stops overlapping parts stacking up.
   */
  enableXray(color = new THREE.Color(1.0, 0.7, 0.36), opacity = 0.42) {
    addXraySilhouettes(this, color, opacity);
  }

  /**
   * Skin and metal in ONE skinned draw call (a per-vertex palette material keeps both looks), for NPCs and
   * enemies. Not for the knight: gear.ts rebuilds and player.ts re-tints the metal mesh on its own. Hit flashes
   * and fades still work: the palette material takes the matte and metal materials' place in `materials`.
   */
  mergeSkin() {
    mergeSkinMeshes(this);
  }

  /** Re-forge the held longsword at a hone tier (0..4): new geometry in the same meshes, so x-ray twins and materials carry over. */
  reforgeSword(tier: number) {
    reforgeSword(this, tier);
  }

  get head() {
    return this.rig.head;
  }

  /**
   * Sling the longsword across the back (along the baldric, hilt over the right shoulder) or put it back in the
   * hand. Swimming stows it. Only for the knight's longsword; staffs and bows stay put.
   */
  stowSword(on: boolean) {
    if (!this.sword || !this.swordParts || on === this.isSwordStowed) return;
    this.isSwordStowed = on;
    if (on) {
      this.rig.torso.add(this.sword);
      this.sword.position.set(-0.17, 0.5, -0.27);
      this.sword.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0.42, -0.9, -0.08).normalize(),
      );
    } else {
      this.rig.handR.add(this.sword);
      this.sword.position.set(0, -0.055, 0.02);
      this.sword.rotation.set(0, 0, 0);
    }
  }
  get swordStowed() {
    return this.isSwordStowed;
  }

  /** Spectral look: translucent and softly glowing (wraiths). */
  ghostly(color: number, opacity = 0.55) {
    for (const material of this.materials) {
      material.transparent = true;
      material.opacity = opacity;
      material.depthWrite = false;
      material.userData.baseE = new THREE.Color(color);
      material.userData.baseI = 0.8;
      material.emissive.set(color);
      material.emissiveIntensity = 0.8;
    }
    this.root.traverse((object) => {
      object.castShadow = false;
    });
  }

  /** Dim or light up glowing eyes/runes (dormant golem). */
  setGlow(brightness: number) {
    this.glowMaterial?.color.setScalar(3.5 * brightness);
  }

  /** Flash every part (white when hit, red when charging an attack). */
  flash(color: number, amount: number) {
    for (const material of this.materials) {
      if (amount > 0) {
        material.emissive.set(color);
        material.emissiveIntensity = amount;
      } else {
        material.emissive.set(material.userData.baseE);
        material.emissiveIntensity = material.userData.baseI;
      }
    }
  }

  /** One frame of animation, step by step. The order matters: each step builds on the earlier ones. */
  update(dt: number, state: AnimState) {
    this.time += dt;
    const frame = startAnimFrame(this, state, dt); // speeds, run / walk / sit amounts, acceleration, exertion
    updateGait(this, frame, dt); // stride timing, where each foot is, queued foot plants
    buildUpperBodyTarget(this, frame, dt); // walking, guard, block, talk, sit, wave and limp poses
    updateFidgets(this, frame, dt);
    applyActionAndFlinch(this, frame); // attack poses, hurt flinches, landing squash
    poseArms(this, frame, dt);
    poseHeadAndTorso(this, frame, dt);
    poseLegs(this, frame, dt);
    poseSwimming(this, frame, dt);
    poseSeated(this, frame);
    updateCapeAndPlume(this, frame, dt);

    // foot plants (bones are posed now, so the owner can read the foot's world position)
    if (this.stepHook) {
      if (this.pendingStepWeights[0]) this.stepHook(0, this.pendingStepWeights[0]);
      if (this.pendingStepWeights[1]) this.stepHook(1, this.pendingStepWeights[1]);
    }
  }
}
