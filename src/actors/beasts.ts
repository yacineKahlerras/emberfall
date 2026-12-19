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
export interface BeastAnim {
  speed: number;
  mode: BeastMode;
  k: number;
  deadT?: number;
  flash?: number;
  flashColor?: number;
}

const sph = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number, s = 8) => new THREE.CapsuleGeometry(r, l, 3, s);

/** Collects geometry per (joint, material) and merges it at the end. */
class Parts {
  private list = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  add(
    j: THREE.Object3D,
    g: THREE.BufferGeometry,
    m: THREE.Material,
    p: [number, number, number] = [0, 0, 0],
    r: [number, number, number] = [0, 0, 0],
    s: [number, number, number] = [1, 1, 1],
  ) {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...p),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
        new THREE.Vector3(...s),
      ),
    );
    if (!this.list.has(j)) this.list.set(j, new Map());
    const byM = this.list.get(j)!;
    if (!byM.has(m)) byM.set(m, []);
    byM.get(m)!.push(geo);
  }
  build(shadows = true) {
    for (const [j, byM] of this.list)
      for (const [m, geos] of byM) {
        const mesh = new THREE.Mesh(mergeGeometries(geos), m);
        mesh.castShadow = shadows && !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial;
        j.add(mesh);
      }
  }
}

/**
 * The whole beast becomes one skinned mesh driven by its joints (plus one for its glowing eyes and marks).
 * Returns the materials to flash: the beast's own palette material, where only the parts that used to
 * flash (the `flash` materials) react to its emissive.
 */
function mergeBeast(root: THREE.Object3D, flash: THREE.MeshStandardMaterial[]): THREE.MeshStandardMaterial[] {
  const m = skinMerge(root, { own: true, flash: new Set(flash) });
  return m.palettes.length ? m.palettes : flash;
}

function furMat(color: number, rough = 0.95) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true });
  addRim(m, 0.45);
  return m;
}
const glowMat = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });

// ============================================================ Wolf
export class WolfModel {
  root = new THREE.Group();
  private body = new THREE.Group();
  private chest = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private tail: THREE.Group[] = [];
  private legs: { hip: THREE.Group; knee: THREE.Group; front: boolean; side: number }[] = [];
  mats: THREE.MeshStandardMaterial[] = [];
  private phase = rng();
  private t = rng() * 10;
  private pitch = 0;

