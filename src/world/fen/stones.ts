import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../core/math';
import { staticBox } from '../../core/physics';
import { GRASS_CLEAR } from '../layout';
import { gy, ignoreCam, nearGroup, rand, rr, toWorld } from './common';

/**
 * Hollow Rest's grave markers: chunky bevelled headstones, crosses, obelisks, broken columns,
 * chest tombs, urn pedestals and little family vaults. Each kind is one weathered geometry
 * (moss creeping up from the ground and over the tops, lichen blotches, grime low down, carved
 * panels and lettering picked out dark) drawn as one InstancedMesh, so a whole graveyard of them
 * is a dozen draw calls. Every marker gets a collider the camera ignores.
 */

export type StoneKind =
  | 'round'
  | 'small'
  | 'gothic'
  | 'tablet'
  | 'scroll'
  | 'cross'
  | 'celtic'
  | 'obelisk'
  | 'broken'
  | 'column'
  | 'chest'
  | 'pedestal'
  | 'vault'
  | 'shard';

type Tone = 'stone' | 'carve' | 'bronze';
type Part = [THREE.BufferGeometry, Tone];

const STONE = new THREE.Color(0x8c887e);
const GRIME = new THREE.Color(0x45433d),
  BRONZE = new THREE.Color(0x4f7a62);

// ---------- part builders (local: front faces +Z, base on y = 0) ----------
const seg = (len: number, step = 0.16) => Math.max(1, Math.round(len / step));
const box = (w: number, h: number, d: number, x: number, y: number, z = 0): THREE.BufferGeometry =>
  new THREE.BoxGeometry(w, h, d, seg(w), seg(h), 1).translate(x, y, z);

/** A flat outline extruded to depth d with a chamfered edge: the slab of a headstone. */
function slab(shape: THREE.Shape, d: number, bevel = 0.018) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: d - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 5,
  });
  return g.translate(0, 0, -(d - bevel * 2) / 2);
}

