import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../core/audio';
import { addRim } from './body';
import { Humanoid, swapGeometry } from './humanoid';
import { PartList, emptyGeometry } from './forge';
import { fx, glint, GLINT } from '../game/fx';
import { ui } from '../game/ui';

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
export interface GearState {
  hone: number;
  ember: boolean;
  armor: number;
  pauldrons: number;
  cloak: number;
  charm: number;
  level: number;
  shards: number;
  emberlings: number;
}

type BodyKind = 'metal' | 'matte' | 'gem' | 'glow';
type BoneName = 'torso' | 'hips' | 'armR' | 'armL' | 'head' | 'plume';
const BONES: BoneName[] = ['torso', 'hips', 'armR', 'armL', 'head', 'plume'];

const STEEL = 0xa7b0bb,
  GOLD = 0xd4af37,
  DARK = 0x3a3842,
  LEATHER = 0x5a3a22,
  CREAM = 0xd6c6a0;
const EMBER = new THREE.Color(1, 0.42, 0.12);
const LANTERN = new THREE.Color(1, 0.6, 0.22);
const CAPE_BLUE = 0x2c4a8a,
  CAPE_WARDEN = 0x7a1c16;

const ARMOR_NAMES = ['Padded Gambeson', 'Blued Steel Plate', 'Gilded Plate'];
const HONE_LINES = [
  '',
  'Honed +1: a gem now sits in the pommel',
  'Honed +2: a longer blade, a swept guard, gold in the fuller',
  'Honed +3: a leaf-shaped blade with ember-set quillons',
  'Honed +4: masterwork. The edge smoulders with ember light',
];

/** Thick curved plate: a lathed rectangle, part of a ring (phi from +Z toward +X). */
function plate(rBot: number, rTop: number, h: number, thick: number, phi0 = 0, phiLen = Math.PI * 2, seg = 16) {
  const pts = [
    new THREE.Vector2(rBot, -h / 2),
    new THREE.Vector2(rBot + thick, -h / 2),
    new THREE.Vector2(rTop + thick, h / 2),
    new THREE.Vector2(rTop, h / 2),
    new THREE.Vector2(rBot, -h / 2),
  ];
  const g = new THREE.LatheGeometry(pts, seg, phi0, phiLen).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

/** A leather strap laid over a surface along a polyline: one thin box per segment, facing outward. */
function strap(P: PartList<BodyKind>, kind: BodyKind, pts: THREE.Vector3[], w: number, t: number, color: number) {
  const m = new THREE.Matrix4();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1];
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const out = new THREE.Vector3(mid.x, 0, mid.z).normalize();
    const side = new THREE.Vector3().crossVectors(dir, out).normalize();
    out.crossVectors(side, dir).normalize();
    m.makeBasis(side, dir, out);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    P.add(kind, new THREE.BoxGeometry(w, len + t * 1.5, t), color, mid.toArray() as [number, number, number], q);
  }
}

/** Torso-local surface of the breastplate / back (z sign = front / back), plus a little clearance. */
function chestSurface(x: number, y: number, back: boolean) {
  const e1 = 0.18 * Math.sqrt(Math.max(0, 1 - (x / 0.2376) ** 2 - ((y - 0.33) / 0.231) ** 2));
  const e2 = 0.15 * Math.sqrt(Math.max(0, 1 - (x / 0.19) ** 2));
  const tabard = !back && Math.abs(x) < 0.125 && y > -0.03 && y < 0.47 ? 0.183 : 0;
  return (Math.max(e1, e2, tabard) + 0.012) * (back ? -1 : 1);
}