  constructor(
    public scale = 1,
    coat = 0x6f6a64,
    belly = 0xb8b0a4,
    eye = new THREE.Color(5, 1.2, 0.3),
  ) {
    const P = new Parts();
    const fur = furMat(coat),
      light = furMat(belly),
      dark = furMat(0x2a2624),
      tooth = furMat(0xf0ead8, 0.5);
    const eyeM = glowMat(eye);
    this.mats = [fur, light, dark];
    this.root.add(this.body);
    this.body.position.set(0, 0.66, 0);
    // torso: deep chest, tucked waist, a mane ruff
    P.add(this.body, cap(0.2, 0.55, 10), fur, [0, 0.02, -0.05], [Math.PI / 2, 0, 0], [0.9, 1, 0.95]);
    P.add(this.body, sph(0.27), fur, [0, 0.04, 0.27], [0, 0, 0], [0.92, 1.05, 1.1]);
    P.add(this.body, sph(0.2), light, [0, -0.09, 0.22], [0, 0, 0], [0.75, 0.8, 1.2]);
    P.add(this.body, sph(0.19), fur, [0, 0.02, -0.38], [0, 0, 0], [0.95, 0.95, 1.05]);
    for (let i = 0; i < 9; i++) {
      // shaggy tufts along the neck and spine
      const z = 0.45 - i * 0.1;
      P.add(
        this.body,
        new THREE.ConeGeometry(0.07, 0.2, 4),
        i < 4 ? fur : dark,
        [0, 0.2 + (i < 4 ? 0.05 : 0), z],
        [-1.0, rng(), 0],
        [1, 1 + (i < 4 ? 0.4 : 0), 1],
      );
      if (i < 5)
        for (const sx of [-1, 1])
          P.add(
            this.body,
            new THREE.ConeGeometry(0.06, 0.18, 4),
            fur,
            [sx * 0.2, 0.0, 0.42 - i * 0.05],
            [-0.9, 0, sx * 1.1],
          );
    }
    this.chest.position.set(0, 0, 0.3);
    this.body.add(this.chest);
    this.neck.position.set(0, 0.12, 0.42);
    this.body.add(this.neck);
    P.add(this.neck, cap(0.13, 0.22, 8), fur, [0, 0.08, 0.08], [0.9, 0, 0]);
    this.head.position.set(0, 0.2, 0.2);
    this.neck.add(this.head);
    // skull, long snout, ears, glowing eyes
    P.add(this.head, sph(0.15), fur, [0, 0.03, 0], [0, 0, 0], [1, 0.9, 1.1]);
    P.add(
      this.head,
      new THREE.CylinderGeometry(0.055, 0.1, 0.26, 8),
      fur,
      [0, -0.01, 0.2],
      [Math.PI / 2, 0, 0],
      [1, 1, 0.8],
    );
    P.add(this.head, sph(0.04), dark, [0, 0.02, 0.33]);
    P.add(this.head, sph(0.09), light, [0, -0.06, 0.08], [0, 0, 0], [1.2, 0.6, 1.2]);
    for (const sx of [-1, 1]) {
      P.add(this.head, new THREE.ConeGeometry(0.055, 0.15, 4), fur, [sx * 0.08, 0.15, -0.04], [-0.2, 0, -sx * 0.25]);
      P.add(this.head, sph(0.024, 8, 6), eyeM, [sx * 0.07, 0.05, 0.12]);
      P.add(this.head, new THREE.BoxGeometry(0.06, 0.012, 0.03), dark, [sx * 0.07, 0.085, 0.12], [0, 0, sx * 0.4]); // angry brow
      for (let k = 0; k < 3; k++)
        P.add(
          this.head,
          new THREE.ConeGeometry(0.012, 0.045, 4),
          tooth,
          [sx * 0.045, -0.06, 0.16 + k * 0.05],
          [Math.PI, 0, 0],
        );
    }
    this.jaw.position.set(0, -0.06, 0.05);
    this.head.add(this.jaw);
    P.add(
      this.jaw,
      new THREE.CylinderGeometry(0.04, 0.07, 0.24, 8),
      light,
      [0, -0.02, 0.14],
      [Math.PI / 2, 0, 0],
      [1, 1, 0.55],
    );
    for (const sx of [-1, 1])
      for (let k = 0; k < 2; k++)
        P.add(this.jaw, new THREE.ConeGeometry(0.011, 0.04, 4), tooth, [sx * 0.035, 0.02, 0.12 + k * 0.07]);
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
          P.add(hip, cap(0.07, 0.2, 7), fur, [0, -0.14, 0]);
          P.add(knee, cap(0.045, 0.24, 6), fur, [0, -0.13, 0]);
        } else {
          P.add(hip, cap(0.1, 0.18, 7), fur, [0, -0.12, -0.02], [0.35, 0, 0]);
          P.add(knee, cap(0.045, 0.26, 6), fur, [0, -0.13, 0.03], [-0.25, 0, 0]);
        }
        P.add(knee, sph(0.055), dark, [0, -0.3, 0.05], [0, 0, 0], [1, 0.6, 1.4]);
        this.legs.push({ hip, knee, front, side });
      }
    // bushy tail in two segments
    let parent: THREE.Object3D = this.body;
    for (let i = 0; i < 2; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i ? 0 : 0.08, i ? -0.25 : -0.5);
      parent.add(seg);
      P.add(seg, cap(0.07 - i * 0.01, 0.2, 7), i ? dark : fur, [0, 0, -0.13], [Math.PI / 2, 0, 0], [1, 1, 1]);
      this.tail.push(seg);
      parent = seg;
    }
    P.build();
    this.mats = mergeBeast(this.root, this.mats);
    this.root.scale.setScalar(scale);
  }

  flash(color: number, k: number) {
    for (const m of this.mats) {
      m.emissive.set(color);
      m.emissiveIntensity = k;
    }
  }

  update(dt: number, s: BeastAnim) {
    this.t += dt;
    const sp = s.speed / this.scale;
    const gallop = clamp((sp - 4) / 3, 0, 1);
    const moving = clamp(sp / 0.8, 0, 1);
    this.phase = (this.phase + dt * (1.2 + sp * (0.45 - gallop * 0.12))) % 1;
    const ph = this.phase * Math.PI * 2;
    let bodyY = 0.66,
      pitch = 0,
      roll = 0,
      headP = -0.15,
      neckP = 0,
      jaw = 0.05,
      tailUp = 0.3;
    // legs
    for (const [i, L] of this.legs.entries()) {
      // trot: diagonal pairs together; gallop: front pair, then hind pair
      const trotOff = (L.front ? 0 : Math.PI) + (L.side > 0 ? Math.PI : 0);
      const galOff = (L.front ? 0 : Math.PI * 0.9) + (L.side > 0 ? 0.35 : 0);
      const off = lerp(trotOff, galOff, gallop);
      const a = Math.sin(ph + off);
      const amp = lerp(0.45, 0.85, gallop) * moving;
      L.hip.rotation.x = a * amp + (L.front ? 0 : 0.05);
      const lift = Math.max(0, Math.cos(ph + off)) * amp * 1.4;
      L.knee.rotation.x = L.front ? lift : -lift * 0.8;
      void i;
    }
    bodyY -= Math.abs(Math.sin(ph * 2)) * 0.03 * moving * (1 - gallop) + Math.sin(ph) * 0.06 * gallop;
    pitch = Math.sin(ph) * 0.12 * gallop;
    headP += Math.sin(ph * 2) * 0.05 * moving;
    tailUp = 0.25 + moving * 0.1;

    switch (s.mode) {
      case 'windup': // crouch low, head down, snarl
        bodyY -= 0.2 * s.k;
        pitch += 0.12 * s.k;
        headP = -0.35 * s.k;
        neckP = 0.25 * s.k;
        jaw = 0.35 * s.k;
        tailUp = -0.2;
        for (const L of this.legs) {
          L.hip.rotation.x = L.front ? -0.5 * s.k : 0.6 * s.k;
          L.knee.rotation.x = L.front ? 1.0 * s.k : -1.1 * s.k;
        }
        roll = Math.sin(this.t * 40) * 0.02 * s.k;
        break;
      case 'strike': // airborne pounce: stretched out, jaws wide
        pitch = -0.35 + s.k * 0.5;
        jaw = 0.8 * (1 - s.k * 0.6);
        headP = 0.2;
        neckP = -0.2;
        tailUp = 0.1;
        for (const L of this.legs) {
          L.hip.rotation.x = L.front ? -1.2 : 1.0;
          L.knee.rotation.x = L.front ? 0.2 : -0.3;
        }
        break;
      case 'recover':
        jaw = 0.1;
        headP = -0.1;
        break;
      case 'howl': // sit back, muzzle to the sky
        bodyY -= 0.2 * s.k;
        pitch = -0.55 * s.k;
        neckP = -0.7 * s.k;
        headP = -0.4 * s.k;
        jaw = 0.45 * s.k * (0.8 + Math.sin(this.t * 6) * 0.2);
        for (const L of this.legs)
          if (!L.front) {
            L.hip.rotation.x = -1.2 * s.k;
            L.knee.rotation.x = 1.6 * s.k;
          }
        break;
      case 'hurt':
        pitch = 0.25 * s.k;
        headP = 0.3 * s.k;
        jaw = 0.4 * s.k;
        roll = 0.2 * s.k;
        break;
      case 'dead': {
        const d = clamp((s.deadT ?? 0) * 2.2, 0, 1);
        roll = (d * Math.PI) / 2;
        bodyY = lerp(0.66, 0.24, d);
        jaw = 0.4;
        headP = 0.2;
        tailUp = -0.3;
        for (const L of this.legs) {
          L.hip.rotation.x = L.front ? -0.4 : 0.4;
          L.knee.rotation.x = L.front ? 0.3 : -0.3;
        }
        break;
      }
    }
    if (s.mode !== 'dead' && s.mode !== 'howl' && s.mode !== 'strike')
      jaw += Math.max(0, Math.sin(this.t * 2.2)) * 0.06; // panting
    this.pitch = lerp(this.pitch, pitch, damp(14, dt));
    this.body.position.y = lerp(this.body.position.y, bodyY, damp(16, dt));
    this.body.rotation.set(this.pitch, 0, roll);
    this.neck.rotation.x = lerp(this.neck.rotation.x, neckP, damp(12, dt));
    this.head.rotation.x = lerp(this.head.rotation.x, headP, damp(12, dt));
    this.jaw.rotation.x = lerp(this.jaw.rotation.x, jaw, damp(20, dt));
    this.tail[0].rotation.x = lerp(this.tail[0].rotation.x, -tailUp, damp(6, dt));
    this.tail[0].rotation.y = Math.sin(this.t * (moving > 0.5 ? 9 : 2.5)) * 0.3;
    this.tail[1].rotation.y = Math.sin(this.t * (moving > 0.5 ? 9 : 2.5) - 1) * 0.35;
    if (s.flash) this.flash(s.flashColor ?? 0xffffff, s.flash);
    else this.flash(0, 0);
  }
}

