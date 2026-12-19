// KnightGear: the class core. Finds the knight's meshes, makes the gear meshes, and on change rebuilds the gear (see the step files).
import * as THREE from 'three';
import { addRim } from '../body';
import type { Humanoid } from '../humanoid';
import { emptyGeometry } from '../forge';
import type { GearState, GearBoneName, GlintSweep } from './types';
import { GEAR_BONES, countTiersReached } from './constants';
import { buildBodyGear } from './body-gear';
import { buildCapeGear } from './cape-gear';
import { buildShieldGear } from './shield-gear';
import { announceNewGear } from './announce';
import { animateGear } from './animate';

/**
 * The knight's progression, worn. Whetstone hones re-forge the sword; plate tiers, the Ember-forged
 * Pauldrons, the Warden's Cloak and the Ember Charm add real geometry; level milestones lengthen the cape,
 * thread its hem, fill out the crest and finally crown the helm; Ember Shard blessings dress the shield;
 * Emberlings found hang little lanterns from the belt.
 *
 * Body gear is skinned to the knight's own skeleton and merged INTO the body's existing metal and cloth
 * meshes, so plate and straps cost no extra draw calls. Gems and ember seams get one skinned mesh each;
 * the cape and shield get one small mesh per material, riding on their springs and straps.
 */
export class KnightGear {
  // internal: the fields below are read and written by the step files in this folder
  baseMeshes: { metal: THREE.SkinnedMesh; matte: THREE.SkinnedMesh } | null = null;
  baseGeometries: { metal: THREE.BufferGeometry; matte: THREE.BufferGeometry } | null = null;
  gearSkinnedMeshes: { gem: THREE.SkinnedMesh; glow: THREE.SkinnedMesh } | null = null;
  boneBindWorld = new Map<GearBoneName, { index: number; bindMatrix: THREE.Matrix4 }>();
  gemMaterial = new THREE.MeshStandardMaterial({
    color: 0x6a1208,
    emissive: 0xff4a12,
    emissiveIntensity: 0.9,
    metalness: 0.3,
    roughness: 0.12,
    flatShading: true,
  });
  glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  capeMetalMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.8,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  shieldMetalMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.3 });
  capeGear: { cloth: THREE.Mesh; trim: THREE.Mesh; gem: THREE.Mesh; clothMaterial: THREE.MeshStandardMaterial } | null =
    null;
  shieldGear: { metal: THREE.Mesh; gem: THREE.Mesh; glow: THREE.Mesh; baseRimColor: THREE.Color } | null = null;
  builtKeys: Record<string, string> | null = null;
  glintSweeps: GlintSweep[] = [];
  queuedToasts: string[] = [];
  toastDelay = 0;
  flashAmount = 0;
  time = 0;
  lastState: GearState | null = null;

  /** Build before the model's x-ray silhouettes are made, so every gear mesh gets its twin. */
  constructor(/** internal */ public model: Humanoid) {
    addRim(this.capeMetalMaterial, 0.3);
    addRim(this.shieldMetalMaterial, 0.3);
    const root = model.root;
    const [matteMaterial, metalMaterial] = model.materials;
    let metal: THREE.SkinnedMesh | null = null,
      matte: THREE.SkinnedMesh | null = null;
    for (const child of root.children) {
      const skinnedMesh = child as THREE.SkinnedMesh;
      if (!skinnedMesh.isSkinnedMesh) continue;
      if (skinnedMesh.material === metalMaterial) metal = skinnedMesh;
      if (skinnedMesh.material === matteMaterial) matte = skinnedMesh;
    }
    if (metal && matte) {
      this.baseMeshes = { metal, matte };
      metal.geometry.userData.keep = matte.geometry.userData.keep = true;
      this.baseGeometries = { metal: metal.geometry, matte: matte.geometry };
      const skeleton = metal.skeleton;
      for (const name of GEAR_BONES) {
        const bone = model.rig[name];
        const index = skeleton.bones.indexOf(bone);
        if (index >= 0)
          this.boneBindWorld.set(name, { index, bindMatrix: skeleton.boneInverses[index].clone().invert() });
      }
      const makeSkinnedGearMesh = (material: THREE.Material) => {
        const skinnedMesh = new THREE.SkinnedMesh(emptyGeometry(), material);
        skinnedMesh.castShadow = false;
        root.add(skinnedMesh);
        skinnedMesh.bind(skeleton, metal!.bindMatrix);
        skinnedMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
        skinnedMesh.visible = false;
        return skinnedMesh;
      };
      this.gearSkinnedMeshes = {
        gem: makeSkinnedGearMesh(this.gemMaterial),
        glow: makeSkinnedGearMesh(this.glowMaterial),
      };
    }
    const capePivot = model.capePivot;
    if (capePivot) {
      const cloth = capePivot.children[0] as THREE.Mesh;
      const makeGearMesh = (material: THREE.Material) => {
        const mesh = new THREE.Mesh(emptyGeometry(), material);
        mesh.visible = false;
        mesh.castShadow = true;
        cloth.add(mesh);
        return mesh;
      };
      this.capeGear = {
        cloth,
        trim: makeGearMesh(this.capeMetalMaterial),
        gem: makeGearMesh(this.gemMaterial),
        clothMaterial: cloth.material as THREE.MeshStandardMaterial,
      };
    }
    const shieldParts = model.shieldParts;
    if (shieldParts) {
      const makeGearMesh = (material: THREE.Material) => {
        const mesh = new THREE.Mesh(emptyGeometry(), material);
        mesh.visible = false;
        mesh.castShadow = true;
        shieldParts.holder.add(mesh);
        return mesh;
      };
      this.shieldGear = {
        metal: makeGearMesh(this.shieldMetalMaterial),
        gem: makeGearMesh(this.gemMaterial),
        glow: makeGearMesh(this.glowMaterial),
        baseRimColor: shieldParts.rim.color.clone(),
      };
      this.shieldGear.glow.castShadow = false;
    }
  }

  /** Per frame: rebuild whatever changed (with a "new gear" moment unless `silent`), animate glows and glints. */
  update(dt: number, state: GearState, silent: boolean) {
    this.time += dt;
    this.lastState = state;
    const keys = {
      sword: String(Math.min(4, state.honeCount)),
      ember: String(state.hasEmberblade),
      body: [
        state.armorTier,
        state.pauldrons,
        state.cloak,
        state.charm,
        countTiersReached(state.level, [10, 15]),
        Math.min(2, Math.floor(state.emberlingCount / 10)),
      ].join(),
      cape: [state.cloak, countTiersReached(state.level, [5, 10])].join(),
      shield: String(Math.min(4, Math.floor(state.shardCount / 3))),
    };
    const prev = this.builtKeys;
    this.builtKeys = keys;
    if (!prev || prev.sword !== keys.sword) this.model.reforgeSword(Math.min(4, state.honeCount));
    if (!prev || prev.body !== keys.body) buildBodyGear(this, state);
    if (!prev || prev.cape !== keys.cape) buildCapeGear(this, state);
    if (!prev || prev.shield !== keys.shield) buildShieldGear(this, state);
    if (prev && !silent) announceNewGear(this, prev, state);
    animateGear(this, dt, state);
  }

  /** internal */
  queueToast(text: string) {
    if (!text) return;
    if (!this.queuedToasts.length && this.toastDelay <= 0) this.toastDelay = 0.5; // let the purchase / banner land first
    this.queuedToasts.push(text);
    if (this.queuedToasts.length > 2) this.queuedToasts.splice(0, this.queuedToasts.length - 2); // a burst of changes: keep the latest
  }
}