function roundShape(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.absarc(0, h, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return s;
}

/** Carved lettering: a few dark grooves of uneven length, centred at (0, y) on a face at z. */
function letters(y: number, z: number, w: number, lines: number, seed: number): Part[] {
  const r = mulberry32(seed);
  const out: Part[] = [];
  for (let i = 0; i < lines; i++) {
    const lw = w * (i === 0 ? 0.85 : 0.45 + r() * 0.45);
    out.push([new THREE.BoxGeometry(lw, 0.028, 0.012).translate((r() - 0.5) * 0.04, y - i * 0.07, z), 'carve']);
  }
  return out;
}

function kindParts(kind: StoneKind): Part[] {
  const P: Part[] = [];
  const S = (g: THREE.BufferGeometry) => P.push([g, 'stone']);
  const C = (g: THREE.BufferGeometry) => P.push([g, 'carve']);
  switch (kind) {
    case 'round':
      S(box(0.9, 0.16, 0.36, 0, 0.08));
      S(slab(roundShape(0.7, 0.72), 0.15).translate(0, 0.16, 0));
      C(box(0.46, 0.012, 0.01, 0, 0.98, 0.078)); // carved border arch line
      P.push(...letters(0.78, 0.078, 0.42, 4, 11));
      C(new THREE.BoxGeometry(0.035, 0.14, 0.012).translate(0, 1.0, 0.078));
      C(new THREE.BoxGeometry(0.1, 0.03, 0.012).translate(0, 1.03, 0.078));
      break;
    case 'small':
      S(slab(roundShape(0.5, 0.36), 0.14));
      P.push(...letters(0.38, 0.073, 0.3, 2, 12));
      break;
    case 'gothic': {
      S(box(0.86, 0.18, 0.38, 0, 0.09));
      const s = new THREE.Shape();
      s.moveTo(-0.32, 0);
      s.lineTo(0.32, 0);
      s.lineTo(0.32, 0.9);
      s.quadraticCurveTo(0.3, 1.16, 0, 1.34);
      s.quadraticCurveTo(-0.3, 1.16, -0.32, 0.9);
      s.lineTo(-0.32, 0);
      S(slab(s, 0.16).translate(0, 0.18, 0));
      // a pointed niche with a carved trefoil
      const n = new THREE.Shape();
      n.moveTo(-0.2, 0);
      n.lineTo(0.2, 0);
      n.lineTo(0.2, 0.3);
      n.quadraticCurveTo(0.18, 0.46, 0, 0.56);
      n.quadraticCurveTo(-0.18, 0.46, -0.2, 0.3);
      n.lineTo(-0.2, 0);
      C(new THREE.ShapeGeometry(n, 4).translate(0, 0.86, 0.084));
      P.push(...letters(0.72, 0.084, 0.42, 3, 13));
      break;
    }
    case 'tablet': {
      // shouldered slab with a raised arch in the middle
      S(box(0.92, 0.16, 0.36, 0, 0.08));
      const s = new THREE.Shape();
      s.moveTo(-0.38, 0);
      s.lineTo(0.38, 0);
      s.lineTo(0.38, 0.78);
      s.quadraticCurveTo(0.38, 0.88, 0.28, 0.88);
      s.lineTo(0.22, 0.88);
      s.absarc(0, 0.88, 0.22, 0, Math.PI, false);
      s.lineTo(-0.28, 0.88);
      s.quadraticCurveTo(-0.38, 0.88, -0.38, 0.78);
      s.lineTo(-0.38, 0);
      S(slab(s, 0.15).translate(0, 0.16, 0));
      C(new THREE.TorusGeometry(0.1, 0.018, 4, 12).translate(0, 1.05, 0.08)); // a carved wreath
      P.push(...letters(0.82, 0.078, 0.5, 4, 14));
      break;
    }
    case 'scroll': {
      S(box(0.88, 0.16, 0.36, 0, 0.08));
      S(slab(roundShape(0.66, 0.56), 0.15).translate(0, 0.16, 0));
      // an unfurled scroll draped over the top
      S(new THREE.CylinderGeometry(0.075, 0.075, 0.86, 8).rotateZ(Math.PI / 2).translate(0, 1.04, 0.05));
      S(new THREE.BoxGeometry(0.66, 0.3, 0.03).translate(0, 0.9, 0.11).rotateX(0.04));
      P.push(...letters(0.94, 0.13, 0.44, 3, 15));
      break;
    }
    case 'cross':
      S(box(0.7, 0.2, 0.5, 0, 0.1));
      S(box(0.5, 0.2, 0.36, 0, 0.3));
      S(box(0.16, 1.42, 0.14, 0, 1.1));
      S(box(0.7, 0.15, 0.14, 0, 1.4));
      P.push(...letters(0.32, 0.185, 0.3, 2, 16));
      break;
    case 'celtic':
      S(box(0.7, 0.22, 0.48, 0, 0.11));
      S(box(0.22, 0.34, 0.2, 0, 0.36));
      S(box(0.16, 1.32, 0.14, 0, 1.18));
      S(box(0.7, 0.15, 0.14, 0, 1.5));
      S(new THREE.TorusGeometry(0.22, 0.045, 4, 12).translate(0, 1.5, 0));
      C(box(0.07, 0.5, 0.01, 0, 0.98, 0.075)); // knotwork groove
      break;
    case 'obelisk':
      S(box(0.95, 0.3, 0.95, 0, 0.15));
      S(box(0.75, 0.2, 0.75, 0, 0.4));
      S(box(0.6, 0.62, 0.6, 0, 0.81));
      S(box(0.7, 0.1, 0.7, 0, 1.17));
      S(new THREE.CylinderGeometry(0.16, 0.25, 1.9, 4, 3).rotateY(Math.PI / 4).translate(0, 2.17, 0));
      S(new THREE.ConeGeometry(0.16 * Math.SQRT2 * 0.72, 0.32, 4).rotateY(Math.PI / 4).translate(0, 3.28, 0));
      C(box(0.4, 0.34, 0.01, 0, 0.84, 0.305));
      P.push(...letters(0.92, 0.312, 0.3, 3, 17));
      break;
    case 'broken': {
      S(box(0.9, 0.16, 0.36, 0, 0.08));
      const s = new THREE.Shape();
      s.moveTo(-0.35, 0);
      s.lineTo(0.35, 0);
      s.lineTo(0.35, 0.36);
      s.lineTo(0.22, 0.5);
      s.lineTo(0.1, 0.4);
      s.lineTo(-0.02, 0.6);
      s.lineTo(-0.16, 0.46);
      s.lineTo(-0.27, 0.56);
      s.lineTo(-0.35, 0.5);
      s.lineTo(-0.35, 0);
      S(slab(s, 0.15).translate(0, 0.16, 0));
      P.push(...letters(0.4, 0.078, 0.4, 2, 18));
      break;
    }
    case 'shard': {
      // the snapped-off top of a stone, lying face up
      const s = new THREE.Shape();
      s.moveTo(-0.35, 0);
      s.lineTo(-0.22, 0.12);
      s.lineTo(-0.1, 0.02);
      s.lineTo(0.02, 0.2);
      s.lineTo(0.16, 0.06);
      s.lineTo(0.27, 0.16);
      s.lineTo(0.35, 0.1);
      s.lineTo(0.35, 0.3);
      s.absarc(0, 0.3, 0.35, 0, Math.PI, false);
      s.lineTo(-0.35, 0);
      S(
        slab(s, 0.14)
          .rotateX(-Math.PI / 2)
          .translate(0, 0.07, 0.3),
      );
      break;
    }
    case 'column': {
      // a broken column on a square plinth: a life cut short
      S(box(0.72, 0.26, 0.72, 0, 0.13));
      S(box(0.56, 0.5, 0.56, 0, 0.51));
      S(box(0.64, 0.1, 0.64, 0, 0.81));
      const c = new THREE.CylinderGeometry(0.19, 0.21, 1.2, 9, 4).translate(0, 1.46, 0);
      const p = c.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) > 2.0) p.setY(i, p.getY(i) + p.getX(i) * 0.7 + Math.sin(p.getZ(i) * 31) * 0.05);
      S(c);
      C(box(0.34, 0.26, 0.01, 0, 0.53, 0.285));
      break;
    }
    case 'chest': {
      // chest tomb: plinth, panelled box, overhanging lid, corner balusters
      S(box(1.36, 0.16, 2.36, 0, 0.08));
      S(box(1.06, 0.6, 2.04, 0, 0.46));
      S(box(1.24, 0.1, 2.24, 0, 0.81));
      S(box(1.04, 0.08, 2.0, 0, 0.9));
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          S(new THREE.CylinderGeometry(0.07, 0.08, 0.6, 6).translate(sx * 0.53, 0.46, sz * 1.02));
      for (const sx of [-1, 1]) for (const sz of [-0.48, 0.48]) C(box(0.01, 0.34, 0.72, sx * 0.535, 0.47, sz));
      C(box(0.62, 0.3, 0.01, 0, 0.47, 1.025));
      for (const [w, z] of [
        [0.5, 0.45],
        [0.36, 0.32],
        [0.42, 0.2],
      ])
        C(new THREE.BoxGeometry(w, 0.012, 0.03).translate(0, 0.945, z));
      C(new THREE.BoxGeometry(0.06, 0.012, 0.5).translate(0, 0.945, -0.4));
      C(new THREE.BoxGeometry(0.3, 0.012, 0.06).translate(0, 0.945, -0.5));
      break;
    }
    case 'pedestal': {
      // a die on two steps under a cornice, an urn on top with a cloth draped over it
      S(box(1.2, 0.2, 1.2, 0, 0.1));
      S(box(0.98, 0.2, 0.98, 0, 0.3));
      S(box(0.76, 0.9, 0.76, 0, 0.85));
      S(box(0.92, 0.12, 0.92, 0, 1.36));
      S(box(0.8, 0.08, 0.8, 0, 1.46));
      const urn = [
        [0, 0],
        [0.12, 0],
        [0.13, 0.05],
        [0.2, 0.18],
        [0.23, 0.32],
        [0.17, 0.46],
        [0.1, 0.52],
        [0.12, 0.58],
        [0, 0.6],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      S(new THREE.LatheGeometry(urn, 8).translate(0, 1.5, 0));
      S(new THREE.ConeGeometry(0.27, 0.42, 8, 1, true).translate(0, 1.88, 0.01).scale(1, 1, 0.9)); // the drape
      P.push([new THREE.TorusGeometry(0.16, 0.035, 4, 10).translate(0, 0.95, 0.385), 'bronze']);
      P.push(...letters(0.68, 0.385, 0.4, 2, 20));
      break;
    }
    case 'vault': {
      // a little family vault: a stone house with a pediment and a sealed door
      S(box(1.9, 0.2, 2.5, 0, 0.1));
      S(box(1.6, 1.5, 2.2, 0, 0.95));
      S(box(1.8, 0.14, 2.4, 0, 1.77));
      const roof = new THREE.CylinderGeometry(1, 1, 1, 3, 1)
        .rotateZ(Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .rotateY(Math.PI / 2);
      S(roof.scale(1.95 / 1.732, 0.7 / 1.5, 2.5).translate(0, 1.84 + 0.5 * (0.7 / 1.5), 0));
      for (const sx of [-1, 1]) S(box(0.22, 1.5, 0.22, sx * 0.72, 0.95, 1.12));
      C(box(0.7, 1.08, 0.02, 0, 0.74, 1.105)); // the sealed door
      C(
        new THREE.CylinderGeometry(0.35, 0.35, 0.02, 10, 1, false, -Math.PI / 2, Math.PI)
          .rotateX(Math.PI / 2)
          .translate(0, 1.28, 1.105),
      );
      S(box(0.86, 0.12, 0.08, 0, 0.14, 1.16)); // threshold
      P.push(...letters(1.6, 1.12, 0.6, 1, 21));
      S(box(0.1, 0.34, 0.08, 0, 2.62, 1.0));
      S(box(0.26, 0.08, 0.08, 0, 2.68, 1.0));
      break;
    }
  }
  return P;
}

/** Bake weathering into vertex colours, one flat colour per triangle (a faceted, painted look). */
function weathered(kind: StoneKind, seed: number) {
  const parts = kindParts(kind).map(([g, tone]) => {
    let q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    if (q.attributes.uv1) q.deleteAttribute('uv1');
    q = q.toNonIndexed();
    if (!q.attributes.normal) q.computeVertexNormals();
    (q.userData as { tone: Tone }).tone = tone;
    return q;
  });
  const tones = parts.map((p) => (p.userData as { tone: Tone }).tone);
  const counts = parts.map((p) => p.attributes.position.count);
  const g = mergeGeometries(parts)!;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3),
    wx = new Float32Array(pos.count);
  const r = mulberry32(seed);
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new THREE.Vector3(),
    cen = new THREE.Vector3();
  const tmp = new THREE.Color();
  const top = new THREE.Box3().setFromBufferAttribute(pos).max.y;
  let part = 0,
    left = counts[0];
  for (let t = 0; t < pos.count; t += 3) {
    while (left <= 0) left = counts[++part];
    left -= 3;
    const tone = tones[part];
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1);
    c.fromBufferAttribute(pos, t + 2);
    cen
      .copy(a)
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    // blotchy noise in space: neighbouring facets share a patch
    const blot =
      Math.sin(cen.x * 9.3 + seed) *
      Math.sin(cen.y * 7.1 + seed * 0.7) *
      Math.sin(cen.z * 8.9 + cen.x * 3.0 + seed * 1.3);
    const blot2 = Math.sin(cen.x * 5.1 - cen.y * 6.3 + seed * 2.1) * Math.cos(cen.z * 6.7 + cen.y * 2.3);
    // the shader does the moss and lichen; here: a faceted shade per face, grime low down, carvings dark
    if (tone === 'bronze') tmp.copy(BRONZE).multiplyScalar(0.85 + r() * 0.3);
    else if (tone === 'carve') tmp.copy(STONE).multiplyScalar(0.36 + r() * 0.06);
    else {
      tmp.copy(STONE).multiplyScalar(0.86 + r() * 0.14 + blot * 0.03 + blot2 * 0.02);
      tmp.lerp(GRIME, (1 - Math.min(1, cen.y / Math.max(0.6, top * 0.6))) * 0.25);
    }
    for (let k = 0; k < 3; k++) wx[t + k] = tone === 'stone' ? 1 : 0;
    for (let k = 0; k < 3; k++) col.set([tmp.r, tmp.g, tmp.b], (t + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aWx', new THREE.BufferAttribute(wx, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Collider half extents and the height of the top (for perching crows), per kind, unscaled. */
const SIZE: Record<StoneKind, { half: [number, number, number]; top: number; perch: boolean }> = {
  round: { half: [0.42, 0.55, 0.17], top: 1.23, perch: true },
  small: { half: [0.25, 0.3, 0.08], top: 0.61, perch: false },
  gothic: { half: [0.4, 0.75, 0.18], top: 1.52, perch: true },
  tablet: { half: [0.44, 0.58, 0.17], top: 1.26, perch: true },
  scroll: { half: [0.43, 0.56, 0.17], top: 1.12, perch: true },
  cross: { half: [0.34, 0.78, 0.24], top: 1.82, perch: true },
  celtic: { half: [0.34, 0.85, 0.23], top: 1.84, perch: true },
  obelisk: { half: [0.46, 1.7, 0.46], top: 3.44, perch: true },
  broken: { half: [0.44, 0.38, 0.17], top: 0.72, perch: false },
  shard: { half: [0.35, 0.07, 0.3], top: 0.14, perch: false },
  column: { half: [0.36, 1.05, 0.36], top: 2.1, perch: true },
  chest: { half: [0.66, 0.47, 1.16], top: 0.94, perch: true },
  pedestal: { half: [0.58, 1.05, 0.58], top: 2.1, perch: true },
  vault: { half: [0.92, 1.3, 1.22], top: 2.6, perch: true },
};

const lists = new Map<StoneKind, { m: THREE.Matrix4[]; c: THREE.Color[] }>();
/** Tops of the markers, where crows may settle. */
export const perches: THREE.Vector3[] = [];

/**
 * Place a marker at (x, z) facing rotY (its front, local +Z), scaled s.
 * tilt: [pitch, roll] in radians (a listing stone); sink: how far it has settled into the ground.
 */
export function marker(
  kind: StoneKind,
  x: number,
  z: number,
  rotY: number,
  s = 1,
  tilt: [number, number] = [0, 0],
  sink = 0,
) {
  const y = gy(x, z) - 0.04 - sink;
  // sit on the lowest corner of the footprint so slopes never leave a stone floating
  const [hx, hy, hz] = SIZE[kind].half;
  let low = y;
  for (const [lx, lz] of [
    [-hx, -hz],
    [hx, -hz],
    [-hx, hz],
    [hx, hz],
  ]) {
    const [wx, wz] = toWorld(x, z, rotY, lx * s, lz * s);
    low = Math.min(low, gy(wx, wz) - 0.04 - sink);
  }
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], rotY, tilt[1], 'YXZ'));
  if (!lists.has(kind)) lists.set(kind, { m: [], c: [] });
  const L = lists.get(kind)!;
  L.m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, low, z), q, new THREE.Vector3(s, s, s)));
  // each stone its own shade: a touch warmer, cooler, paler or darker
  const v = rr(0.82, 1.08);
  L.c.push(new THREE.Color(v * rr(0.96, 1.04), v, v * rr(0.93, 1.03)));
  if (kind !== 'shard') {
    const up = new THREE.Vector3(0, hy * s, 0).applyQuaternion(q);
    ignoreCam(staticBox(x + up.x, low + up.y, z + up.z, hx * s, hy * s, hz * s, q));
    // the turf is kept short around a marker so it stands clear of the grass
    GRASS_CLEAR.push({ x, z, r: Math.max(1.1, Math.max(hx, hz) * s + 0.75) });
  }
  if (SIZE[kind].perch && Math.abs(tilt[0]) < 0.12 && Math.abs(tilt[1]) < 0.12) {
    const tp = new THREE.Vector3(0, SIZE[kind].top * s, 0).applyQuaternion(q);
    perches.push(new THREE.Vector3(x + tp.x, low + tp.y, z + tp.z));
  }
  return low;
}