// ============================================================ Spider
export class SpiderModel {
  root = new THREE.Group();
  private body = new THREE.Group();
  private abdomen = new THREE.Group();
  private fangs: THREE.Group[] = [];
  private legs: { base: THREE.Group; femur: THREE.Group; tibia: THREE.Group; side: number; i: number; yaw0: number }[] =
    [];
  mats: THREE.MeshStandardMaterial[] = [];
  private phase = rng();
  private t = rng() * 10;
  private glow: THREE.MeshBasicMaterial;

  constructor(
    public scale = 1,
    shell = 0x2b2230,
    mark = new THREE.Color(4.5, 0.6, 0.3),
    boss = false,
  ) {
    const P = new Parts();
    const chitin = new THREE.MeshStandardMaterial({ color: shell, roughness: 0.35, metalness: 0.2 });
    const hair = furMat(new THREE.Color(shell).multiplyScalar(1.5).getHex());
    const joint = new THREE.MeshStandardMaterial({
      color: new THREE.Color(shell).lerp(new THREE.Color(0x8a2a2a), 0.4).getHex(),
      roughness: 0.5,
    });
    addRim(chitin, 0.5, new THREE.Color(0.8, 0.6, 1));
    this.glow = glowMat(mark);
    this.mats = [chitin, hair, joint];
    this.root.add(this.body);
    this.body.position.y = 0.45;
    // cephalothorax with an eye cluster
    P.add(this.body, sph(0.22, 14, 10), chitin, [0, 0, 0.12], [0, 0, 0], [1, 0.7, 1.15]);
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
    for (const [x, y, z, r] of eyes) P.add(this.body, sph(r, 8, 6), this.glow, [x, y, z]);
    // fangs
    for (const sx of [-1, 1]) {
      const f = new THREE.Group();
      f.position.set(sx * 0.06, -0.04, 0.33);
      this.body.add(f);
      P.add(f, cap(0.035, 0.06, 6), joint, [0, -0.03, 0]);
      P.add(f, new THREE.ConeGeometry(0.022, 0.12, 5), chitin, [sx * -0.01, -0.11, 0.02], [Math.PI - 0.3, 0, sx * 0.2]);
      this.fangs.push(f);
    }
    // abdomen: bulb with glowing markings, bristles
    this.abdomen.position.set(0, 0.08, -0.12);
    this.body.add(this.abdomen);
    P.add(this.abdomen, sph(0.36, 16, 12), chitin, [0, 0.08, -0.32], [0, 0, 0], [1, 0.85, 1.2]);
    P.add(this.abdomen, sph(0.1, 8, 6), this.glow, [0, 0.33, -0.3], [0, 0, 0], [0.6, 0.25, 1.6]);
    for (const sx of [-1, 1]) {
      P.add(this.abdomen, sph(0.07, 8, 6), this.glow, [sx * 0.15, 0.3, -0.48], [0, 0, 0], [0.5, 0.25, 1.2]);
      P.add(this.abdomen, sph(0.06, 8, 6), this.glow, [sx * 0.2, 0.28, -0.18], [0, 0, 0], [0.45, 0.22, 1]);
    }
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2,
        b = rng() * 1.2;
      const n = new THREE.Vector3(
        Math.cos(a) * Math.sin(b + 0.3),
        Math.cos(b + 0.3),
        Math.sin(a) * Math.sin(b + 0.3) * 1.2 - 0.2,
      );
      P.add(
        this.abdomen,
        new THREE.ConeGeometry(0.015, boss ? 0.2 : 0.1, 4),
        hair,
        [n.x * 0.33, 0.08 + n.y * 0.3, -0.32 + n.z * 0.35],
        [Math.acos(n.y) * 0.8, a, 0],
      );
    }
    if (boss) {
      // egg sacs and spines on the broodmother
      const egg = new THREE.MeshStandardMaterial({
        color: 0xe8e0c8,
        roughness: 0.4,
        transparent: true,
        opacity: 0.9,
        emissive: 0x6a8a20,
        emissiveIntensity: 0.4,
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        P.add(this.abdomen, sph(0.08, 8, 6), egg, [Math.cos(a) * 0.2, 0.36, -0.32 + Math.sin(a) * 0.22]);
      }
      for (let i = 0; i < 6; i++)
        P.add(
          this.body,
          new THREE.ConeGeometry(0.03, 0.22, 5),
          chitin,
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
        P.add(femur, cap(0.035, 0.38, 6), chitin, [0, 0, 0.21], [Math.PI / 2, 0, 0]);
        P.add(femur, sph(0.045, 8, 6), joint, [0, 0, 0.42]);
        for (let k = 0; k < 3; k++)
          P.add(femur, new THREE.ConeGeometry(0.008, 0.06, 3), hair, [0, 0.03, 0.1 + k * 0.1], [-0.6, 0, 0]);
        P.add(tibia, cap(0.026, 0.62, 6), chitin, [0, 0, 0.34], [Math.PI / 2, 0, 0]);
        P.add(tibia, new THREE.ConeGeometry(0.022, 0.08, 5), joint, [0, 0, 0.7], [Math.PI / 2, 0, 0]);
        this.legs.push({ base, femur, tibia, side, i, yaw0: base.rotation.y });
      }
    P.build();
    this.mats = mergeBeast(this.root, this.mats);
    this.root.scale.setScalar(scale);
  }

  flash(color: number, k: number) {
    for (const m of this.mats) {
      m.emissive.set(color);
      m.emissiveIntensity = k;
    }
  }

  update(dt: number, s: BeastAnim) {
    this.t += dt;
    const sp = s.speed / this.scale;
    const moving = clamp(sp / 0.5, 0, 1);
    this.phase = (this.phase + dt * (1.5 + sp * 1.1)) % 1;
    const ph = this.phase * Math.PI * 2;
    let bodyY = 0.45,
      pitch = 0,
      fang = 0.1,
      curl = 0,
      rear = 0,
      abd = 0;
    switch (s.mode) {
      case 'windup':
        rear = s.k;
        fang = 0.6 * s.k;
        bodyY -= 0.1 * s.k;
        break;
      case 'rear':
        rear = s.k * 1.3;
        fang = 0.7 * s.k;
        break;
      case 'strike':
        pitch = 0.3 * (1 - s.k);
        fang = 0.9 * (1 - s.k);
        break;
      case 'spit':
        abd = s.k;
        fang = 0.5;
        pitch = -0.15 * s.k;
        break;
      case 'hurt':
        bodyY -= 0.08 * s.k;
        pitch = 0.2 * s.k;
        break;
      case 'dead':
        curl = clamp((s.deadT ?? 0) * 2, 0, 1);
        bodyY = lerp(0.45, 0.2, curl);
        break;
    }
    pitch -= rear * 0.55;
    // alternating tetrapod gait: legs 0 and 2 on one side step with 1 and 3 on the other
    for (const L of this.legs) {
      const group = (L.i + (L.side > 0 ? 1 : 0)) % 2;
      const p = ph + group * Math.PI;
      const swing = Math.sin(p) * 0.32 * moving;
      const lift = Math.max(0, Math.cos(p)) * 0.45 * moving;
      const front = L.i === 0 || (L.i === 1 && s.mode === 'rear');
      const raise = front ? rear * 1.1 : 0;
      L.base.rotation.y = L.yaw0 + swing * L.side;
      // femur rises out of the body, tibia angles down to the ground
      L.femur.rotation.x = -0.6 - lift - raise + curl * 0.9 + Math.sin(this.t * 1.7 + L.i) * 0.03;
      L.tibia.rotation.x = 2.0 - lift * 0.3 - raise * 0.4 + curl * 0.8;
    }
    bodyY += Math.sin(ph * 2) * 0.02 * moving + Math.sin(this.t * 2) * 0.01;
    this.body.position.y = lerp(this.body.position.y, bodyY, damp(14, dt));
    this.body.rotation.x = lerp(this.body.rotation.x, pitch, damp(12, dt));
    this.abdomen.rotation.x = Math.sin(this.t * 1.5) * 0.05 - abd * 0.5 + rear * 0.6;
    this.abdomen.scale.setScalar(1 + Math.sin(this.t * (abd > 0 ? 18 : 2)) * (abd > 0 ? 0.05 : 0.015));
    for (const [i, f] of this.fangs.entries())
      f.rotation.y = (i ? -1 : 1) * (fang + Math.sin(this.t * 9) * 0.05 * fang);
    if (s.flash) this.flash(s.flashColor ?? 0xffffff, s.flash);
    else this.flash(0, 0);
  }
}
