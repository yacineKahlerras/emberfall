import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Gear geometry. Parts are collected by kind (one material each) and merged, so a whole sword or a
 * whole set of pauldrons costs one draw call per material instead of one per rivet.
 */
type V3 = [number, number, number];
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _c = new THREE.Color();
const _p = new THREE.Vector3(),
  _s = new THREE.Vector3();

export class PartList<K extends string = string> {
  private by = new Map<K, THREE.BufferGeometry[]>();
  constructor(private ao = true) {}

  /** Add a part. `rot` is an Euler (XYZ) or a quaternion; `pre` is applied to the geometry first. */
  add(
    kind: K,
    geo: THREE.BufferGeometry,
    color: number | THREE.Color,
    pos: V3 = [0, 0, 0],
    rot: V3 | THREE.Quaternion = [0, 0, 0],
    scale: V3 = [1, 1, 1],
    pre?: THREE.Matrix4,
  ) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (pre) g.applyMatrix4(pre);
    if (Array.isArray(rot)) _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
    else _q.copy(rot);
    _m.compose(_p.set(...pos), _q, _s.set(...scale));
    g.applyMatrix4(_m);
    if (typeof color === 'number') _c.set(color);
    else _c.copy(color);
    const n = g.attributes.position.count,
      nor = g.attributes.normal;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // the same baked sky light as the body kit: undersides a touch darker
      const ao = this.ao ? 0.78 + 0.22 * (nor.getY(i) * 0.5 + 0.5) : 1;
      col[i * 3] = _c.r * ao;
      col[i * 3 + 1] = _c.g * ao;
      col[i * 3 + 2] = _c.b * ao;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    let list = this.by.get(kind);
    if (!list) this.by.set(kind, (list = []));
    list.push(g);
    if (geo !== g && !geo.userData.keep) geo.dispose();
    return g;
  }

  /** Raw, already-placed geometry (position + normal). */
  raw(kind: K, g: THREE.BufferGeometry, color: number | THREE.Color) {
    return this.add(kind, g, color);
  }

  /** Run `fn` over every vertex of a kind (bending parts onto a curved surface, say). */
  map(kind: K, fn: (v: THREE.Vector3) => void) {
    for (const g of this.by.get(kind) ?? []) {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        _p.fromBufferAttribute(p, i);
        fn(_p);
        p.setXYZ(i, _p.x, _p.y, _p.z);
      }
      g.computeVertexNormals();
    }
  }

  /** One merged geometry for a kind, or an empty one. The parts are consumed. */
  take(kind: K): THREE.BufferGeometry {
    const list = this.by.get(kind);
    this.by.delete(kind);
    if (!list?.length) return emptyGeometry();
    const g = list.length === 1 ? list[0] : mergeGeometries(list)!;
    if (list.length > 1) for (const p of list) p.dispose();
    g.computeBoundingSphere();
    return g;
  }
}

export function emptyGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([], 3));
  return g;
}

/** Orientation that turns a part's +Y axis to point along `dir`. */
export const along = (x: number, y: number, z: number) =>
  new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y, z).normalize());

// ======================================================================
// Swords
// ======================================================================
export type SwordKind = 'grip' | 'trim' | 'blade' | 'gem' | 'edge';
export const SWORD_TIERS = 5;

/** Blade proportions per hone tier: length, base width, belly. */
const BLADE = [
  { len: 1.0, w: 0.045, belly: 0, ricasso: false },
  { len: 1.04, w: 0.046, belly: 0, ricasso: false },
  { len: 1.1, w: 0.05, belly: 0.002, ricasso: true },
  { len: 1.15, w: 0.052, belly: 0.007, ricasso: true },
  { len: 1.22, w: 0.054, belly: 0.01, ricasso: true },
];
const BLADE_Z0 = 0.16,
  BLADE_L = 1.18,
  TIP_AT = 0.86;
const ROWS = [0, 0.055, 0.07, 0.2, 0.35, 0.5, 0.62, 0.74, 0.86, 0.93, 1];

