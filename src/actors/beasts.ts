import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addRim } from './body';
import { skinMerge } from './merge';
import { clamp, damp, lerp, rng } from '../core/math';

/**
 * Four- and eight-legged monsters. Built from simple parts, merged per joint and
 * material (few draw calls), animated procedurally: gaits, crouch-and-pounce,
 * bites, rearing, howls, death curls.
 */
export type BeastMode = 'idle' | 'move' | 'windup' | 'strike' | 'recover' | 'hurt' | 'dead' | 'howl' | 'spit' | 'rear';
export interface BeastAnimInput {
  speed: number;
  mode: BeastMode;
  progress: number;
  timeDead?: number;
  flash?: number;
  flashColor?: number;
}

const sphere = (radius: number, widthSegments = 12, heightSegments = 9) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);
const capsule = (radius: number, length: number, radialSegments = 8) =>
  new THREE.CapsuleGeometry(radius, length, 3, radialSegments);

/** Collects geometry per (joint, material) and merges it at the end. */
class PartCollector {
  private geometriesByJoint = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  add(
    joint: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: [number, number, number] = [0, 0, 0],
    rotation: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
  ) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(part.attributes))
      if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    part.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
      ),
    );
    if (!this.geometriesByJoint.has(joint)) this.geometriesByJoint.set(joint, new Map());
    const geometriesByMaterial = this.geometriesByJoint.get(joint)!;
    if (!geometriesByMaterial.has(material)) geometriesByMaterial.set(material, []);
    geometriesByMaterial.get(material)!.push(part);
  }
  build(shadows = true) {
    for (const [joint, geometriesByMaterial] of this.geometriesByJoint)
      for (const [material, geometries] of geometriesByMaterial) {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        mesh.castShadow = shadows && !(material as THREE.MeshBasicMaterial).isMeshBasicMaterial;
        joint.add(mesh);
      }
  }
}

/**
 * The whole beast becomes one skinned mesh driven by its joints (plus one for its glowing eyes and marks).
 * Returns the materials to flash: the beast's own palette material, where only the parts that used to
 * flash (the `flash` materials) react to its emissive.
 */
function mergeBeastIntoSkinnedMesh(
  root: THREE.Object3D,
  flash: THREE.MeshStandardMaterial[],
): THREE.MeshStandardMaterial[] {
  const merged = skinMerge(root, { own: true, flash: new Set(flash) });
  return merged.palettes.length ? merged.palettes : flash;
}