/** The cape cloth's shape (same formula the body builder bends it with), pushed `off` outward (-Z). */
function capePoint(x: number, y: number, off: number) {
  const down = -y;
  return new THREE.Vector3(x * (1 + down * 0.4), y, -x * x * 0.8 - down * 0.05 - Math.cos(x * 26) * 0.012 * down - off);
}
/** A patch of the cape surface between plane coords (x0..x1, y0..y1). */
function capeBand(x0: number, x1: number, y0: number, y1: number, nx: number, ny: number, off: number) {
  const pos: number[] = [];
  const P = (i: number, j: number) => capePoint(x0 + (x1 - x0) * (i / nx), y0 + (y1 - y0) * (j / ny), off).toArray();
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      pos.push(...P(i, j), ...P(i + 1, j), ...P(i + 1, j + 1), ...P(i, j), ...P(i + 1, j + 1), ...P(i, j + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** Flat shape laid onto the cape at plane coords (cx, cy). */
function capeShape(shape: THREE.Shape, cx: number, cy: number, off: number) {
  const g = new THREE.ShapeGeometry(shape, 6).toNonIndexed();
  g.deleteAttribute('uv');
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = capePoint(cx + p.getX(i), cy + p.getY(i), off);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function sunShape(r0: number, r1: number, n: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2,
      r = i % 2 ? r1 : r0;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

interface Sweep {
  rider: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  delay: number;
  size: number;
}

export class KnightGear {
  private base: { metal: THREE.SkinnedMesh; matte: THREE.SkinnedMesh } | null = null;
  private baseGeo: { metal: THREE.BufferGeometry; matte: THREE.BufferGeometry } | null = null;
  private skinned: { gem: THREE.SkinnedMesh; glow: THREE.SkinnedMesh } | null = null;
  private bindWorld = new Map<BoneName, { index: number; m: THREE.Matrix4 }>();
  private gemMat = new THREE.MeshStandardMaterial({
    color: 0x6a1208,
    emissive: 0xff4a12,
    emissiveIntensity: 0.9,
    metalness: 0.3,
    roughness: 0.12,
    flatShading: true,
  });
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private capeMetal = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.8,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  private shieldMetal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.3 });
  private cape: { cloth: THREE.Mesh; trim: THREE.Mesh; gem: THREE.Mesh; mat: THREE.MeshStandardMaterial } | null = null;
  private shield: { metal: THREE.Mesh; gem: THREE.Mesh; glow: THREE.Mesh; rim0: THREE.Color } | null = null;
  private keys: Record<string, string> | null = null;
  private sweeps: Sweep[] = [];
  private toasts: string[] = [];
  private toastT = 0;
  private flashT = 0;
  private t = 0;
  private state: GearState | null = null;

  /** Build before the model's x-ray silhouettes are made, so every gear mesh gets its twin. */
  constructor(private model: Humanoid) {
    addRim(this.capeMetal, 0.3);
    addRim(this.shieldMetal, 0.3);
    const root = model.root;
    const [matteMat, metalMat] = model.materials;
    let metal: THREE.SkinnedMesh | null = null,
      matte: THREE.SkinnedMesh | null = null;
    for (const c of root.children) {
      const s = c as THREE.SkinnedMesh;
      if (!s.isSkinnedMesh) continue;
      if (s.material === metalMat) metal = s;
      if (s.material === matteMat) matte = s;
    }
    if (metal && matte) {
      this.base = { metal, matte };
      metal.geometry.userData.keep = matte.geometry.userData.keep = true;
      this.baseGeo = { metal: metal.geometry, matte: matte.geometry };
      const sk = metal.skeleton;
      for (const name of BONES) {
        const bone = model.rig[name];
        const index = sk.bones.indexOf(bone);
        if (index >= 0) this.bindWorld.set(name, { index, m: sk.boneInverses[index].clone().invert() });
      }
      const skin = (mat: THREE.Material) => {
        const s = new THREE.SkinnedMesh(emptyGeometry(), mat);
        s.castShadow = false;
        root.add(s);
        s.bind(sk, metal!.bindMatrix);
        s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
        s.visible = false;
        return s;
      };
      this.skinned = { gem: skin(this.gemMat), glow: skin(this.glowMat) };
    }
    const pivot = model.capePivot;
    if (pivot) {
      const cloth = pivot.children[0] as THREE.Mesh;
      const mk = (mat: THREE.Material) => {
        const m = new THREE.Mesh(emptyGeometry(), mat);
        m.visible = false;
        m.castShadow = true;
        cloth.add(m);
        return m;
      };
      this.cape = {
        cloth,
        trim: mk(this.capeMetal),
        gem: mk(this.gemMat),
        mat: cloth.material as THREE.MeshStandardMaterial,
      };
    }
    const sp = model.shieldParts;
    if (sp) {
      const mk = (mat: THREE.Material) => {
        const m = new THREE.Mesh(emptyGeometry(), mat);
        m.visible = false;
        m.castShadow = true;
        sp.holder.add(m);
        return m;
      };
      this.shield = {
        metal: mk(this.shieldMetal),
        gem: mk(this.gemMat),
        glow: mk(this.glowMat),
        rim0: sp.rim.color.clone(),
      };
      this.shield.glow.castShadow = false;
    }
  }

  /** Per frame: rebuild whatever changed (with a "new gear" moment unless `silent`), animate glows and glints. */
  update(dt: number, s: GearState, silent: boolean) {
    this.t += dt;
    this.state = s;
    const keys = {
      sword: String(Math.min(4, s.hone)),
      ember: String(s.ember),
      body: [
        s.armor,
        s.pauldrons,
        s.cloak,
        s.charm,
        tierOf(s.level, [10, 15]),
        Math.min(2, Math.floor(s.emberlings / 10)),
      ].join(),
      cape: [s.cloak, tierOf(s.level, [5, 10])].join(),
      shield: String(Math.min(4, Math.floor(s.shards / 3))),
    };
    const prev = this.keys;
    this.keys = keys;
    if (!prev || prev.sword !== keys.sword) this.model.reforgeSword(Math.min(4, s.hone));
    if (!prev || prev.body !== keys.body) this.buildBody(s);
    if (!prev || prev.cape !== keys.cape) this.buildCape(s);
    if (!prev || prev.shield !== keys.shield) this.buildShield(s);
    if (prev && !silent) this.moments(prev, s);
    this.animate(dt, s);
  }

  // ------------------------------------------------------------------ body
  private buildBody(s: GearState) {
    if (!this.base || !this.baseGeo || !this.skinned) return;
    const lists = new Map<BoneName, PartList<BodyKind>>();
    const L = (b: BoneName) => {
      let p = lists.get(b);
      if (!p) lists.set(b, (p = new PartList<BodyKind>()));
      return p;
    };
    const T = L('torso'),
      H = L('hips');
    const gilded = s.armor >= 3;

    if (s.armor >= 1) {
      // padded collar under the gorget, and a sword baldric from the right shoulder to the left hip, round the back
      T.add(
        'matte',
        new THREE.TorusGeometry(0.118, 0.03, 6, 20),
        CREAM,
        [0, 0.555, 0],
        [Math.PI / 2, 0, 0],
        [1.12, 1, 1],
      );
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        T.add(
          'matte',
          new THREE.BoxGeometry(0.008, 0.045, 0.012),
          0xa89870,
          [Math.sin(a) * 0.15, 0.555, Math.cos(a) * 0.134],
          [0, a, 0],
        );
      }
      const front: THREE.Vector3[] = [],
        back: THREE.Vector3[] = [];
      for (let i = 0; i <= 7; i++) {
        const k = i / 7;
        const x = -0.15 + k * 0.33,
          y = 0.56 - k * 0.56;
        front.push(new THREE.Vector3(x, y, chestSurface(x, y, false)));
        back.push(new THREE.Vector3(x, y, chestSurface(x, y, true)));
      }
      strap(T, 'matte', front, 0.042, 0.012, LEATHER);
      strap(T, 'matte', back, 0.042, 0.012, LEATHER);
      // buckle and studs
      const b = front[3].clone().lerp(front[4], 0.5);
      T.add('metal', new THREE.BoxGeometry(0.05, 0.04, 0.012), GOLD, [b.x, b.y, b.z + 0.008], [0, 0, 0.6]);
      for (const i of [1, 2, 5, 6])
        T.add('metal', new THREE.SphereGeometry(0.009, 6, 4), GOLD, [front[i].x, front[i].y, front[i].z + 0.006]);
    }
    if (s.armor >= 2) {
      // rerebrace lames on the upper arms, and tassets hung from the hips over the thighs
      for (const arm of ['armR', 'armL'] as const) {
        const A = L(arm);
        A.add('metal', plate(0.07, 0.077, 0.075, 0.008), STEEL, [0, -0.1, 0]);
        A.add('metal', plate(0.066, 0.072, 0.07, 0.008), STEEL, [0, -0.17, 0]);
        if (gilded) A.add('metal', plate(0.0745, 0.0745, 0.012, 0.007), GOLD, [0, -0.135, 0]);
      }
      for (const sx of [-1, 1]) {
        const phi0 = sx > 0 ? 0.32 : -1.32;
        H.add('metal', plate(0.27, 0.245, 0.1, 0.01, phi0, 1.0, 8), STEEL, [0, -0.07, 0.0], [0, 0, 0], [1.08, 1, 1.0]);
        H.add(
          'metal',
          plate(0.29, 0.265, 0.1, 0.01, phi0 - 0.03, 1.06, 8),
          STEEL,
          [0, -0.15, 0.0],
          [0, 0, 0],
          [1.08, 1, 1.0],
        );
        if (gilded)
          H.add(
            'metal',
            plate(0.296, 0.296, 0.014, 0.008, phi0 - 0.03, 1.06, 8),
            GOLD,
            [0, -0.2, 0.0],
            [0, 0, 0],
            [1.08, 1, 1.0],
          );
      }
    }
    if (gilded) {
      T.add('metal', new THREE.TorusGeometry(0.113, 0.011, 5, 22), GOLD, [0, 0.6, 0], [Math.PI / 2, 0, 0], [1.1, 1, 1]);
      if (!s.pauldrons)
        for (const sx of [-1, 1]) {
          const pre = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.034, 0);
          T.add(
            'metal',
            new THREE.TorusGeometry(0.125, 0.012, 5, 22),
            GOLD,
            [sx * 0.28, 0.555, 0],
            [0, 0, sx * -0.5],
            [1.05, 0.85, 1.1],
            pre,
          );
        }
    }
    if (s.pauldrons) {
      // Ember-forged Pauldrons: blackened lames over the shoulders, a gold-edged cop, seams still glowing from the forge
      for (const sx of [-1, 1]) {
        const lames: [number, number, number, number, number][] = [
          [0.155, 0.45, 0.295, 0.575, -0.5],
          [0.142, 0.38, 0.33, 0.508, -0.74],
          [0.13, 0.32, 0.355, 0.448, -0.98],
        ];
        lames.forEach(([r, cover, x, y, rz], i) => {
          const sc: [number, number, number] = [1.05, 0.85, 1.15];
          T.add(
            'metal',
            new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI * cover),
            DARK,
            [sx * x, y, 0],
            [0, 0, sx * rz],
            sc,
          );
          const rimR = r * Math.sin(Math.PI * cover),
            rimY = r * Math.cos(Math.PI * cover);
          // rims only round the outer side of the shoulder, so nothing shows through the arm
          const arc = 3.2;
          const pre = new THREE.Matrix4()
            .makeRotationY(sx > 0 ? 0 : Math.PI)
            .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
            .multiply(new THREE.Matrix4().makeRotationZ(-arc / 2));
          pre.setPosition(0, rimY, 0);
          if (i > 0) return;
          T.add(
            'metal',
            new THREE.TorusGeometry(rimR, 0.011, 5, 20, arc),
            GOLD,
            [sx * x, y, 0],
            [0, 0, sx * rz],
            sc,
            pre,
          );
          // the ember seam: a glowing line just inside the gold edge, where the lames meet
          const seam = pre.clone().setPosition(0, rimY + 0.02, 0);
          T.add(
            'glow',
            new THREE.TorusGeometry(rimR * 0.985, 0.0055, 4, 16, arc),
            EMBER,
            [sx * x, y, 0],
            [0, 0, sx * rz],
            sc,
            seam,
          );
        });
        // haute-piece: an upturned flange guarding the neck, and an ember stone set in the cop
        T.add('metal', new THREE.BoxGeometry(0.014, 0.075, 0.2), DARK, [sx * 0.19, 0.655, 0], [0, 0, sx * 0.3]);
        T.add('metal', new THREE.BoxGeometry(0.018, 0.012, 0.205), GOLD, [sx * 0.178, 0.692, 0], [0, 0, sx * 0.3]);
        const apex = new THREE.Vector3(0, 0.155 * 0.85 + 0.006, 0)
          .applyEuler(new THREE.Euler(0, 0, sx * -0.5))
          .add(new THREE.Vector3(sx * 0.295, 0.575, 0));
        T.add(
          'gem',
          new THREE.OctahedronGeometry(0.024, 0),
          0xffffff,
          apex.toArray() as [number, number, number],
          [0, 0, sx * -0.5],
          [1, 0.7, 1],
        );
      }
    }
    if (s.charm) {
      // the Ember Charm set in the sun on the tabard
      T.add('gem', new THREE.OctahedronGeometry(0.032, 0), 0xffffff, [0, 0.3, 0.198], [0, 0, Math.PI / 4], [1, 1, 0.5]);
    }
    if (s.cloak) {
      // the Warden's fur mantle round the back of the shoulders
      for (let i = 0; i < 11; i++) {
        const a = -1.45 + (i / 10) * 2.9;
        T.add(
          'matte',
          new THREE.SphereGeometry(0.062, 8, 6),
          i % 2 ? 0x4a3526 : 0x6b5038,
          [Math.sin(a) * 0.205, 0.585 + Math.cos(a) * 0.012, -Math.cos(a) * 0.15 - 0.015],
          [0, a, 0.2 * Math.sin(a)],
          [1.25, 0.68, 0.95],
        );
      }
    }
    const lanterns = Math.min(2, Math.floor(s.emberlings / 10));
    for (let i = 0; i < lanterns; i++) {
      // a little caged Emberling hanging from the belt
      const x = i === 0 ? 0.135 : -0.135;
      T.add('metal', new THREE.TorusGeometry(0.011, 0.003, 4, 10), GOLD, [x, 0.005, 0.165]);
      T.add('metal', new THREE.TorusGeometry(0.025, 0.0035, 4, 12), GOLD, [x, -0.04, 0.165], [0, 0, 0]);
      T.add('metal', new THREE.TorusGeometry(0.025, 0.0035, 4, 12), GOLD, [x, -0.04, 0.165], [0, Math.PI / 2, 0]);
      T.add('metal', new THREE.ConeGeometry(0.014, 0.018, 6), GOLD, [x, -0.07, 0.165], [Math.PI, 0, 0]);
      T.add('glow', new THREE.IcosahedronGeometry(0.017, 0), LANTERN, [x, -0.04, 0.165]);
    }
    const lv = tierOf(s.level, [10, 15]);
    if (lv >= 1) {
      // level 10: a fuller, taller crest
      const P = L('plume');
      for (let i = 0; i < 8; i++) {
        const a = -1.0 + i * 0.3;
        P.add(
          'matte',
          new THREE.CapsuleGeometry(0.02, 0.12, 3, 6),
          i % 2 ? 0xd8503e : 0xa82e22,
          [0, Math.cos(a) * 0.085 + 0.012, Math.sin(a) * 0.24],
          [a * 0.75 - 0.15, 0, 0],
          [0.8, 1, 1],
        );
      }
    }
    if (lv >= 2) {
      // level 15: a gold circlet round the helm, a fleur at the brow and an ember stone
      const Hd = L('head');
      Hd.add(
        'metal',
        new THREE.TorusGeometry(0.207, 0.011, 5, 32),
        GOLD,
        [0, 0.3, 0],
        [Math.PI / 2, 0, 0],
        [1, 1, 1.05],
      );
      Hd.add('metal', new THREE.ConeGeometry(0.018, 0.075, 4), GOLD, [0, 0.35, 0.212], [-0.18, 0, 0]);
      for (const sx of [-1, 1])
        Hd.add(
          'metal',
          new THREE.ConeGeometry(0.013, 0.05, 4),
          GOLD,
          [sx * 0.045, 0.335, 0.207],
          [-0.15, 0, sx * -0.35],
        );
      Hd.add(
        'gem',
        new THREE.OctahedronGeometry(0.02, 0),
        0xffffff,
        [0, 0.3, 0.224],
        [0, 0, Math.PI / 4],
        [1, 1, 0.55],
      );
    }

    // skin every list to its bone and merge
    const out: Record<BodyKind, THREE.BufferGeometry[]> = { metal: [], matte: [], gem: [], glow: [] };
    for (const [name, P] of lists) {
      const bw = this.bindWorld.get(name);
      if (!bw) continue;
      for (const kind of ['metal', 'matte', 'gem', 'glow'] as BodyKind[]) {
        const g = P.take(kind);
        const n = g.attributes.position.count;
        if (!n) {
          g.dispose();
          continue;
        }
        g.applyMatrix4(bw.m);
        const si = new Uint16Array(n * 4),
          sw = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          si[i * 4] = bw.index;
          sw[i * 4] = 1;
        }
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
        g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
        out[kind].push(g);
      }
    }
    const merged = (base: THREE.BufferGeometry | null, list: THREE.BufferGeometry[]) => {
      if (!list.length) return base ?? emptyGeometry();
      const g = mergeGeometries(base ? [base, ...list] : list)!;
      for (const p of list) p.dispose();
      return g;
    };
    swapGeometry(this.base.metal, merged(this.baseGeo.metal, out.metal));
    swapGeometry(this.base.matte, merged(this.baseGeo.matte, out.matte));
    swapGeometry(this.skinned.gem, merged(null, out.gem));
    swapGeometry(this.skinned.glow, merged(null, out.glow));
  }

  // ------------------------------------------------------------------ cape
  private buildCape(s: GearState) {
    const c = this.cape;
    if (!c) return;
    const tier = tierOf(s.level, [5, 10]);
    c.cloth.scale.y = 1 + tier * 0.09 + (s.cloak ? 0.05 : 0);
    c.mat.color.set(s.cloak ? CAPE_WARDEN : CAPE_BLUE);
    const P = new PartList<'metal' | 'gem'>(false);
    if (tier >= 1 || s.cloak) {
      const thread = tier >= 2 || s.cloak ? GOLD : 0xc4ccd8;
      for (const off of [0.004, -0.004]) {
        P.raw('metal', capeBand(-0.25, 0.25, -1.02, -0.97, 12, 1, off), thread);
        if (tier >= 2 || s.cloak) P.raw('metal', capeBand(-0.25, 0.25, -0.945, -0.932, 12, 1, off), thread);
        if (s.cloak)
          for (const sx of [-1, 1])
            P.raw('metal', capeBand(sx > 0 ? 0.232 : -0.25, sx > 0 ? 0.25 : -0.232, -1.02, -0.02, 1, 12, off), thread);
      }
    }
    if (s.cloak) {
      // the Warden's sun, sewn on the back in gold thread round an ember stone
      P.raw('metal', capeShape(sunShape(0.105, 0.058, 12), 0, -0.38, 0.007), GOLD);
      const ring = new THREE.Shape().absarc(0, 0, 0.05, 0, Math.PI * 2, false);
      ring.holes.push(new THREE.Path().absarc(0, 0, 0.036, 0, Math.PI * 2, true));
      P.raw('metal', capeShape(ring, 0, -0.38, 0.01), 0xb08a2a);
      const at = capePoint(0, -0.38, 0.016);
      P.add(
        'gem',
        new THREE.OctahedronGeometry(0.028, 0),
        0xffffff,
        at.toArray() as [number, number, number],
        [0, 0, Math.PI / 4],
        [1, 1, 0.5],
      );
    }
    swapGeometry(c.trim, P.take('metal'));
    swapGeometry(c.gem, P.take('gem'));
  }

  // ------------------------------------------------------------------ shield
  private buildShield(s: GearState) {
    const sh = this.shield,
      sp = this.model.shieldParts;
    if (!sh || !sp) return;
    const m = Math.min(4, Math.floor(s.shards / 3));
    const P = new PartList<'metal' | 'gem' | 'glow'>();
    // shield-face space: facing +Z, point down -Y (bent and turned exactly like the shield itself)
    if (m >= 1)
      P.add(
        'gem',
        new THREE.OctahedronGeometry(0.032, 0),
        0xffffff,
        [0, -0.15, 0.08],
        [0, 0, Math.PI / 4],
        [1, 1, 0.55],
      );
    if (m >= 2) {
      P.add('metal', new THREE.TorusGeometry(0.122, 0.009, 4, 32), GOLD, [0, -0.15, 0.042]);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        P.add('metal', new THREE.SphereGeometry(0.011, 6, 4), GOLD, [
          Math.cos(a) * 0.122,
          -0.15 + Math.sin(a) * 0.122,
          0.05,
        ]);
      }
    }
    if (m >= 3) {
      P.add('glow', new THREE.TorusGeometry(0.106, 0.0045, 4, 32), EMBER, [0, -0.15, 0.046]);
      for (const sx of [-1, 1])
        P.add(
          'gem',
          new THREE.OctahedronGeometry(0.02, 0),
          0xffffff,
          [sx * 0.2, -0.055, 0.045],
          [0, 0, Math.PI / 4],
          [1, 1, 0.5],
        );
    }
    if (m >= 4) {
      // Emberheart: an ember-glass seam just inside the rim
      const sh2 = new THREE.Shape();
      const w = 0.232,
        top = 0.302,
        bottom = -0.372;
      sh2.moveTo(-w, top);
      sh2.lineTo(w, top);
      sh2.lineTo(w, top * 0.1);
      sh2.quadraticCurveTo(w * 0.95, bottom * 0.55, 0, bottom);
      sh2.quadraticCurveTo(-w * 0.95, bottom * 0.55, -w, top * 0.1);
      sh2.closePath();
      const pts = sh2.getSpacedPoints(60);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          d = b.clone().sub(a),
          len = d.length();
        if (len < 1e-4) continue;
        P.add(
          'glow',
          new THREE.BoxGeometry(len, 0.006, 0.004),
          EMBER,
          [(a.x + b.x) / 2, (a.y + b.y) / 2, 0.034],
          [0, 0, Math.atan2(d.y, d.x)],
        );
      }
    }
    const kinds = ['metal', 'gem', 'glow'] as const;
    for (const k of kinds)
      P.map(k, (v) => {
        v.z -= 0.9 * v.x * v.x;
      });
    for (const k of kinds) {
      const g = P.take(k);
      g.rotateZ(-Math.PI / 2).rotateX(Math.PI);
      swapGeometry(sh[k], g);
    }
    sp.rim.color.copy(sh.rim0);
    if (m >= 4) sp.rim.color.set(0xc9a24a); // Emberheart: the rim gilded
  }

  // ------------------------------------------------------------------ the "new gear" moment
  private moments(prev: Record<string, string>, s: GearState) {
    const r = this.model.rig;
    const pb = prev.body.split(',').map(Number),
      pc = prev.cape.split(',').map(Number);
    const sweep = (
      parent: THREE.Object3D | null | undefined,
      from: [number, number, number],
      to: [number, number, number],
      dur = 0.6,
      delay = 0,
      size = 0.3,
    ) => {
      if (!parent) return;
      const rider = new THREE.Object3D();
      parent.add(rider);
      rider.position.set(...from);
      this.sweeps.push({
        rider,
        from: new THREE.Vector3(...from),
        to: new THREE.Vector3(...to),
        t: 0,
        dur,
        delay,
        size,
      });
    };
    let any = false;
    const sw = this.model.sword;
    if (prev.sword !== String(Math.min(4, s.hone)) && s.hone > Number(prev.sword)) {
      sweep(sw, [0, 0, 0.2], [0, 0, this.model.bladeTip.position.z], 0.55);
      sweep(sw, [0, 0, -0.16], [0, 0, -0.16], 0.4, 0.5, 0.22);
      this.toast(HONE_LINES[Math.min(4, s.hone)]);
      any = true;
    }
    if (prev.ember !== String(s.ember) && s.ember) {
      sweep(sw, [0, 0, 0.2], [0, 0, this.model.bladeTip.position.z], 0.7, 0.2, 0.35);
      any = true;
    }
    if (s.armor > pb[0]) {
      sweep(r.torso, [-0.24, 0.58, 0.16], [0.22, 0.04, 0.2], 0.6);
      sweep(r.torso, [0.24, 0.58, -0.16], [-0.22, 0.04, -0.2], 0.6, 0.15);
      this.toast(`${ARMOR_NAMES[Math.min(3, s.armor) - 1]} fitted: +20 max health`);
      any = true;
    }
    if (s.pauldrons > pb[1]) {
      sweep(r.torso, [0.42, 0.6, 0.02], [0.2, 0.7, 0.02], 0.4);
      sweep(r.torso, [-0.2, 0.7, 0.02], [-0.42, 0.6, 0.02], 0.4, 0.3);
      this.toast('Ember-forged Pauldrons fitted: you take 10% less damage');
      any = true;
    }
    if (s.cloak > pb[2]) {
      sweep(this.cape?.cloth, [0, -0.05, -0.1], [0, -1.0, -0.12], 0.7);
      this.toast("Warden's Cloak donned: out of a fight, wounds knit twice as fast");
      any = true;
    }
    if (s.charm > pb[3]) {
      sweep(r.torso, [0, 0.3, 0.23], [0, 0.3, 0.23], 0.5, 0, 0.22);
      this.toast('The Ember Charm glows at your breast');
      any = true;
    }
    const lv = tierOf(s.level, [10, 15]);
    if (lv > pb[4]) {
      if (lv === 2) {
        sweep(r.head, [-0.22, 0.3, 0.1], [0.22, 0.3, 0.1], 0.55);
        this.toast('Level 15: a gold circlet for the Hero of Emberfall');
      } else sweep(r.plume, [0, 0.0, 0.25], [0, 0.1, -0.25], 0.5);
      any = true;
    }
    const lt = Math.min(2, Math.floor(s.emberlings / 10));
    if (lt > pb[5]) {
      sweep(
        r.torso,
        lt === 1 ? [0.135, -0.04, 0.2] : [-0.135, -0.04, 0.2],
        lt === 1 ? [0.135, -0.04, 0.2] : [-0.135, -0.04, 0.2],
        0.5,
        0.3,
        0.2,
      );
      this.toast('An Emberling lantern now hangs at your belt');
      any = true;
    }
    const ct = tierOf(s.level, [5, 10]);
    if (ct > pc[1]) {
      sweep(this.cape?.cloth, [-0.25, -1.0, -0.1], [0.25, -1.0, -0.1], 0.6, 0.2);
      this.toast(
        ct === 1
          ? 'Level 5: your cape grows longer, hemmed in silver thread'
          : 'Level 10: a gold-threaded hem and a fuller crest',
      );
      any = true;
    }
    const sm = Math.min(4, Math.floor(s.shards / 3));
    if (sm > Number(prev.shield)) {
      // shield-holder space (face +Z / point -Y turned): see buildShield
      sweep(this.model.shieldParts?.holder, [0.32, 0, -0.07], [-0.38, 0, -0.07], 0.6, 0.6);
      this.toast(
        [
          '',
          'Your shield takes an ember stone',
          'Your shield is ringed in gold',
          'Ember fire threads your shield',
          'Emberheart: your shield is gilded and ember-seamed',
        ][sm],
      );
      any = true;
    }
    if (any) {
      this.flashT = 1;
      sfx.glint();
    }
  }

  private toast(text: string) {
    if (!text) return;
    if (!this.toasts.length && this.toastT <= 0) this.toastT = 0.5; // let the purchase / banner land first
    this.toasts.push(text);
    if (this.toasts.length > 2) this.toasts.splice(0, this.toasts.length - 2); // a burst of changes: keep the latest
  }

  private animate(dt: number, s: GearState) {
    // glints riding across the new piece
    for (let i = this.sweeps.length - 1; i >= 0; i--) {
      const w = this.sweeps[i];
      if (w.delay > 0) {
        w.delay -= dt;
        if (w.delay <= 0) {
          w.rider.updateMatrixWorld(true);
          glint(w.rider.getWorldPosition(new THREE.Vector3()), GLINT, w.size, w.dur + 0.15, w.rider);
        }
        continue;
      }
      if (w.t === 0) {
        w.rider.updateMatrixWorld(true);
        glint(w.rider.getWorldPosition(new THREE.Vector3()), GLINT, w.size, w.dur + 0.15, w.rider);
      }
      w.t += dt;
      const k = Math.min(1, w.t / w.dur),
        e = k * k * (3 - 2 * k);
      w.rider.position.lerpVectors(w.from, w.to, e);
      if (Math.random() < dt * 14)
        fx.burst(w.rider.getWorldPosition(new THREE.Vector3()), new THREE.Color(1.6, 1.3, 0.7), 1, 0.6, 0.035, -0.5);
      if (w.t > w.dur + 0.2) {
        w.rider.removeFromParent();
        this.sweeps.splice(i, 1);
      }
    }
    // queued toasts, spaced out so a shop purchase or a shard banner reads first
    this.toastT = Math.max(-1, this.toastT - dt);
    if (this.toasts.length && this.toastT <= 0) {
      ui.toast(this.toasts.shift()!);
      this.toastT = 2.6;
    }

    // gems breathe; the ember seams flicker like cooling metal; a new piece flares
    this.flashT = Math.max(0, this.flashT - dt * 0.8);
    const flare = this.flashT * this.flashT * 1.2;
    const breathe = 0.85 + 0.15 * Math.sin(this.t * 2.1);
    this.gemMat.emissiveIntensity = 0.9 * breathe + flare;
    const flick = 1.7 + 0.35 * Math.sin(this.t * 5.3) * Math.sin(this.t * 1.7 + 1) + flare;
    this.glowMat.color.setScalar(flick);
    this.capeMetal.emissive.setRGB(1, 0.8, 0.45).multiplyScalar(flare * 0.25);
    this.shieldMetal.emissive.setRGB(1, 0.8, 0.45).multiplyScalar(flare * 0.25);
    const sp = this.model.swordParts;
    if (sp) {
      const gm = sp.gem.material as THREE.MeshStandardMaterial;
      gm.emissiveIntensity = (0.8 + (s.ember ? 0.6 : 0)) * breathe + flare;
      const em = sp.edge.material as THREE.MeshBasicMaterial;
      const hone = Math.min(4, s.hone);
      const base = hone >= 4 ? 0.55 : hone >= 3 ? 0.28 : 0;
      em.opacity = Math.min(1, (base + (s.ember ? 0.3 : 0)) * (0.8 + 0.2 * Math.sin(this.t * 3.1)) + flare * 0.3);
    }
  }
}

const tierOf = (v: number, steps: number[]) => steps.filter((x) => v >= x).length;