function bladeWidth(tier: number, t: number) {
  const b = BLADE[tier];
  if (b.ricasso && t < 0.06) return b.w * 0.8; // the unsharpened shoulder above the guard
  if (t >= TIP_AT) {
    const k = (t - TIP_AT) / (1 - TIP_AT);
    return blendW(tier, TIP_AT) * Math.pow(1 - k, 0.85);
  }
  return blendW(tier, t);
}
function blendW(tier: number, t: number) {
  const b = BLADE[tier];
  const u = Math.min(1, t / TIP_AT);
  // straight taper, plus a leaf-shaped belly two thirds of the way up on the finer blades
  return b.w + (b.w * 0.68 - b.w) * u + b.belly * Math.sin(Math.PI * Math.min(1, u * 1.15));
}

/** Diamond-section blade (and its tip) as one faceted solid along +Z. */
function bladeGeometry(tier: number) {
  const L = BLADE_L * BLADE[tier].len;
  const pos: number[] = [];
  const ring = (t: number) => {
    const w = bladeWidth(tier, t),
      th = Math.max(0.002, w * 0.28),
      z = BLADE_Z0 + t * L;
    return [
      [w, 0, z],
      [0, th, z],
      [-w, 0, z],
      [0, -th, z],
    ];
  };
  for (let r = 0; r < ROWS.length - 1; r++) {
    const a = ring(ROWS[r]),
      b = ring(ROWS[r + 1]);
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      pos.push(...a[k], ...a[k2], ...b[k2], ...a[k], ...b[k2], ...b[k]);
    }
  }
  // the flat base under the guard
  const a = ring(0);
  pos.push(...a[0], ...a[2], ...a[1], ...a[0], ...a[3], ...a[2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Thin bright ribbons along both bevels of both edges: the smouldering edge of a well-honed blade. */
function edgeGeometry(tier: number) {
  const L = BLADE_L * BLADE[tier].len;
  const pos: number[] = [];
  const rows = ROWS.filter((t) => t >= 0.07);
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      for (let r = 0; r < rows.length - 1; r++) {
        const q = (t: number) => {
          const w = bladeWidth(tier, t),
            th = Math.max(0.002, w * 0.28),
            z = BLADE_Z0 + t * L;
          const inner = Math.max(0, w - 0.014);
          // just proud of the bevel face, from the edge inward
          return [
            [side * (w + 0.0015), 0, z],
            [side * inner, face * (th * (1 - inner / Math.max(w, 1e-4)) + 0.0012), z],
          ];
        };
        const [a0, a1] = q(rows[r]),
          [b0, b1] = q(rows[r + 1]);
        pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export interface SwordPalette {
  metal: number;
  dark: number;
  gold: number;
  grip: number;
}
export const IRON: SwordPalette = { metal: 0xdfe6ee, dark: 0x9aa4b0, gold: 0xd4af37, grip: 0x4a2f1f };
export const RUSTY: SwordPalette = { metal: 0x8a7a6a, dark: 0x5a4a3a, gold: 0x6a5a40, grip: 0x4a2f1f };

/**
 * A longsword by hone tier (0 plain .. 4 masterwork): the blade lengthens and grows a leaf belly,
 * the guard widens and sweeps toward the blade, the pommel takes a gem, the fuller is inlaid with gold,
 * and the top tier's edges carry a faint ember line.
 */
export function forgeSword(tier: number, pal: SwordPalette) {
  tier = Math.max(0, Math.min(SWORD_TIERS - 1, tier));
  const P = new PartList<SwordKind>();
  const L = BLADE_L * BLADE[tier].len;
  const gold = pal.gold;
  const leather = [pal.grip, pal.grip, 0x5a2318, 0x4a1c14, 0x3a1610][tier];

  // grip with leather wraps (gold wire between them on the finer swords)
  P.add('grip', new THREE.CylinderGeometry(0.026, 0.028, 0.22, 10), leather, [0, 0, 0.01], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++)
    P.add('grip', new THREE.TorusGeometry(0.028, 0.006, 4, 10), leather, [0, 0, -0.07 + i * 0.05]);
  if (tier >= 3)
    for (let i = 0; i < 3; i++)
      P.add('trim', new THREE.TorusGeometry(0.0285, 0.0025, 3, 12), gold, [0, 0, -0.045 + i * 0.05]);

  // pommel: a plain gold nut, then a ring cradling an ember gem
  if (tier === 0) P.add('trim', new THREE.OctahedronGeometry(0.05, 1), gold, [0, 0, -0.12], [0, 0, 0], [1, 1, 0.8]);
  else {
    P.add('trim', new THREE.CylinderGeometry(0.03, 0.024, 0.03, 10), gold, [0, 0, -0.105], [Math.PI / 2, 0, 0]);
    P.add('trim', new THREE.TorusGeometry(0.04, 0.011, 6, 16), gold, [0, 0, -0.158], [Math.PI / 2, 0, 0], [1, 1, 1.0]);
    P.add('trim', new THREE.SphereGeometry(0.016, 8, 6), gold, [0, 0, -0.205]);
    P.add('gem', new THREE.OctahedronGeometry(0.032, 0), 0xffffff, [0, 0, -0.158], [0, 0, Math.PI / 4], [1, 0.6, 1.05]);
  }

  // guard
  const zG = 0.14;
  if (tier <= 1) {
    P.add('trim', new THREE.BoxGeometry(0.26, 0.04, 0.05), gold, [0, 0, zG]);
    for (const sx of [-1, 1]) P.add('trim', new THREE.SphereGeometry(0.028, 8, 6), gold, [sx * 0.14, 0, 0.17]);
    P.add('trim', new THREE.SphereGeometry(0.035, 8, 6), gold, [0, 0, 0.15], [0, 0, 0], [1, 1, 0.8]);
  } else {
    // a broader cross with quillons swept toward the blade, and a langet down onto the ricasso
    const span = tier >= 4 ? 0.16 : 0.13,
      sweep = tier >= 4 ? 0.55 : 0.32;
    P.add('trim', new THREE.BoxGeometry(0.17, 0.045, 0.05), gold, [0, 0, zG]);
    for (const sx of [-1, 1]) {
      const d = new THREE.Vector3(sx * Math.cos(sweep), 0, Math.sin(sweep));
      const root = new THREE.Vector3(sx * 0.075, 0, zG);
      P.add(
        'trim',
        new THREE.CylinderGeometry(0.013, 0.02, span, 7),
        gold,
        root
          .clone()
          .addScaledVector(d, span / 2)
          .toArray() as V3,
        along(d.x, d.y, d.z),
      );
      const end = root.clone().addScaledVector(d, span + 0.012);
      if (tier >= 3)
        P.add('gem', new THREE.OctahedronGeometry(0.021, 0), 0xffffff, end.toArray() as V3, [0, 0, 0], [1, 0.75, 1]);
      else P.add('trim', new THREE.SphereGeometry(0.024, 8, 6), gold, end.toArray() as V3);
      if (tier >= 4) {
        // a second, shorter wing curling back toward the hand
        const d2 = new THREE.Vector3(sx * Math.cos(0.5), 0, -Math.sin(0.5));
        P.add(
          'trim',
          new THREE.ConeGeometry(0.014, 0.08, 6),
          gold,
          root.clone().addScaledVector(d2, 0.05).toArray() as V3,
          along(d2.x, d2.y, d2.z),
        );
      }
    }
    P.add('trim', new THREE.OctahedronGeometry(0.05, 0), gold, [0, 0, 0.175], [0, 0, Math.PI / 4], [0.75, 0.55, 1.5]);
    if (tier >= 3)
      for (const sy of [-1, 1])
        P.add(
          'gem',
          new THREE.OctahedronGeometry(0.022, 0),
          0xffffff,
          [0, sy * 0.022, 0.15],
          [0, 0, Math.PI / 4],
          [1, 0.5, 1.3],
        );
  }

  // blade, fuller (gold-inlaid from tier 2) and the ember edge
  P.raw('blade', bladeGeometry(tier), 0xffffff);
  const fl = L * 0.62;
  P.add('trim', new THREE.BoxGeometry(0.012, 0.012, fl), tier >= 2 ? gold : pal.dark, [0, 0, BLADE_Z0 + 0.07 + fl / 2]);
  if (tier >= 3) P.raw('edge', edgeGeometry(tier), 0xffffff);

  return {
    grip: P.take('grip'),
    trim: P.take('trim'),
    blade: P.take('blade'),
    gem: P.take('gem'),
    edge: P.take('edge'),
    tip: BLADE_Z0 + L,
    length: L,
  };
}