/** The ordinary scatter of tilts: most stand true, some list, a few lean badly. */
export function randomTilt(kind: StoneKind): [number, number] {
  if (kind === 'obelisk' || kind === 'vault' || kind === 'chest' || kind === 'pedestal')
    return [rr(-0.015, 0.015), rr(-0.015, 0.015)];
  const k = rand();
  if (k < 0.62) return [rr(-0.04, 0.04), rr(-0.04, 0.04)];
  if (k < 0.88) return [rr(-0.12, 0.1), rr(-0.1, 0.1)];
  return [rr(0.2, 0.3) * (rand() < 0.6 ? -1 : 1), rr(-0.12, 0.12)];
}

/**
 * Weathering in the shader, in the stone's own frame so it stays put on each instance: crusty
 * lichen rosettes (ochre, sage, chalk-white), moss climbing from the turf and lying on tops and
 * ledges, dark rain streaks running down from the top, and a fine grain.
 */
function weatheredMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute float aWx;\nvarying float vWx;\nvarying vec3 vLP;\nvarying vec3 vLN;\nvarying vec3 vSeed;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vWx = aWx;
      vLP = position;
      vLN = normal;
      #ifdef USE_INSTANCING
        vSeed = instanceMatrix[3].xyz;
      #else
        vSeed = vec3(0.0);
      #endif`,
      );
    sh.fragmentShader =
      `varying float vWx;
      varying vec3 vLP;
      varying vec3 vLN;
      varying vec3 vSeed;
      float wh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float wn(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float wf(vec3 p) { return wn(p) * 0.55 + wn(p * 2.1 + 3.7) * 0.3 + wn(p * 4.7 + 9.1) * 0.15; }
      ` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if (vWx > 0.5) {
        vec3 p = vLP + vSeed * 0.37;
        vec3 c = diffuseColor.rgb;
        c *= 0.9 + wn(p * 22.0) * 0.16;                       // grain
        float streak = wn(vec3(p.x * 9.0 + p.z * 9.0, p.y * 0.8, vSeed.x));
        c *= 1.0 - smoothstep(0.55, 0.8, streak) * 0.22 * step(abs(vLN.y), 0.5);
        // lichen rosettes
        float l = wf(p * 6.5);
        vec3 lc = mix(vec3(0.62, 0.56, 0.32), vec3(0.5, 0.55, 0.44), step(0.5, wn(p * 1.7 + 5.0)));
        c = mix(c, lc * (0.85 + wn(p * 30.0) * 0.3), smoothstep(0.66, 0.72, l) * 0.6);
        c = mix(c, vec3(0.72, 0.72, 0.66), smoothstep(0.86, 0.9, wn(p * 26.0 + 2.0)) * 0.45);
        // moss from the turf, and on the tops
        float mn = wf(p * 3.2 + 11.0);
        float moss = 1.0 - smoothstep(0.04, 0.22 + mn * 0.3, vLP.y);
        moss = max(moss, smoothstep(0.45, 0.85, vLN.y) * smoothstep(0.38, 0.55, mn));
        moss = max(moss, smoothstep(0.74, 0.8, wf(p * 4.0 + 20.0)) * 0.7);
        vec3 mc = mix(vec3(0.2, 0.27, 0.12), vec3(0.38, 0.46, 0.18), wn(p * 9.0));
        c = mix(c, mc, clamp(moss, 0.0, 1.0) * 0.88);
        diffuseColor.rgb = c;
      }`,
      );
  };
  m.customProgramCacheKey = () => 'grave-weathered';
  return m;
}

let built = false;
export function buildStones() {
  if (built) return;
  built = true;
  const mat = weatheredMaterial();
  let seed = 3;
  for (const [kind, L] of lists) {
    const mesh = new THREE.InstancedMesh(weathered(kind, seed++ * 17.3), mat, L.m.length);
    L.m.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, L.c[i]);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `grave-${kind}`;
    nearGroup.add(mesh);
  }
}