function furMaterial(color: number, roughness = 0.95) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
  addRim(material, 0.45);
  return material;
}
const glowMaterial = (color: THREE.Color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

// ============================================================ Wolf
export class WolfModel {
  root = new THREE.Group();
  private body = new THREE.Group();
  private chest = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private tail: THREE.Group[] = [];
  private legs: { hip: THREE.Group; knee: THREE.Group; isFront: boolean; side: number }[] = [];
  flashMaterials: THREE.MeshStandardMaterial[] = [];
  private gaitPhase = rng();
  private clock = rng() * 10;
  private pitch = 0;

  constructor(
    public scale = 1,
    coat = 0x6f6a64,
    belly = 0xb8b0a4,
    eye = new THREE.Color(5, 1.2, 0.3),
  ) {
    const parts = new PartCollector();
    const fur = furMaterial(coat),
      bellyFur = furMaterial(belly),
      darkFur = furMaterial(0x2a2624),
      toothMaterial = furMaterial(0xf0ead8, 0.5);
    const eyeMaterial = glowMaterial(eye);
    this.flashMaterials = [fur, bellyFur, darkFur];
    this.root.add(this.body);
    this.body.position.set(0, 0.66, 0);
    // torso: deep chest, tucked waist, a mane ruff
    parts.add(this.body, capsule(0.2, 0.55, 10), fur, [0, 0.02, -0.05], [Math.PI / 2, 0, 0], [0.9, 1, 0.95]);
    parts.add(this.body, sphere(0.27), fur, [0, 0.04, 0.27], [0, 0, 0], [0.92, 1.05, 1.1]);
    parts.add(this.body, sphere(0.2), bellyFur, [0, -0.09, 0.22], [0, 0, 0], [0.75, 0.8, 1.2]);
    parts.add(this.body, sphere(0.19), fur, [0, 0.02, -0.38], [0, 0, 0], [0.95, 0.95, 1.05]);
    for (let i = 0; i < 9; i++) {
      // shaggy tufts along the neck and spine
      const tuftZ = 0.45 - i * 0.1;
      parts.add(
        this.body,
        new THREE.ConeGeometry(0.07, 0.2, 4),
        i < 4 ? fur : darkFur,
        [0, 0.2 + (i < 4 ? 0.05 : 0), tuftZ],
        [-1.0, rng(), 0],
        [1, 1 + (i < 4 ? 0.4 : 0), 1],
      );
      if (i < 5)
        for (const side of [-1, 1])
          parts.add(
            this.body,
            new THREE.ConeGeometry(0.06, 0.18, 4),
            fur,
            [side * 0.2, 0.0, 0.42 - i * 0.05],
            [-0.9, 0, side * 1.1],
          );
    }
    this.chest.position.set(0, 0, 0.3);
    this.body.add(this.chest);
    this.neck.position.set(0, 0.12, 0.42);
    this.body.add(this.neck);
    parts.add(this.neck, capsule(0.13, 0.22, 8), fur, [0, 0.08, 0.08], [0.9, 0, 0]);
    this.head.position.set(0, 0.2, 0.2);
    this.neck.add(this.head);
    // skull, long snout, ears, glowing eyes
    parts.add(this.head, sphere(0.15), fur, [0, 0.03, 0], [0, 0, 0], [1, 0.9, 1.1]);
    parts.add(
      this.head,
      new THREE.CylinderGeometry(0.055, 0.1, 0.26, 8),
      fur,
      [0, -0.01, 0.2],
      [Math.PI / 2, 0, 0],
      [1, 1, 0.8],
    );
    parts.add(this.head, sphere(0.04), darkFur, [0, 0.02, 0.33]);
    parts.add(this.head, sphere(0.09), bellyFur, [0, -0.06, 0.08], [0, 0, 0], [1.2, 0.6, 1.2]);
    for (const side of [-1, 1]) {
      parts.add(
        this.head,
        new THREE.ConeGeometry(0.055, 0.15, 4),
        fur,
        [side * 0.08, 0.15, -0.04],
        [-0.2, 0, -side * 0.25],
      );
      parts.add(this.head, sphere(0.024, 8, 6), eyeMaterial, [side * 0.07, 0.05, 0.12]);
      parts.add(
        this.head,
        new THREE.BoxGeometry(0.06, 0.012, 0.03),
        darkFur,
        [side * 0.07, 0.085, 0.12],
        [0, 0, side * 0.4],
      ); // angry brow
      for (let k = 0; k < 3; k++)
        parts.add(
          this.head,
          new THREE.ConeGeometry(0.012, 0.045, 4),
          toothMaterial,
          [side * 0.045, -0.06, 0.16 + k * 0.05],
          [Math.PI, 0, 0],
        );
    }
    this.jaw.position.set(0, -0.06, 0.05);
    this.head.add(this.jaw);
    parts.add(
      this.jaw,
      new THREE.CylinderGeometry(0.04, 0.07, 0.24, 8),
      bellyFur,
      [0, -0.02, 0.14],
      [Math.PI / 2, 0, 0],
      [1, 1, 0.55],
    );
    for (const side of [-1, 1])
      for (let k = 0; k < 2; k++)
        parts.add(this.jaw, new THREE.ConeGeometry(0.011, 0.04, 4), toothMaterial, [
          side * 0.035,
          0.02,
          0.12 + k * 0.07,
        ]);
    // legs: front shoulder/forearm, hind thigh/hock
    for (const [front, z] of [
      [true, 0.32],
      [false, -0.36],
    ] as const)
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.13, -0.02, z);
        const knee = new THREE.Group();
        knee.position.set(0, -0.3, front ? 0.0 : -0.06);
        hip.add(knee);
        this.body.add(hip);
        if (front) {
          parts.add(hip, capsule(0.07, 0.2, 7), fur, [0, -0.14, 0]);
          parts.add(knee, capsule(0.045, 0.24, 6), fur, [0, -0.13, 0]);
        } else {
          parts.add(hip, capsule(0.1, 0.18, 7), fur, [0, -0.12, -0.02], [0.35, 0, 0]);
          parts.add(knee, capsule(0.045, 0.26, 6), fur, [0, -0.13, 0.03], [-0.25, 0, 0]);
        }
        parts.add(knee, sphere(0.055), darkFur, [0, -0.3, 0.05], [0, 0, 0], [1, 0.6, 1.4]);
        this.legs.push({ hip, knee, isFront: front, side });
      }
    // bushy tail in two segments
    let parent: THREE.Object3D = this.body;
    for (let i = 0; i < 2; i++) {
      const segment = new THREE.Group();
      segment.position.set(0, i ? 0 : 0.08, i ? -0.25 : -0.5);
      parent.add(segment);
      parts.add(
        segment,
        capsule(0.07 - i * 0.01, 0.2, 7),
        i ? darkFur : fur,
        [0, 0, -0.13],
        [Math.PI / 2, 0, 0],
        [1, 1, 1],
      );
      this.tail.push(segment);
      parent = segment;
    }
    parts.build();
    this.flashMaterials = mergeBeastIntoSkinnedMesh(this.root, this.flashMaterials);
    this.root.scale.setScalar(scale);
  }

  flash(color: number, intensity: number) {
    for (const material of this.flashMaterials) {
      material.emissive.set(color);
      material.emissiveIntensity = intensity;
    }
  }

  update(dt: number, input: BeastAnimInput) {
    this.clock += dt;
    const relativeSpeed = input.speed / this.scale;
    const gallop = clamp((relativeSpeed - 4) / 3, 0, 1);
    const moving = clamp(relativeSpeed / 0.8, 0, 1);
    this.gaitPhase = (this.gaitPhase + dt * (1.2 + relativeSpeed * (0.45 - gallop * 0.12))) % 1;
    const phaseAngle = this.gaitPhase * Math.PI * 2;
    let bodyY = 0.66,
      pitch = 0,
      roll = 0,
      headPitch = -0.15,
      neckPitch = 0,
      jawOpen = 0.05,
      tailUp = 0.3;
    // legs
    for (const [i, leg] of this.legs.entries()) {
      // trot: diagonal pairs together; gallop: front pair, then hind pair
      const trotPhaseOffset = (leg.isFront ? 0 : Math.PI) + (leg.side > 0 ? Math.PI : 0);
      const gallopPhaseOffset = (leg.isFront ? 0 : Math.PI * 0.9) + (leg.side > 0 ? 0.35 : 0);
      const phaseOffset = lerp(trotPhaseOffset, gallopPhaseOffset, gallop);
      const legSwing = Math.sin(phaseAngle + phaseOffset);
      const swingAmplitude = lerp(0.45, 0.85, gallop) * moving;
      leg.hip.rotation.x = legSwing * swingAmplitude + (leg.isFront ? 0 : 0.05);
      const lift = Math.max(0, Math.cos(phaseAngle + phaseOffset)) * swingAmplitude * 1.4;
      leg.knee.rotation.x = leg.isFront ? lift : -lift * 0.8;
      void i;
    }
    bodyY -= Math.abs(Math.sin(phaseAngle * 2)) * 0.03 * moving * (1 - gallop) + Math.sin(phaseAngle) * 0.06 * gallop;
    pitch = Math.sin(phaseAngle) * 0.12 * gallop;
    headPitch += Math.sin(phaseAngle * 2) * 0.05 * moving;
    tailUp = 0.25 + moving * 0.1;

    switch (input.mode) {
      case 'windup': // crouch low, head down, snarl
        bodyY -= 0.2 * input.progress;
        pitch += 0.12 * input.progress;
        headPitch = -0.35 * input.progress;
        neckPitch = 0.25 * input.progress;
        jawOpen = 0.35 * input.progress;
        tailUp = -0.2;
        for (const leg of this.legs) {
          leg.hip.rotation.x = leg.isFront ? -0.5 * input.progress : 0.6 * input.progress;
          leg.knee.rotation.x = leg.isFront ? 1.0 * input.progress : -1.1 * input.progress;
        }
        roll = Math.sin(this.clock * 40) * 0.02 * input.progress;
        break;
      case 'strike': // airborne pounce: stretched out, jaws wide
        pitch = -0.35 + input.progress * 0.5;
        jawOpen = 0.8 * (1 - input.progress * 0.6);
        headPitch = 0.2;
        neckPitch = -0.2;
        tailUp = 0.1;
        for (const leg of this.legs) {
          leg.hip.rotation.x = leg.isFront ? -1.2 : 1.0;
          leg.knee.rotation.x = leg.isFront ? 0.2 : -0.3;
        }
        break;
      case 'recover':
        jawOpen = 0.1;
        headPitch = -0.1;
        break;
      case 'howl': // sit back, muzzle to the sky
        bodyY -= 0.2 * input.progress;
        pitch = -0.55 * input.progress;
        neckPitch = -0.7 * input.progress;
        headPitch = -0.4 * input.progress;
        jawOpen = 0.45 * input.progress * (0.8 + Math.sin(this.clock * 6) * 0.2);
        for (const leg of this.legs)
          if (!leg.isFront) {
            leg.hip.rotation.x = -1.2 * input.progress;
            leg.knee.rotation.x = 1.6 * input.progress;
          }
        break;
      case 'hurt':
        pitch = 0.25 * input.progress;
        headPitch = 0.3 * input.progress;
        jawOpen = 0.4 * input.progress;
        roll = 0.2 * input.progress;
        break;
      case 'dead': {
        const deathProgress = clamp((input.timeDead ?? 0) * 2.2, 0, 1);
        roll = (deathProgress * Math.PI) / 2;
        bodyY = lerp(0.66, 0.24, deathProgress);
        jawOpen = 0.4;
        headPitch = 0.2;
        tailUp = -0.3;
        for (const leg of this.legs) {
          leg.hip.rotation.x = leg.isFront ? -0.4 : 0.4;
          leg.knee.rotation.x = leg.isFront ? 0.3 : -0.3;
        }
        break;
      }
    }
    if (input.mode !== 'dead' && input.mode !== 'howl' && input.mode !== 'strike')
      jawOpen += Math.max(0, Math.sin(this.clock * 2.2)) * 0.06; // panting
    this.pitch = lerp(this.pitch, pitch, damp(14, dt));
    this.body.position.y = lerp(this.body.position.y, bodyY, damp(16, dt));
    this.body.rotation.set(this.pitch, 0, roll);
    this.neck.rotation.x = lerp(this.neck.rotation.x, neckPitch, damp(12, dt));
    this.head.rotation.x = lerp(this.head.rotation.x, headPitch, damp(12, dt));
    this.jaw.rotation.x = lerp(this.jaw.rotation.x, jawOpen, damp(20, dt));
    this.tail[0].rotation.x = lerp(this.tail[0].rotation.x, -tailUp, damp(6, dt));
    this.tail[0].rotation.y = Math.sin(this.clock * (moving > 0.5 ? 9 : 2.5)) * 0.3;
    this.tail[1].rotation.y = Math.sin(this.clock * (moving > 0.5 ? 9 : 2.5) - 1) * 0.35;
    if (input.flash) this.flash(input.flashColor ?? 0xffffff, input.flash);
    else this.flash(0, 0);
  }
}

// ============================================================ Spider
export class SpiderModel {
  root = new THREE.Group();
  private body = new THREE.Group();
  private abdomen = new THREE.Group();
  private fangs: THREE.Group[] = [];
  private legs: {
    base: THREE.Group;
    femur: THREE.Group;
    tibia: THREE.Group;
    side: number;
    pairIndex: number;
    restYaw: number;
  }[] = [];
  flashMaterials: THREE.MeshStandardMaterial[] = [];
  private gaitPhase = rng();
  private clock = rng() * 10;
  private glowMaterial: THREE.MeshBasicMaterial;

  constructor(
    public scale = 1,
    shell = 0x2b2230,
    mark = new THREE.Color(4.5, 0.6, 0.3),
    boss = false,
  ) {
    const parts = new PartCollector();
    const chitinMaterial = new THREE.MeshStandardMaterial({ color: shell, roughness: 0.35, metalness: 0.2 });
    const hairMaterial = furMaterial(new THREE.Color(shell).multiplyScalar(1.5).getHex());
    const jointMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(shell).lerp(new THREE.Color(0x8a2a2a), 0.4).getHex(),
      roughness: 0.5,
    });
    addRim(chitinMaterial, 0.5, new THREE.Color(0.8, 0.6, 1));
    this.glowMaterial = glowMaterial(mark);
    this.flashMaterials = [chitinMaterial, hairMaterial, jointMaterial];
    this.root.add(this.body);
    this.body.position.y = 0.45;
    // cephalothorax with an eye cluster
    parts.add(this.body, sphere(0.22, 14, 10), chitinMaterial, [0, 0, 0.12], [0, 0, 0], [1, 0.7, 1.15]);
    const eyes: [number, number, number, number][] = [
      [-0.05, 0.1, 0.33, 0.035],
      [0.05, 0.1, 0.33, 0.035],
      [-0.11, 0.08, 0.3, 0.022],
      [0.11, 0.08, 0.3, 0.022],
      [-0.07, 0.14, 0.28, 0.018],
      [0.07, 0.14, 0.28, 0.018],
      [-0.14, 0.05, 0.25, 0.015],
      [0.14, 0.05, 0.25, 0.015],
    ];
    for (const [x, y, z, r] of eyes) parts.add(this.body, sphere(r, 8, 6), this.glowMaterial, [x, y, z]);
    // fangs
    for (const side of [-1, 1]) {
      const fang = new THREE.Group();
      fang.position.set(side * 0.06, -0.04, 0.33);
      this.body.add(fang);
      parts.add(fang, capsule(0.035, 0.06, 6), jointMaterial, [0, -0.03, 0]);
      parts.add(
        fang,
        new THREE.ConeGeometry(0.022, 0.12, 5),
        chitinMaterial,
        [side * -0.01, -0.11, 0.02],
        [Math.PI - 0.3, 0, side * 0.2],
      );
      this.fangs.push(fang);
    }
    // abdomen: bulb with glowing markings, bristles
    this.abdomen.position.set(0, 0.08, -0.12);
    this.body.add(this.abdomen);
    parts.add(this.abdomen, sphere(0.36, 16, 12), chitinMaterial, [0, 0.08, -0.32], [0, 0, 0], [1, 0.85, 1.2]);
    parts.add(this.abdomen, sphere(0.1, 8, 6), this.glowMaterial, [0, 0.33, -0.3], [0, 0, 0], [0.6, 0.25, 1.6]);
    for (const side of [-1, 1]) {
      parts.add(
        this.abdomen,
        sphere(0.07, 8, 6),
        this.glowMaterial,
        [side * 0.15, 0.3, -0.48],
        [0, 0, 0],
        [0.5, 0.25, 1.2],
      );
      parts.add(
        this.abdomen,
        sphere(0.06, 8, 6),
        this.glowMaterial,
        [side * 0.2, 0.28, -0.18],
        [0, 0, 0],
        [0.45, 0.22, 1],
      );
    }
    for (let i = 0; i < 14; i++) {
      const bristleAngle = rng() * Math.PI * 2,
        bristleTilt = rng() * 1.2;
      const bristleNormal = new THREE.Vector3(
        Math.cos(bristleAngle) * Math.sin(bristleTilt + 0.3),
        Math.cos(bristleTilt + 0.3),
        Math.sin(bristleAngle) * Math.sin(bristleTilt + 0.3) * 1.2 - 0.2,
      );
      parts.add(
        this.abdomen,
        new THREE.ConeGeometry(0.015, boss ? 0.2 : 0.1, 4),
        hairMaterial,
        [bristleNormal.x * 0.33, 0.08 + bristleNormal.y * 0.3, -0.32 + bristleNormal.z * 0.35],
        [Math.acos(bristleNormal.y) * 0.8, bristleAngle, 0],
      );
    }
    if (boss) {
      // egg sacs and spines on the broodmother
      const eggMaterial = new THREE.MeshStandardMaterial({
        color: 0xe8e0c8,
        roughness: 0.4,
        transparent: true,
        opacity: 0.9,
        emissive: 0x6a8a20,
        emissiveIntensity: 0.4,
      });
      for (let i = 0; i < 5; i++) {
        const bristleAngle = (i / 5) * Math.PI * 2;
        parts.add(this.abdomen, sphere(0.08, 8, 6), eggMaterial, [
          Math.cos(bristleAngle) * 0.2,
          0.36,
          -0.32 + Math.sin(bristleAngle) * 0.22,
        ]);
      }
      for (let i = 0; i < 6; i++)
        parts.add(
          this.body,
          new THREE.ConeGeometry(0.03, 0.22, 5),
          chitinMaterial,
          [(i % 2 ? 1 : -1) * 0.1, 0.16, 0.0 + Math.floor(i / 2) * 0.08],
          [-0.5, 0, (i % 2 ? -1 : 1) * 0.4],
        );
    }
    // 8 legs: coxa at the body, femur up and out, tibia down to the ground
    for (let i = 0; i < 4; i++)
      for (const side of [-1, 1]) {
        const base = new THREE.Group();
        const yaw0 = side * (0.55 + i * 0.62); // fan out from front to back
        base.position.set(side * 0.12, 0, 0.22 - i * 0.1);
        base.rotation.y = yaw0;
        this.body.add(base);
        const femur = new THREE.Group();
        base.add(femur);
        const tibia = new THREE.Group();
        tibia.position.set(0, 0, 0.42);
        femur.add(tibia);
        parts.add(femur, capsule(0.035, 0.38, 6), chitinMaterial, [0, 0, 0.21], [Math.PI / 2, 0, 0]);
        parts.add(femur, sphere(0.045, 8, 6), jointMaterial, [0, 0, 0.42]);
        for (let k = 0; k < 3; k++)
          parts.add(
            femur,
            new THREE.ConeGeometry(0.008, 0.06, 3),
            hairMaterial,
            [0, 0.03, 0.1 + k * 0.1],
            [-0.6, 0, 0],
          );
        parts.add(tibia, capsule(0.026, 0.62, 6), chitinMaterial, [0, 0, 0.34], [Math.PI / 2, 0, 0]);
        parts.add(tibia, new THREE.ConeGeometry(0.022, 0.08, 5), jointMaterial, [0, 0, 0.7], [Math.PI / 2, 0, 0]);
        this.legs.push({ base, femur, tibia, side, pairIndex: i, restYaw: base.rotation.y });
      }
    parts.build();
    this.flashMaterials = mergeBeastIntoSkinnedMesh(this.root, this.flashMaterials);
    this.root.scale.setScalar(scale);
  }

  flash(color: number, intensity: number) {
    for (const material of this.flashMaterials) {
      material.emissive.set(color);
      material.emissiveIntensity = intensity;
    }
  }

  update(dt: number, input: BeastAnimInput) {
    this.clock += dt;
    const relativeSpeed = input.speed / this.scale;
    const moving = clamp(relativeSpeed / 0.5, 0, 1);
    this.gaitPhase = (this.gaitPhase + dt * (1.5 + relativeSpeed * 1.1)) % 1;
    const phaseAngle = this.gaitPhase * Math.PI * 2;
    let bodyY = 0.45,
      pitch = 0,
      fang = 0.1,
      curl = 0,
      rear = 0,
      abdomenPump = 0;
    switch (input.mode) {
      case 'windup':
        rear = input.progress;
        fang = 0.6 * input.progress;
        bodyY -= 0.1 * input.progress;
        break;
      case 'rear':
        rear = input.progress * 1.3;
        fang = 0.7 * input.progress;
        break;
      case 'strike':
        pitch = 0.3 * (1 - input.progress);
        fang = 0.9 * (1 - input.progress);
        break;
      case 'spit':
        abdomenPump = input.progress;
        fang = 0.5;
        pitch = -0.15 * input.progress;
        break;
      case 'hurt':
        bodyY -= 0.08 * input.progress;
        pitch = 0.2 * input.progress;
        break;
      case 'dead':
        curl = clamp((input.timeDead ?? 0) * 2, 0, 1);
        bodyY = lerp(0.45, 0.2, curl);
        break;
    }
    pitch -= rear * 0.55;
    // alternating tetrapod gait: legs 0 and 2 on one side step with 1 and 3 on the other
    for (const leg of this.legs) {
      const gaitGroup = (leg.pairIndex + (leg.side > 0 ? 1 : 0)) % 2;
      const legPhase = phaseAngle + gaitGroup * Math.PI;
      const swing = Math.sin(legPhase) * 0.32 * moving;
      const lift = Math.max(0, Math.cos(legPhase)) * 0.45 * moving;
      const isFrontLeg = leg.pairIndex === 0 || (leg.pairIndex === 1 && input.mode === 'rear');
      const raise = isFrontLeg ? rear * 1.1 : 0;
      leg.base.rotation.y = leg.restYaw + swing * leg.side;
      // femur rises out of the body, tibia angles down to the ground
      leg.femur.rotation.x = -0.6 - lift - raise + curl * 0.9 + Math.sin(this.clock * 1.7 + leg.pairIndex) * 0.03;
      leg.tibia.rotation.x = 2.0 - lift * 0.3 - raise * 0.4 + curl * 0.8;
    }
    bodyY += Math.sin(phaseAngle * 2) * 0.02 * moving + Math.sin(this.clock * 2) * 0.01;
    this.body.position.y = lerp(this.body.position.y, bodyY, damp(14, dt));
    this.body.rotation.x = lerp(this.body.rotation.x, pitch, damp(12, dt));
    this.abdomen.rotation.x = Math.sin(this.clock * 1.5) * 0.05 - abdomenPump * 0.5 + rear * 0.6;
    this.abdomen.scale.setScalar(
      1 + Math.sin(this.clock * (abdomenPump > 0 ? 18 : 2)) * (abdomenPump > 0 ? 0.05 : 0.015),
    );
    for (const [i, fangGroup] of this.fangs.entries())
      fangGroup.rotation.y = (i ? -1 : 1) * (fang + Math.sin(this.clock * 9) * 0.05 * fang);
    if (input.flash) this.flash(input.flashColor ?? 0xffffff, input.flash);
    else this.flash(0, 0);
  }
}
