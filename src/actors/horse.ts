import * as THREE from 'three';
import { scene } from '../core/engine';
import { RAPIER, world, isScenery } from '../core/physics';
import { sfx } from '../core/audio';
import { input } from '../core/input';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../core/math';
import { fx, SwordTrail } from '../game/fx';
import { playerStrike } from '../game/combat';
import { interactables, type Interactable } from '../game/interact';
import { game } from '../game/state';
import { ui } from '../game/ui';
import { heightAt } from '../world/layout';
import { waterDepthAt } from '../core/surface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wind as worldWind, gustAt } from '../world/wind';
import { addRim } from './body';
import { SWINGS, samplePose, emitStep, type Pose } from './humanoid';

/**
 * Bramble, the player's horse: a bay with black points and a white blaze, saddled and bridled.
 * Real gaits (four-beat walk, two-beat trot, transverse gallop) with hooves placed by IK and
 * phase-locked to ground speed. While ridden, the player's own character controller does the
 * moving (with a wider capsule and a gentler slope limit) and the horse follows it.
 */

export const HORSE_NAME = 'Bramble';
const WALK = 2.6,
  TROT = 8.5,
  GALLOP = 15;
const H0 = 1.2; // barrel centre above the ground at rest
const FET = 0.19; // fetlock joint above the ground when the hoof is planted
const PA = 0.6; // pastern slope (radians forward of vertical) while the hoof is planted
const HEAD_REST = 1.18;
const HOME = { x: 16.5, z: 13, yaw: -2.4 }; // by Brann's camp, clear of the tent and fire

/** Player-facing riding state (read by the player, camera and humanoid). */
export const ride = {
  on: false, // the player controls the horse
  k: 0, // 0..1 seated blend (eases in while mounting, out while dismounting)
  gallop: 0, // 0..1 gallop weight while ridden (camera fov)
  wantOff: false, // dismount requested at speed: rein in first
  bounce: 0, // rider torso response to the saddle's motion
};

// ---------- Materials ----------
// These are the paints parts are built with; bake() turns them into vertex colours on a few shared materials.
const std = (color: number, roughness = 0.75, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const M = {
  coat: std(0x7c4527, 0.58),
  points: std(0x1f1714, 0.66),
  hoof: std(0x2d2622, 0.5),
  muzzle: std(0x3e2c24, 0.6),
  blaze: std(0xeee6d8, 0.7),
  dark: std(0x0d0908, 0.22),
  leather: std(0x5c3720, 0.55),
  tack: std(0x2f1d13, 0.55),
  cloth: std(0x2c4a8a, 0.85),
  wool: std(0xd9cba3, 0.9),
  roll: std(0x5f6046, 0.9),
  gold: std(0xd4af37, 0.3, 0.85),
  steel: std(0xb8c0c8, 0.3, 0.85),
  hair: std(0x15100d, 0.7),
};
const strapMat = new THREE.MeshStandardMaterial({ color: 0x2f1d13, roughness: 0.6, side: THREE.DoubleSide });

const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);

// ---------- Baked paint: every static part of a bone group becomes one mesh per material class ----------
/** Which bone group a part hangs from: colours are worked out from it (socks per leg, the muzzle on the head...). */
interface Tag {
  kind: 'body' | 'neck' | 'head' | 'ear' | 'leg' | 'tail' | 'mane';
  leg?: number;
}
type Cls = 'hide' | 'tack' | 'metal' | 'eye' | 'hair';
const CLASS = new Map<THREE.Material, Cls>([
  [M.coat, 'hide'],
  [M.points, 'hide'],
  [M.hoof, 'hide'],
  [M.muzzle, 'hide'],
  [M.blaze, 'hide'],
  [M.leather, 'tack'],
  [M.tack, 'tack'],
  [M.cloth, 'tack'],
  [M.wool, 'tack'],
  [M.roll, 'tack'],
  [M.gold, 'metal'],
  [M.steel, 'metal'],
  [M.dark, 'eye'],
  [M.hair, 'hair'],
]);
const hideMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 });
addRim(hideMat, 0.32);
const tackMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: THREE.DoubleSide });
addRim(tackMat, 0.18);
const metalMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.32,
  metalness: 0.85,
  side: THREE.DoubleSide,
});
/** Wind and gait sway for the mane and tail, applied in world space in the vertex shader. */
const hairU = { uPush: { value: new THREE.Vector3() }, uFlut: { value: new THREE.Vector3() }, uT: { value: 0 } };
const hairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
hairMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, hairU, { uRim: { value: new THREE.Color(1.0, 0.78, 0.55).multiplyScalar(0.28) } });
  sh.vertexShader =
    'attribute float aSway;\nattribute float aPhase;\nuniform vec3 uPush;\nuniform vec3 uFlut;\nuniform float uT;\n' +
    sh.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
    vec4 mvPosition = modelMatrix * vec4(transformed, 1.0);
    vec3 hairOff = (uPush + uFlut * sin(uT * 8.0 + aPhase) + vec3(uFlut.z, 0.0, -uFlut.x) * 0.5 * sin(uT * 12.5 + aPhase * 1.7)) * aSway;
    mvPosition.xyz += hairOff;
    mvPosition.y -= dot(hairOff, hairOff) * 0.8;
    mvPosition = viewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;`,
    );
  sh.fragmentShader =
    'uniform vec3 uRim;\n' +
    sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{ float rim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0);
     outgoingLight += uRim * rim * diffuseColor.rgb; }
   #include <opaque_fragment>`,
    );
};
hairMat.customProgramCacheKey = () => 'horse-hair';
const MATS: Record<Cls, THREE.Material> = { hide: hideMat, tack: tackMat, metal: metalMat, eye: M.dark, hair: hairMat };

// Bramble's colouring: a deep bay with a sooty topline, faint dapples over the barrel and quarters,
// black points to the knees and hocks, a white stocking (near hind), a sock (off hind) and a white
// coronet (off fore), a dark soft muzzle.
const PAL = {
  bay: new THREE.Color(0x7b4126),
  sooty: new THREE.Color(0x45210f),
  light: new THREE.Color(0x9c5c32),
  belly: new THREE.Color(0x5a2f1b),
  black: new THREE.Color(0x1a1310),
  white: new THREE.Color(0xece4d6),
  muzzle: new THREE.Color(0x2c201b),
  nose: new THREE.Color(0x4a3a36),
  horn: new THREE.Color(0x8e7d64),
  hornDark: new THREE.Color(0x2c2522),
};
const SOCK = [0, 0.14, 0.42, 0.24]; // LF, RF, LH, RH: white up to this height
const hash3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz;
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz);
  const c = (a: number, b: number, d: number) => hash3(ix + a, iy + b, iz + d);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}

function paintVertex(key: THREE.Material, tag: Tag, l: THREE.Vector3, p: THREE.Vector3, out: THREE.Color) {
  const leg = tag.kind === 'leg' ? tag.leg! : -1;
  const sockH = leg >= 0 ? SOCK[leg] + Math.sin(Math.atan2(l.x, l.z) * 3 + leg * 2) * 0.022 : -1;
  if (key === M.coat) {
    out.copy(PAL.bay);
    if (tag.kind === 'body' || tag.kind === 'tail') {
      out.lerp(PAL.sooty, smoothstep(1.3, 1.56, p.y) * 0.5);
      out.lerp(PAL.belly, smoothstep(1.02, 0.84, p.y) * 0.5);
      out.lerp(PAL.light, clamp(1 - Math.abs(p.y - 1.2) / 0.16, 0, 1) * 0.22);
      // dapples: soft rings of lighter hair over the barrel and quarters
      const d =
        smoothstep(0.62, 0.72, vnoise(p.x * 12 + 3, p.y * 12, p.z * 12)) *
        smoothstep(0.95, 1.15, p.y) *
        (p.z < 0.25 ? 1 : 0.4);
      out.lerp(PAL.light, d * 0.38);
    } else if (tag.kind === 'neck') {
      out.lerp(PAL.sooty, smoothstep(1.6, 2.0, p.y) * 0.35 + smoothstep(1.4, 1.2, p.y) * 0.25);
      out.lerp(PAL.light, smoothstep(0.6, 0.7, vnoise(p.x * 12, p.y * 12 + 5, p.z * 12)) * 0.2);
    } else if (tag.kind === 'head') {
      out.lerp(PAL.muzzle, smoothstep(0.3, 0.44, l.z));
      out.lerp(PAL.sooty, smoothstep(0.02, 0.1, l.y) * smoothstep(0.2, 0.0, l.z) * 0.3);
    } else if (tag.kind === 'ear') out.lerp(PAL.black, smoothstep(0.07, 0.12, l.y));
    else if (leg >= 0) out.lerp(PAL.black, smoothstep(0.9, 0.64, p.y)); // black points from above the knee
    if (leg >= 0 && p.y < sockH) out.copy(PAL.white);
    return;
  }
  if (key === M.points) {
    out.copy(leg >= 0 && p.y < sockH ? PAL.white : PAL.black);
    return;
  }
  if (key === M.hoof) {
    out
      .copy(SOCK[leg] > 0 ? PAL.horn : PAL.hornDark)
      .multiplyScalar(0.9 + vnoise(Math.atan2(l.x, l.z) * 4, 0, leg) * 0.2);
    return;
  }
  if (key === M.muzzle) {
    out.copy(PAL.muzzle).lerp(PAL.nose, smoothstep(0.5, 0.8, vnoise(l.x * 40, l.y * 40, l.z * 40)) * 0.6);
    return;
  }
  const base = (key as THREE.MeshStandardMaterial).color;
  out.copy(base);
  if (key === M.leather || key === M.tack) out.multiplyScalar(0.9 + vnoise(l.x * 30, l.y * 30, l.z * 30) * 0.2);
  else if (key === M.cloth || key === M.wool) out.multiplyScalar(0.88 + vnoise(l.x * 60, l.y * 60, l.z * 60) * 0.18);
  else if (key === M.roll)
    out.multiplyScalar(0.8 + 0.2 * Math.sin(Math.atan2(l.y - 0.385, l.z + 0.33) * 3 + l.x * 6) ** 2);
}

/** Merge each bone group's static parts into one mesh per material class, with the paint baked into vertex colours. */
function bake(root: THREE.Object3D, tags: Map<THREE.Object3D, Tag>) {
  root.updateMatrixWorld(true);
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) groups.push(o);
  });
  const v = new THREE.Vector3(),
    l = new THREE.Vector3(),
    p = new THREE.Vector3(),
    c = new THREE.Color();
  for (const g of groups) {
    const tag = tags.get(g) ?? { kind: 'body' };
    const by = new Map<Cls, THREE.BufferGeometry[]>();
    for (const m of g.children.slice() as THREE.Mesh[]) {
      if (!m.isMesh) continue;
      const key = m.material as THREE.Material,
        cls = CLASS.get(key);
      if (!cls) continue;
      m.updateMatrix();
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const keep = cls === 'hair' ? ['position', 'normal', 'color', 'aSway', 'aPhase'] : ['position', 'normal'];
      for (const k of Object.keys(geo.attributes)) if (!keep.includes(k)) geo.deleteAttribute(k);
      if (cls !== 'hair' && cls !== 'eye') {
        const pos = geo.attributes.position,
          col = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          l.copy(v).applyMatrix4(m.matrix);
          p.copy(v).applyMatrix4(m.matrixWorld);
          paintVertex(key, tag, l, p, c);
          col.set([c.r, c.g, c.b], i * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      geo.applyMatrix4(m.matrix);
      if (!by.has(cls)) by.set(cls, []);
      by.get(cls)!.push(geo);
      g.remove(m);
    }
    for (const [cls, list] of by) {
      const merged = new THREE.Mesh(mergeGeometries(list), MATS[cls]);
      merged.castShadow = cls !== 'eye';
      g.add(merged);
    }
  }
}

/**
 * A lock of hair: a tapering, ridged strip from `a` along `dir` (width across `side`), its tip
 * curling by `curl`. Sway runs s0 -> s1 from root to tip, so the shader moves only the free end.
 */
function blade(
  a: THREE.Vector3,
  dir: THREE.Vector3,
  side: THREE.Vector3,
  len: number,
  w: number,
  curl: THREE.Vector3,
  s0: number,
  s1: number,
  phase: number,
  c0: THREE.Color,
  c1: THREE.Color,
  segs = 4,
) {
  const nrm = new THREE.Vector3().crossVectors(dir, side).normalize();
  const pos: number[] = [],
    col: number[] = [],
    sw: number[] = [],
    ph: number[] = [],
    idx: number[] = [];
  const c = new THREE.Vector3(),
    k = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs,
      half = (w / 2) * (1 - 0.82 * t);
    c.copy(a)
      .addScaledVector(dir, len * t)
      .addScaledVector(curl, t * t);
    for (const [s, n] of [
      [-1, 0],
      [0, 1],
      [1, 0],
    ]) {
      pos.push(
        c.x + side.x * half * s + nrm.x * n * w * 0.2 * (1 - t),
        c.y + side.y * half * s + nrm.y * n * w * 0.2 * (1 - t),
        c.z + side.z * half * s + nrm.z * n * w * 0.2 * (1 - t),
      );
      k.copy(c0).lerp(c1, Math.pow(t, 1.5));
      col.push(k.r, k.g, k.b);
      sw.push(s0 + (s1 - s0) * t);
      ph.push(phase);
    }
    if (i < segs) {
      const r = i * 3,
        q = r + 3;
      idx.push(r, q, r + 1, r + 1, q, q + 1, r + 1, q + 1, r + 2, r + 2, q + 1, q + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(ph, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A thick curved pad over the back (blanket, flaps, seat): an annular arc about +Y, `len` long in Z. */
function arcSlab(r0: number, r1: number, len: number, half: number) {
  const a0 = Math.PI / 2 - half,
    a1 = Math.PI / 2 + half;
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  const bev = Math.min(0.006, (r1 - r0) * 0.3);
  return new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.002, len - bev * 2),
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 1,
    curveSegments: 22,
  }).translate(0, 0, -(len - bev * 2) / 2);
}

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** Point along a lofted tube: centre x, y, z, half-width (along X), half-depth (in the YZ plane). */
type LP = [number, number, number, number, number];
/** Smooth tube swept through elliptical sections: necks, legs, the barrel, tail hair. */
function loft(pts: LP[], seg = 12, sub = 1) {
  if (sub > 1) {
    // resample through a smooth curve: more rings, so baked paint (dapples, socks) has room to show
    const C = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const m = pts.length - 1,
      out: LP[] = [];
    for (let i = 0; i <= m * sub; i++) {
      const u = i / (m * sub),
        f = u * m,
        k = Math.min(m - 1, Math.floor(f)),
        t = f - k,
        q = C.getPoint(u);
      out.push([q.x, q.y, q.z, lerp(pts[k][3], pts[k + 1][3], t), lerp(pts[k][4], pts[k + 1][4], t)]);
    }
    pts = out;
  }
  const n = pts.length,
    pos: number[] = [],
    idx: number[] = [];
  const P = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const X = new THREE.Vector3(1, 0, 0),
    t = new THREE.Vector3(),
    u = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    t.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
    u.crossVectors(t, X).normalize();
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2,
        c = Math.cos(a) * pts[i][3],
        s = Math.sin(a) * pts[i][4];
      pos.push(P[i].x + c + u.x * s, P[i].y + u.y * s, P[i].z + u.z * s);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        c = i * seg + ((j + 1) % seg),
        b = a + seg,
        d = c + seg;
      idx.push(a, c, b, c, d, b);
    }
  const s0 = n * seg;
  pos.push(P[0].x, P[0].y, P[0].z, P[n - 1].x, P[n - 1].y, P[n - 1].z);
  for (let j = 0; j < seg; j++) {
    idx.push(s0, (j + 1) % seg, j);
    idx.push(s0 + 1, (n - 1) * seg + j, (n - 1) * seg + ((j + 1) % seg));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A thin leather strap hung between two points (reins, stirrup leathers), rebuilt every frame. */
class Strap {
  mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  constructor(
    private n: number,
    private r: number,
  ) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 9), 3);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 9), 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < 3; k++) {
        const a = i * 3 + k,
          b = i * 3 + ((k + 1) % 3);
        idx.push(a, b, a + 3, b, b + 3, a + 3);
      }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, strapMat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  set(a: THREE.Vector3, b: THREE.Vector3, sag: number) {
    const p = new THREE.Vector3(),
      q = new THREE.Vector3(),
      t = new THREE.Vector3(),
      s = new THREE.Vector3(),
      w = new THREE.Vector3();
    const at = (k: number, out: THREE.Vector3) =>
      out.lerpVectors(a, b, k).setY(lerp(a.y, b.y, k) - sag * 4 * k * (1 - k));
    for (let i = 0; i < this.n; i++) {
      const k = i / (this.n - 1);
      at(k, p);
      at(Math.min(1, k + 0.02), q);
      at(Math.max(0, k - 0.02), t);
      t.subVectors(q, t).normalize();
      s.set(0, 1, 0).cross(t);
      if (s.lengthSq() < 1e-6) s.set(1, 0, 0);
      s.normalize();
      w.crossVectors(t, s);
      for (let j = 0; j < 3; j++) {
        const ang = (j / 3) * Math.PI * 2;
        const nx = s.x * Math.cos(ang) + w.x * Math.sin(ang),
          ny = s.y * Math.cos(ang) + w.y * Math.sin(ang),
          nz = s.z * Math.cos(ang) + w.z * Math.sin(ang);
        this.pos.setXYZ(i * 3 + j, p.x + nx * this.r, p.y + ny * this.r, p.z + nz * this.r);
        this.nor.setXYZ(i * 3 + j, nx, ny, nz);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

interface Leg {
  front: boolean;
  side: number;
  pivot: THREE.Group;
  lower: THREE.Group;
  pastern: THREE.Group;
  L1: number;
  L2: number;
  nz: number; // neutral hoof z in the root frame
  planted: boolean;
}

/** Phase at which each leg touches down, per gait. Order: LF, RF, LH, RH. */
const OFF = {
  walk: [0.25, 0.75, 0, 0.5], // lateral four-beat: LH, LF, RH, RF
  trot: [0.5, 1.0, 0, 0.5], // diagonal pairs
  gallop: [0.38, 1.5, 0, 0.12], // transverse, right lead: LH, RH, LF, RF, then suspension
};

/** Ray from (x, y, z) straight down onto scenery: the floor height, or null. */
function floorAt(x: number, y: number, z: number, reach = 4) {
  const hit = world.castRay(
    new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }),
    reach,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    isScenery,
  );
  return hit ? y - hit.timeOfImpact : null;
}

/** Is there room for a standing character (feet at y)? */
function roomAt(x: number, y: number, z: number, exclude?: RAPIER.Collider) {
  const shape = new RAPIER.Capsule(0.42, 0.34);
  return !world.intersectionWithShape(
    { x, y: y + 0.97, z },
    { x: 0, y: 0, z: 0, w: 1 },
    shape,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    exclude,
  );
}

/** One controller for the horse: walking it about on its own, and moving the rider's capsule. */
export const rideController = world.createCharacterController(0.05);
rideController.enableAutostep(0.4, 0.3, false);
rideController.enableSnapToGround(0.6);
rideController.setMaxSlopeClimbAngle((34 * Math.PI) / 180);
rideController.setMinSlopeSlideAngle((40 * Math.PI) / 180);
rideController.setSlideEnabled(true);

const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _m = new THREE.Matrix4();

class Horse {
  root = new THREE.Group();
  body = new THREE.Group();
  neck = new THREE.Group();
  head = new THREE.Group();
  mane = new THREE.Group();
  ears: THREE.Group[] = [];
  tail: THREE.Group[] = [];
  legs: Leg[] = [];
  seat = new THREE.Object3D();
  bits = [new THREE.Object3D(), new THREE.Object3D()];
  pommel = new THREE.Object3D();
  stirrups: { g: THREE.Group; anchor: THREE.Vector3; rest: THREE.Vector3; strap: Strap }[] = [];
  reins = [new Strap(9, 0.0105), new Strap(9, 0.0105)];
  pos = new THREE.Vector3();
  prev = new THREE.Vector3();
  yaw = HOME.yaw;
  speed = 0; // commanded forward speed
  gs = 0; // measured ground speed
  angVel = 0;
  vy = 0;
  phase = Math.random();
  t = 0;
  state: 'idle' | 'come' = 'idle';
  stuckT = 0;
  dodgeT = 0;
  graze = 0;
  grazeT = 6;
  restK = 0;
  stillT = 0;
  earT = [1, 2];
  earFlick = [0, 0];
  swishT = 3;
  swish = 0;
  yF = H0 + 0.22;
  yH = H0 + 0.14;
  lookYaw = 0;
  shakeT = 0; // >0 during an idle head shake
  idleT = 5 + Math.random() * 6;
  swapLeg = false;
  restLeg = 3; // which hind leg is cocked at rest (swaps now and then)
  earYaw = [0, 0];
  treadmill: number | null = null; // debug: run the gait in place at this speed
  rb: RAPIER.RigidBody;
  probe: RAPIER.Collider;
  solid: RAPIER.Collider;
  it: Interactable;
  shown = true;

  constructor(x: number, z: number) {
    this.pos.set(x, heightAt(x, z), z);
    this.prev.copy(this.pos);
    this.build();
    scene.add(this.root);
    this.rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.pos.y + 0.8, z),
    );
    // a sensor capsule the controller walks about; a solid box the player bumps into
    this.probe = world.createCollider(RAPIER.ColliderDesc.capsule(0.35, 0.45).setSensor(true), this.rb);
    this.solid = world.createCollider(RAPIER.ColliderDesc.cuboid(0.3, 0.55, 0.95).setTranslation(0, 0.25, 0), this.rb);
    this.it = {
      pos: new THREE.Vector3(),
      radius: 2.8,
      label: `Mount ${HORSE_NAME}`,
      enabled: true,
      use: () => mount(),
    };
    interactables.push(this.it);
    this.place();
  }

  private build() {
    const b = this.body;
    b.position.y = H0;
    this.root.add(b);
    const tags = new Map<THREE.Object3D, Tag>([[b, { kind: 'body' }]]);
    // --- barrel, a deep chest and brisket, shoulders, withers, hindquarters ---
    part(
      b,
      loft(
        [
          [0, 0.03, -0.7, 0.16, 0.18],
          [0, 0.01, -0.46, 0.27, 0.29],
          [0, -0.03, -0.08, 0.3, 0.33],
          [0, -0.03, 0.3, 0.29, 0.34],
          [0, 0.03, 0.58, 0.23, 0.3],
          [0, 0.07, 0.72, 0.12, 0.16],
        ],
        24,
        5,
      ),
      M.coat,
    );
    part(b, sph(0.27, 22, 14), M.coat, 0, -0.04, 0.6, 0.86, 1.05, 0.82);
    part(b, sph(0.2, 18, 12), M.coat, 0, -0.17, 0.5, 0.82, 0.85, 1.05); // brisket, down between the forelegs
    for (const sx of [-1, 1]) part(b, sph(0.2, 18, 12), M.coat, sx * 0.12, 0.07, 0.5, 0.7, 1.35, 0.95, -0.35);
    part(b, sph(0.14, 18, 10), M.coat, 0, 0.27, 0.4, 0.65, 0.7, 1.7);
    for (const sx of [-1, 1]) part(b, sph(0.27, 22, 14), M.coat, sx * 0.11, 0.08, -0.52, 0.82, 1.05, 1.0);
    part(b, sph(0.2, 18, 12), M.coat, 0, 0.25, -0.5, 1.15, 0.55, 1.35);
    part(b, sph(0.22, 18, 12), M.coat, 0, 0.04, -0.7, 1.0, 1.05, 0.62);

    // --- legs: pivot (shoulder / hip) -> knee / hock -> fetlock, pastern and hoof; clean, slim cannons ---
    let li = 0;
    for (const [front, sd] of [
      [true, 1],
      [true, -1],
      [false, 1],
      [false, -1],
    ] as const) {
      const L1 = front ? 0.87 : 0.8,
        L2 = front ? 0.36 : 0.37;
      const pivot = new THREE.Group();
      pivot.position.set(sd * (front ? 0.15 : 0.14), front ? 0.22 : 0.14, front ? 0.56 : -0.52);
      b.add(pivot);
      if (front) {
        part(
          pivot,
          loft(
            [
              [0, 0, 0.02, 0.12, 0.15],
              [0, -0.3, 0.02, 0.11, 0.14],
              [0, -0.5, 0, 0.08, 0.09],
              [0, -0.72, 0, 0.052, 0.06],
              [0, -L1, 0, 0.05, 0.054],
            ],
            12,
            2,
          ),
          M.coat,
        );
      } else {
        part(
          pivot,
          loft(
            [
              [0, 0.02, 0, 0.15, 0.2],
              [0, -0.22, 0.06, 0.15, 0.19],
              [0, -0.42, 0.03, 0.1, 0.13],
              [0, -0.6, -0.02, 0.062, 0.085],
              [0, -L1, -0.015, 0.048, 0.07],
            ],
            12,
            2,
          ),
          M.coat,
        );
      }
      const lower = new THREE.Group();
      lower.position.y = -L1;
      pivot.add(lower);
      part(lower, sph(0.056), M.points, 0, 0, front ? 0 : -0.01, 1, 1.1, front ? 1 : 1.15);
      if (!front) part(lower, sph(0.033), M.points, 0, 0.03, -0.062);
      // the cannon: flat-sided and slim, a tendon line down the back
      part(
        lower,
        loft(
          [
            [0, 0, 0, 0.044, front ? 0.05 : 0.056],
            [0, -0.16, -0.008, 0.034, 0.044],
            [0, -L2 + 0.04, -0.01, 0.034, 0.045],
            [0, -L2, -0.006, 0.04, 0.048],
          ],
          10,
        ),
        M.points,
      );
      const pastern = new THREE.Group();
      pastern.position.y = -L2;
      lower.add(pastern);
      part(pastern, sph(0.05), M.points, 0, 0, -0.005, 1, 0.95, 1.12);
      part(pastern, sph(0.028), M.points, 0, -0.035, -0.042, 1, 1.3, 1); // ergot and feathering
      part(
        pastern,
        loft(
          [
            [0, 0, 0, 0.038, 0.041],
            [0, -0.13, 0, 0.044, 0.047],
          ],
          10,
        ),
        M.points,
      );
      // hoof: a flared horn cup with a coronet band, built for a planted pastern so its sole sits flat in stance
      const hoof = new THREE.CylinderGeometry(0.046, 0.068, 0.09, 14).translate(0, -0.045, 0).scale(1, 1, 1.12);
      const hp = hoof.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < hp.count; i++) if (hp.getZ(i) < -0.02) hp.setY(i, hp.getY(i) * 0.82); // lower at the heel
      hoof.computeVertexNormals();
      part(pastern, hoof.rotateX(PA).translate(0, -0.13, 0), M.hoof);
      part(
        pastern,
        new THREE.TorusGeometry(0.047, 0.01, 5, 14)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 1.1)
          .rotateX(PA)
          .translate(0, -0.133, 0.0),
        M.points,
      );
      for (const g of [pivot, lower, pastern]) tags.set(g, { kind: 'leg', leg: li });
      li++;
      this.legs.push({ front, side: sd, pivot, lower, pastern, L1, L2, nz: front ? 0.57 : -0.58, planted: true });
    }

    // --- neck: arched crest, clean throatlatch ---
    const n = this.neck;
    n.position.set(0, 0.2, 0.6);
    b.add(n);
    tags.set(n, { kind: 'neck' });
    const NECK: LP[] = [
      [0, -0.05, 0, 0.17, 0.29],
      [0, 0.17, 0.12, 0.15, 0.24],
      [0, 0.36, 0.24, 0.12, 0.18],
      [0, 0.51, 0.36, 0.092, 0.135],
      [0, 0.6, 0.43, 0.08, 0.11],
    ];
    part(n, loft(NECK, 18, 4), M.coat);
    // the crest: a muscled arch along the top of the neck
    const crest: THREE.Vector3[] = [];
    for (let i = 0; i < NECK.length; i++) {
      const p = new THREE.Vector3(NECK[i][0], NECK[i][1], NECK[i][2]);
      const t = new THREE.Vector3(...(NECK[Math.min(NECK.length - 1, i + 1)].slice(0, 3) as [number, number, number]))
        .sub(new THREE.Vector3(...(NECK[Math.max(0, i - 1)].slice(0, 3) as [number, number, number])))
        .normalize();
      const arch = Math.sin((i / (NECK.length - 1)) * Math.PI) * 0.035;
      crest.push(p.addScaledVector(new THREE.Vector3(0, t.z, -t.y), NECK[i][4] * 0.92 + arch));
    }
    part(
      n,
      loft(
        crest.map((c, i) => [c.x, c.y - 0.02, c.z, 0.05, i === 0 ? 0.03 : 0.06] as LP),
        10,
        3,
      ),
      M.coat,
    );
    // --- mane: layered locks falling to the off (right) side, a short brush along the crest ---
    n.add(this.mane);
    tags.set(this.mane, { kind: 'mane' });
    const curve = new THREE.CatmullRomCurve3(crest);
    const hairDark = new THREE.Color(0x15100d),
      hairTip = new THREE.Color(0x3a2618);
    for (let i = 0; i < 20; i++) {
      const k = 0.03 + (i / 19) * 0.94,
        c = curve.getPoint(k),
        tan = curve.getTangent(k);
      const len = (0.17 + Math.sin(k * Math.PI) * 0.1) * (0.9 + ((i * 37) % 7) / 30);
      // drape: off to the right side and down the neck (inward from the crest), the tips curling clear of the coat
      const inward = new THREE.Vector3(0, -tan.z, tan.y);
      const down = new THREE.Vector3(-0.8, 0, 0).addScaledVector(inward, 0.42).normalize();
      const curl = new THREE.Vector3(-0.06, -0.02, ((i % 3) - 1) * 0.015);
      part(
        this.mane,
        blade(
          c.clone().add(new THREE.Vector3(-0.01, 0.006, 0)),
          down,
          tan,
          len,
          0.09,
          curl,
          0,
          1,
          i * 1.7,
          hairDark,
          hairTip,
          4,
        ),
        M.hair,
      );
      // a short brush standing along the crest, so it reads from the near side too
      if (i % 2 === 0)
        part(
          this.mane,
          blade(
            c.clone().add(new THREE.Vector3(0.008, 0.0, 0)),
            new THREE.Vector3(0.35, 0, 0).addScaledVector(inward, -1).normalize(),
            tan,
            0.06,
            0.07,
            new THREE.Vector3(0.015, 0, 0),
            0,
            0.4,
            i * 2.3,
            hairDark,
            hairTip,
            2,
          ),
          M.hair,
        );
    }

    // --- head ---
    const h = this.head;
    h.position.set(0, 0.6, 0.45);
    h.rotation.x = HEAD_REST;
    n.add(h);
    tags.set(h, { kind: 'head' });
    part(h, sph(0.13, 16, 12), M.coat, 0, -0.05, 0.04, 0.82, 1.08, 1.05);
    part(
      h,
      loft(
        [
          [0, 0.02, -0.04, 0.09, 0.09],
          [0, 0, 0.16, 0.083, 0.095],
          [0, -0.015, 0.33, 0.066, 0.08],
          [0, -0.03, 0.45, 0.064, 0.072],
        ],
        14,
        3,
      ),
      M.coat,
    );
    // jowls, the dark soft muzzle, lips and nostrils
    for (const sx of [-1, 1]) part(h, sph(0.075, 12, 8), M.coat, sx * 0.045, -0.1, 0.02, 0.6, 0.95, 1.1);
    part(h, sph(0.078, 14, 10), M.muzzle, 0, -0.045, 0.49, 0.95, 0.95, 1.08);
    part(h, sph(0.05, 12, 8), M.muzzle, 0, -0.105, 0.45, 0.8, 0.55, 1.2);
    for (const sx of [-1, 1]) {
      part(h, sph(0.02, 8, 6), M.dark, sx * 0.042, -0.012, 0.553, 0.7, 1.15, 0.55);
      part(h, sph(0.027, 10, 8), M.dark, sx * 0.087, 0.05, 0.1);
      part(h, sph(0.034, 8, 6), M.coat, sx * 0.08, 0.077, 0.09, 1, 0.55, 1.25);
      const ear = new THREE.Group();
      ear.position.set(sx * 0.05, 0.1, -0.05);
      ear.rotation.set(-1.0, 0, -sx * 0.18);
      h.add(ear);
      tags.set(ear, { kind: 'ear' });
      part(ear, new THREE.ConeGeometry(0.036, 0.14, 7).translate(0, 0.07, 0), M.coat, 0, 0, 0, 1, 1, 0.6);
      this.ears.push(ear);
    }
    // white star and blaze down the face
    part(h, sph(0.045, 10, 6), M.blaze, 0, 0.094, 0.07, 1, 0.24, 1.25);
    part(
      h,
      loft(
        [
          [0, 0.094, 0.11, 0.032, 0.006],
          [0, 0.086, 0.22, 0.027, 0.006],
          [0, 0.066, 0.33, 0.026, 0.006],
          [0, 0.043, 0.45, 0.04, 0.006],
        ],
        8,
      ),
      M.blaze,
    );
    // forelock between the ears
    for (let k = 0; k < 4; k++)
      part(
        h,
        blade(
          new THREE.Vector3((k - 1.5) * 0.016, 0.115, -0.045),
          new THREE.Vector3((k - 1.5) * 0.25, 0.15, 1).normalize(),
          new THREE.Vector3(1, 0, 0),
          0.13 + (k % 2) * 0.03,
          0.045,
          new THREE.Vector3(0, 0.01, 0),
          0,
          0.6,
          k * 1.3,
          hairDark,
          hairTip,
          3,
        ),
        M.hair,
      );
    // bridle: headstall, browband, noseband, cheekpieces, throatlatch and snaffle rings
    part(h, new THREE.TorusGeometry(0.135, 0.011, 5, 24), M.tack, 0, -0.05, 0.0, 0.88, 1.08, 1);
    part(
      h,
      new THREE.TorusGeometry(0.1, 0.01, 4, 16, Math.PI).rotateX(-Math.PI / 2 + 0.3),
      M.tack,
      0,
      0.06,
      0.03,
      1.02,
      1,
      1,
    );
    part(h, new THREE.TorusGeometry(0.079, 0.012, 5, 20), M.tack, 0, -0.017, 0.34, 0.97, 1.08, 1);
    for (const sx of [-1, 1]) {
      part(
        h,
        loft(
          [
            [sx * 0.104, -0.02, 0.02, 0.005, 0.016],
            [sx * 0.08, -0.04, 0.24, 0.005, 0.016],
            [sx * 0.074, -0.06, 0.43, 0.005, 0.016],
          ],
          6,
        ),
        M.tack,
      );
      part(h, new THREE.TorusGeometry(0.026, 0.006, 5, 12), M.steel, sx * 0.075, -0.075, 0.45, 1, 1, 1, 0, Math.PI / 2);
      part(h, sph(0.012, 6, 4), M.gold, sx * 0.1, 0.055, 0.03); // rosettes on the browband
      this.bits[sx > 0 ? 0 : 1].position.set(sx * 0.078, -0.09, 0.45);
      h.add(this.bits[sx > 0 ? 0 : 1]);
    }

    // --- tail: a coat dock, then three hanging locks of hair that swing with a lag ---
    let parent: THREE.Object3D = b;
    const TAIL_LEN = [0.17, 0.21, 0.22, 0.28];
    for (let i = 0; i < TAIL_LEN.length; i++) {
      const seg = new THREE.Group();
      if (i === 0) seg.position.set(0, 0.25, -0.8);
      else seg.position.y = -TAIL_LEN[i - 1];
      parent.add(seg);
      tags.set(seg, { kind: 'tail' });
      if (i === 0) {
        part(
          seg,
          loft(
            [
              [0, 0.02, 0, 0.055, 0.055],
              [0, -0.17, 0, 0.045, 0.045],
            ],
            10,
          ),
          M.coat,
        );
        // hair already starts on the dock
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          part(
            seg,
            blade(
              new THREE.Vector3(Math.cos(a) * 0.03, -0.04, Math.sin(a) * 0.03 - 0.03),
              new THREE.Vector3(Math.cos(a) * 0.12, -1, Math.sin(a) * 0.12 - 0.15).normalize(),
              new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)),
              0.2,
              0.07,
              new THREE.Vector3(),
              0,
              0.15,
              k,
              hairDark,
              hairDark,
              2,
            ),
            M.hair,
          );
        }
        this.tail.push(seg);
        parent = seg;
        continue;
      }
      const len = TAIL_LEN[i],
        r0 = 0.03 + i * 0.012,
        r1 = 0.045 + i * 0.016;
      const s0 = (i - 1) / 3,
        s1 = i / 3;
      const nb = 7;
      for (let k = 0; k < nb; k++) {
        const a = (k / nb) * Math.PI * 2 + i * 0.4;
        const o = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const from = o.clone().multiplyScalar(r0).setY(0.05);
        const to = o
          .clone()
          .multiplyScalar(r1)
          .setY(-len - (i === 3 ? 0.06 + (k % 3) * 0.04 : 0.06));
        const dir = to.clone().sub(from);
        part(
          seg,
          blade(
            from,
            dir.clone().normalize(),
            new THREE.Vector3(-o.z, 0, o.x),
            dir.length(),
            0.075 - i * 0.008,
            o.clone().multiplyScalar(0.015),
            s0,
            s1,
            k * 0.9 + i,
            hairDark,
            i === 3 ? hairTip : hairDark,
            3,
          ),
          M.hair,
        );
      }
      this.tail.push(seg);
      parent = seg;
    }

    // --- saddle: bordered wool blanket, padded seat with high pommel and cantle, flaps, girth, breastcollar ---
    const R = 0.335;
    part(b, arcSlab(R, R + 0.016, 0.8, 1.86), M.wool, 0, -0.005, 0.035, 0.95, 1, 1); // cream border showing round the edge
    part(b, arcSlab(R + 0.012, R + 0.03, 0.72, 1.76), M.cloth, 0, -0.005, 0.04, 0.95, 1, 1);
    for (const s of [-1, 1])
      part(b, arcSlab(R + 0.031, R + 0.034, 0.025, 1.76), M.gold, 0, -0.005, 0.04 + s * 0.3, 0.95, 1, 1);
    part(b, arcSlab(R + 0.03, R + 0.05, 0.36, 1.5), M.leather, 0, 0.0, 0.03, 0.96, 1, 1); // flaps
    part(b, arcSlab(R + 0.03, R + 0.075, 0.5, 0.62), M.leather, 0, 0.0, -0.0, 0.96, 1, 1); // seat tree
    part(b, sph(0.2, 18, 8), M.leather, 0, 0.345, -0.03, 1.2, 0.28, 1.35); // padded seat
    part(b, sph(0.075, 12, 8), M.leather, 0, 0.39, 0.2, 1.5, 1.1, 0.9); // pommel
    part(b, new THREE.TorusGeometry(0.13, 0.03, 6, 14, Math.PI), M.leather, 0, 0.33, -0.21, 1.1, 0.85, 1); // cantle
    part(b, sph(0.12, 12, 8), M.leather, 0, 0.38, -0.215, 1.2, 0.55, 0.4);
    for (const sx of [-1, 1])
      part(b, new THREE.BoxGeometry(0.02, 0.06, 0.07), M.tack, sx * 0.36, 0.2, 0.0, 1, 1, 1, 0, 0, sx * 0.55); // stirrup bar keepers
    part(b, new THREE.TorusGeometry(0.316, 0.024, 6, 32), M.tack, 0, -0.03, 0.2, 0.95, 1.06, 1); // girth
    for (const sx of [-1, 1])
      part(b, new THREE.TorusGeometry(0.018, 0.005, 4, 10), M.steel, sx * 0.29, -0.13, 0.2, 1, 1, 1, 0, Math.PI / 2); // girth buckles
    part(
      b,
      new THREE.TorusGeometry(0.3, 0.02, 5, 22, Math.PI).rotateX(Math.PI / 2),
      M.tack,
      0,
      0.02,
      0.46,
      1.0,
      1,
      0.75,
    );
    part(b, sph(0.03), M.gold, 0, 0.02, 0.69);
    // bedroll strapped behind the cantle, saddlebags hanging either side
    part(b, new THREE.CylinderGeometry(0.075, 0.075, 0.6, 10).rotateZ(Math.PI / 2), M.roll, 0, 0.385, -0.33);
    for (const sx of [-1, 1]) {
      part(b, new THREE.CylinderGeometry(0.05, 0.05, 0.012, 10).rotateZ(Math.PI / 2), M.wool, sx * 0.302, 0.385, -0.33); // the rolled end
      part(b, new THREE.TorusGeometry(0.079, 0.008, 4, 14).rotateY(Math.PI / 2), M.tack, sx * 0.17, 0.385, -0.33);
      part(b, new THREE.BoxGeometry(0.07, 0.17, 0.2), M.leather, sx * 0.35, 0.16, -0.38, 1, 1, 1, 0, 0, sx * 0.3);
      part(b, new THREE.BoxGeometry(0.075, 0.08, 0.21), M.tack, sx * 0.365, 0.22, -0.38, 1, 1, 1, 0, 0, sx * 0.3);
      part(
        b,
        new THREE.TorusGeometry(0.014, 0.004, 4, 8),
        M.steel,
        sx * 0.395,
        0.175,
        -0.38,
        1,
        1,
        1,
        0,
        Math.PI / 2,
        sx * 0.3,
      );
    }
    this.seat.position.set(0, 0.37, -0.03);
    this.pommel.position.set(0, 0.42, 0.2);
    b.add(this.seat, this.pommel);

    // stirrups (they move on their own; baked like the rest, in their own group)
    for (const sd of [1, -1]) {
      const g = new THREE.Group();
      part(
        g,
        new THREE.TorusGeometry(0.055, 0.009, 5, 14, Math.PI * 1.25).rotateZ(-Math.PI * 0.125),
        M.steel,
        0,
        -0.055,
        0,
      );
      part(g, new THREE.BoxGeometry(0.11, 0.012, 0.05), M.steel, 0, -0.058, 0);
      b.add(g);
      tags.set(g, { kind: 'body' });
      this.stirrups.push({
        g,
        anchor: new THREE.Vector3(sd * 0.33, 0.24, 0.0),
        rest: new THREE.Vector3(sd * 0.37, -0.27, 0.02),
        strap: new Strap(2, 0.013),
      });
    }

    bake(this.root, tags);
  }

  /** Where a hoof's ground is, relative to the root, at (x, z) in the root frame. */
  private flat = false;
  private ground(x: number, z: number) {
    if (this.flat) return 0;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    const wx = this.pos.x + s * z + c * x,
      wz = this.pos.z + c * z - s * x;
    return clamp(heightAt(wx, wz) - this.pos.y, -0.35, 0.35);
  }

  teleport(x: number, z: number, yaw = this.yaw, y?: number) {
    this.pos.set(x, y ?? heightAt(x, z), z);
    this.prev.copy(this.pos);
    this.yaw = yaw;
    this.speed = this.gs = this.angVel = 0;
    this.rb.setTranslation({ x, y: this.pos.y + 0.8, z }, true);
    this.place();
  }

  place() {
    this.rb.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + 0.8, z: this.pos.z });
    const q = _q.setFromAxisAngle(_up, this.yaw);
    this.rb.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }

  /** Turn toward wantYaw in an arc and ease toward a target speed, braking for walls ahead. */
  drive(dt: number, wantYaw: number, target: number) {
    const delta = angleDelta(this.yaw, wantYaw);
    // a sharp turn: ease off and swing round in a tighter arc
    target *= lerp(1, 0.3, smoothstep(0.7, 2.4, Math.abs(delta)));
    const v = this.speed;
    const maxRate = lerp(2.3, 1.35, clamp((v - WALK) / (GALLOP - WALK), 0, 1)) * clamp(0.3 + v / 2, 0, 1);
    this.angVel = lerp(this.angVel, clamp(delta * 3.2, -maxRate, maxRate), damp(7, dt));
    this.yaw += this.angVel * dt;
    const acc = target > v ? (v < TROT ? 4.2 : 3.4) : target === 0 ? 9 : 5;
    this.speed = v + clamp(target - v, -acc * dt, acc * dt);
    // walls, fences and trunks ahead: rein in before running into them (ground slopes don't count)
    const fwd = _w.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    let free = Infinity;
    for (const hgt of [0.6, 1.35]) {
      const ray = new RAPIER.Ray({ x: this.pos.x, y: this.pos.y + hgt, z: this.pos.z }, { x: fwd.x, y: 0, z: fwd.z });
      const hit = world.castRayAndGetNormal(
        ray,
        1.4 + this.speed * 0.22,
        true,
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        undefined,
        undefined,
        isScenery,
      );
      if (hit && hit.normal.y < 0.55) free = Math.min(free, hit.timeOfImpact - 1.25);
    }
    if (free < Infinity) this.speed = Math.min(this.speed, Math.max(Math.max(0, free) * 4, this.speed - 28 * dt));
    // horses wade but won't swim: pull up short of deep water (turning away is still free)
    const look = 1.6 + Math.max(this.speed, this.balk ? 3 : 0) * 0.3; // once balked, stay put until turned away
    const deep = waterDepthAt(this.pos.x + fwd.x * look, this.pos.z + fwd.z * look);
    this.balk = deep > 1.45 && deep > waterDepthAt(this.pos.x, this.pos.z);
    if (this.balk) this.speed = Math.max(0, this.speed - 32 * dt);
  }
  /** Set by drive() while refusing deep water ahead. */
  balk = false;

  /** On its own: graze, wander a step now and then, come when whistled for. */
  roam(dt: number) {
    const p = game.player;
    const to = _v.set(p.position.x - this.pos.x, 0, p.position.z - this.pos.z);
    const d = to.length();
    let want = 0,
      wantYaw = this.yaw;
    if (this.state === 'come') {
      if (d < 3.4) {
        this.state = 'idle';
        if (Math.random() < 0.6) sfx.snort();
      } else {
        wantYaw = Math.atan2(to.x, to.z);
        want = d > 26 ? GALLOP : d > 11 ? TROT : clamp((d - 3) * 0.8, 1.1, WALK + 0.4);
        // stuck behind something: swing aside for a moment, or reappear close by out of sight
        if (this.dodgeT > 0) {
          this.dodgeT -= dt;
          wantYaw += 1.3;
        }
        if (want > 2 && this.gs < want * 0.25) this.stuckT += dt;
        else this.stuckT = Math.max(0, this.stuckT - dt);
        if (this.stuckT > 1.2 && this.dodgeT <= 0) this.dodgeT = 0.9;
        if (this.stuckT > 5) {
          this.stuckT = 0;
          this.arriveBehind(12);
        }
      }
    }
    if (this.treadmill !== null) {
      this.speed = this.treadmill;
      this.gs = this.treadmill;
      return;
    }
    this.drive(dt, wantYaw, want);
    this.vy = Math.max(-20, this.vy - 25 * dt);
    const desired = {
      x: Math.sin(this.yaw) * this.speed * dt,
      y: this.vy * dt,
      z: Math.cos(this.yaw) * this.speed * dt,
    };
    rideController.computeColliderMovement(
      this.probe,
      desired,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      isScenery,
    );
    const mv = rideController.computedMovement();
    if (rideController.computedGrounded() && this.vy < 0) this.vy = -1;
    const tr = this.rb.translation();
    const next = { x: tr.x + mv.x, y: tr.y + mv.y, z: tr.z + mv.z };
    const floor = heightAt(next.x, next.z);
    if (next.y < floor - 1.5) next.y = floor + 0.8;
    this.pos.set(next.x, next.y - 0.8, next.z);
    this.place();
  }

  /** Reappear dist metres behind the player (away from the camera's view) and run in. */
  arriveBehind(dist: number) {
    const p = game.player.position;
    const back = Math.atan2(-Math.sin(game.camYaw), -Math.cos(game.camYaw));
    for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3]) {
      for (const r of [dist, dist * 0.75, dist * 1.25]) {
        const a = back + da,
          x = p.x + Math.sin(a) * r,
          z = p.z + Math.cos(a) * r;
        const y = floorAt(x, p.y + 10, z, 25) ?? heightAt(x, z);
        if (y < -0.25 || Math.abs(y - p.y) > 7 || !roomAt(x, y, z)) continue;
        this.teleport(x, z, Math.atan2(p.x - x, p.z - z), y);
        return;
      }
    }
  }

  /** Gait, body, head and tail animation from the measured ground speed. */
  animate(dt: number) {
    const v = Math.max(this.gs, Math.abs(this.angVel) * 1.1);
    const moving = clamp(v / 0.35, 0, 1);
    this.t += dt;
    this.flat = Math.abs(heightAt(this.pos.x, this.pos.z) - this.pos.y) > 0.25; // on a floor or bridge

    // --- gait timing: stride length follows speed so planted hooves never slide ---
    const gW = smoothstep(10.2, 12.4, v);
    const tW = smoothstep(4.0, 5.6, v) * (1 - gW);
    const wW = 1 - tW - gW;
    const duty = wW * 0.62 + tW * 0.36 + gW * 0.26;
    const rMax = wW * 0.46 + tW * 0.58 + gW * 0.7;
    let T = wW * lerp(1.15, 0.8, clamp(v / WALK, 0, 1)) + tW * 0.5 + gW * 0.42;
    let R = (v * duty * T) / 2;
    if (R > rMax) {
      T *= rMax / R;
      R = rMax;
    }
    if (v > 0.02) this.phase = (this.phase + dt / T) % 1;
    if (ride.on) ride.gallop = gW;

    // idle: one hind leg cocked at rest after a while
    if (v >= 0.05 && this.stillT > 4) this.restLeg = this.restLeg === 3 ? 2 : 3; // next rest, the other hind
    this.stillT = v < 0.05 ? this.stillT + dt : 0;
    // shifting weight: after a long rest the cocked hind swaps over
    if (this.stillT > 22 && this.restK > 0.95 && Math.random() < dt * 0.05) {
      this.swapLeg = true;
      this.stillT = 1.5;
    }
    if (this.swapLeg && this.restK < 0.04) {
      this.swapLeg = false;
      this.restLeg = this.restLeg === 3 ? 2 : 3;
    }
    this.restK = lerp(this.restK, this.stillT > 4 && this.graze < 0.3 && !this.swapLeg ? 1 : 0, damp(2, dt));

    const lift = [wW * 0.13 + tW * 0.28 + gW * 0.34, wW * 0.1 + tW * 0.21 + gW * 0.27];
    const body = this.body;
    const foot: { z: number; y: number; pa: number }[] = [];
    let yF = Infinity,
      yH = Infinity,
      gF = 0,
      gH = 0;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i];
      const off = OFF.walk[i] * wW + OFF.trot[i] * tW + OFF.gallop[i] * gW;
      const ph = (((this.phase + off) % 1) + 1) % 1;
      let z: number, y: number, pa: number, planted: boolean;
      if (ph < duty) {
        const u = ph / duty;
        z = R * (1 - 2 * u);
        y = 0;
        pa = PA - smoothstep(0.7, 1, u) * 0.75 * moving; // heel peels off at the end of the stride
        planted = true;
      } else {
        const u = (ph - duty) / (1 - duty);
        z = -R + 2 * R * (u * u * (3 - 2 * u));
        // fronts fold sharply right after lift-off; hinds swing through flatter
        y = lift[L.front ? 0 : 1] * Math.sin(Math.PI * Math.pow(u, L.front ? 0.6 : 0.8)) * moving;
        pa = lerp(PA, lerp(L.front ? -1.15 : -0.75, PA, smoothstep(0.45, 0.95, u)), moving);
        planted = moving < 0.5;
      }
      // resting hind: toe tipped on the ground, hock slack
      if (i === this.restLeg && this.restK > 0.01) {
        y += 0.07 * this.restK;
        z += 0.07 * this.restK;
        pa = lerp(pa, -0.35, this.restK);
        if (this.restK > 0.5) planted = false;
      }
      const fz = L.nz + z;
      const g = this.ground(L.pivot.position.x, fz);
      foot.push({ z: fz, y: g + FET + y, pa });
      if (!L.planted && planted && moving > 0.5) this.hoofFall(L, fz, g, v);
      L.planted = planted;
      if (planted) {
        const dz = fz - L.pivot.position.z;
        const allowed = g + FET + Math.sqrt(Math.max(0, (L.L1 + L.L2) ** 2 - dz * dz));
        if (L.front) yF = Math.min(yF, allowed);
        else yH = Math.min(yH, allowed);
      }
      if (L.front) gF += g / 2;
      else gH += g / 2;
    }
    // a pair with no hoof down floats at its rest height (lifted a touch in the gallop's suspension)
    if (yF === Infinity) yF = gF + FET + 1.22 + gW * 0.04 + tW * 0.03;
    if (yH === Infinity) yH = gH + FET + 1.15 + gW * 0.04 + tW * 0.03;
    yF = Math.min(yF, gF + FET + 1.225);
    yH = Math.min(yH, gH + FET + 1.155);
    this.yF = lerp(this.yF, yF, damp(18, dt));
    this.yH = lerp(this.yH, yH, damp(18, dt));
    const breathe = Math.sin(this.t * 1.7) * 0.005 * (1 - moving);
    const pitchUp = Math.atan2(this.yF - 0.22 - (this.yH - 0.14), 1.08);
    body.position.set(0, (this.yF - 0.22 + this.yH - 0.14) / 2 + breathe, 0);
    body.rotation.x = -pitchUp;
    const lean = clamp(-this.angVel * v * 0.012, -0.16, 0.16);
    body.rotation.z =
      lean +
      wW * moving * 0.022 * Math.sin(this.phase * Math.PI * 2) -
      this.restK * 0.025 * (this.restLeg === 3 ? 1 : -1);
    body.updateMatrix();
    _m.copy(body.matrix).invert();

    // --- legs: two-bone IK to the fetlock in the body frame; knees fold forward, hocks back ---
    const phi = body.rotation.x;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i],
        f = foot[i];
      _v.set(L.pivot.position.x, f.y, f.z).applyMatrix4(_m);
      const tz = _v.z - L.pivot.position.z,
        ty = _v.y - L.pivot.position.y;
      const d = clamp(Math.hypot(tz, ty), 0.1, L.L1 + L.L2 - 1e-4);
      const a = Math.atan2(tz, -ty);
      const bnd = Math.acos(clamp((L.L1 * L.L1 + d * d - L.L2 * L.L2) / (2 * L.L1 * d), -1, 1));
      const up = a + (L.front ? bnd : -bnd);
      const jz = Math.sin(up) * L.L1,
        jy = -Math.cos(up) * L.L1;
      const low = Math.atan2(tz - jz, -(ty - jy));
      L.pivot.rotation.x = -up;
      L.lower.rotation.x = -(low - up);
      L.pastern.rotation.x = -(f.pa + phi - low);
    }

    // --- neck and head: nod with the stride, stretch out at the gallop, graze, watch the rider ---
    const nod =
      moving *
        (wW * 0.07 * Math.sin(this.phase * Math.PI * 4 + 0.5) + tW * 0.025 * Math.sin(this.phase * Math.PI * 4 + 1)) +
      gW * 0.12 * Math.sin(this.phase * Math.PI * 2 + 1.4);
    if (!ride.on && moving < 0.1 && this.state === 'idle') {
      if ((this.grazeT -= dt) < 0) {
        this.grazeT = this.graze > 0.5 ? 6 + Math.random() * 10 : 4 + Math.random() * 6;
        this.graze = this.graze > 0.5 ? 0 : 1.01;
      }
    } else if (this.graze > 0.5) this.graze = 0;
    const gz = (this.grazeK = lerp(this.grazeK, this.graze > 0.5 ? 1 : 0, damp(2.2, dt)));
    const p = game.player;
    let look = 0;
    if (!ride.on && gz < 0.3) {
      const toP = Math.atan2(p.position.x - this.pos.x, p.position.z - this.pos.z);
      const dd = this.pos.distanceTo(p.position);
      if (dd < 9) look = clamp(angleDelta(this.yaw, toP), -0.9, 0.9);
    }
    this.lookYaw = lerp(this.lookYaw, look, damp(2.5, dt));
    // standing about: now and then a snort and a shake of the head that ripples down the mane
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (moving < 0.1 && gz < 0.2 && (this.idleT -= dt) <= 0) {
      this.idleT = 7 + Math.random() * 10;
      this.shakeT = 0.9;
      if (this.pos.distanceToSquared(p.position) < 400) sfx.snort();
    }
    const shake = this.shakeT > 0 ? Math.sin((0.9 - this.shakeT) * 26) * Math.sin((Math.PI * this.shakeT) / 0.9) : 0;
    this.neck.rotation.x = lerp(
      this.neck.rotation.x,
      gz * 1.35 + gW * 0.34 + tW * 0.12 + nod + pitchUp * 0.6,
      damp(10, dt),
    );
    this.neck.rotation.y = this.lookYaw * 0.55 + shake * 0.08;
    this.head.rotation.x = lerp(
      this.head.rotation.x,
      HEAD_REST - gW * 0.28 - tW * 0.08 - gz * 0.35 + nod * 0.6 + Math.sin(this.t * 7) * 0.03 * gz,
      damp(10, dt),
    );
    this.head.rotation.z = this.lookYaw * 0.25 + shake * 0.35;

    // ears: pricked, flicking about at rest, laid back at the gallop
    for (let i = 0; i < 2; i++) {
      if ((this.earT[i] -= dt) < 0) {
        this.earT[i] = 1.5 + Math.random() * 4;
        this.earFlick[i] = 1;
      }
      this.earFlick[i] = Math.max(0, this.earFlick[i] - dt * 2.2);
      const e = this.ears[i],
        sd = i === 0 ? 1 : -1;
      // ears swivel toward the player when near (and one turns back to listen to a rider)
      let want = 0;
      if (ride.on) want = i === 0 ? (Math.sin(this.t * 0.4) > 0.2 ? 1.2 : 0.1) : 0.15;
      else {
        const dd = this.pos.distanceTo(p.position);
        if (dd < 14)
          want =
            clamp(
              angleDelta(this.yaw, Math.atan2(p.position.x - this.pos.x, p.position.z - this.pos.z)) -
                this.lookYaw * 0.8,
              -1.4,
              1.4,
            ) * (i === 0 ? 1 : 0.8);
      }
      this.earYaw[i] = lerp(this.earYaw[i], want, damp(5, dt));
      e.rotation.x = -1.0 + gW * 0.55 + this.earFlick[i] * 0.6 + Math.abs(this.earYaw[i]) * 0.15;
      e.rotation.y = this.earYaw[i];
      e.rotation.z = -sd * (0.18 + this.earFlick[i] * 0.5) + shake * 0.3;
    }

    // tail: hangs and swishes at rest, lifts and streams behind at speed
    if ((this.swishT -= dt) < 0) {
      this.swishT = 2 + Math.random() * 5;
      this.swish = 1;
    }
    this.swish = Math.max(0, this.swish - dt * 0.7);
    const sw = (this.swish * 0.5 + 0.06) * (1 - gW * 0.7);
    const tailBase = [0.55 + tW * 0.3 + gW * 0.55, -0.3 + tW * 0.1 + gW * 0.12, -0.2 + gW * 0.05, -0.1 + gW * 0.02];
    this.tail.forEach((s, i) => {
      s.rotation.x = lerp(
        s.rotation.x,
        tailBase[i] + Math.sin(this.phase * Math.PI * 2 - i * 0.9) * (0.05 + i * 0.04) * (gW + tW * 0.5),
        damp(8, dt),
      );
      s.rotation.z = Math.sin(this.t * 3.1 - i * 0.7) * sw * (0.6 + i * 0.35) + Math.sin(this.t * 13 - i) * 0.04 * gW;
    });
    // mane and tail: the world's wind (and its gusts) pushes the hair downwind, the run streams it back and makes it flutter
    const wd = worldWind.dir,
      gst = worldWind.strength * (0.35 + gustAt(this.pos.x, this.pos.z) * 1.2);
    const windSide = (wd.x * Math.cos(this.yaw) - wd.y * Math.sin(this.yaw)) * gst;
    this.mane.rotation.z =
      Math.sin(this.t * 11) * 0.05 * (tW + gW) -
      gW * 0.12 +
      shake * 0.25 +
      Math.sin(this.t * 2.3) * 0.02 * gst -
      windSide * 0.05;
    const fx = Math.sin(this.yaw),
      fz = Math.cos(this.yaw),
      flow = v * 0.011,
      flut = 0.012 + v * 0.0028 + gst * 0.02;
    hairU.uPush.value.set(wd.x * gst * 0.075 - fx * flow, v * 0.003, wd.y * gst * 0.075 - fz * flow);
    hairU.uFlut.value.set(fz * flut + wd.x * gst * 0.02, 0.004 * moving, -fx * flut + wd.y * gst * 0.02);
    hairU.uT.value = this.t;
  }
  grazeK = 0;

  private hoofFall(L: Leg, fz: number, g: number, v: number) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      x = L.pivot.position.x,
      z = fz + 0.07;
    const at = _w.set(this.pos.x + s * z + c * x, this.pos.y + g, this.pos.z + c * z - s * x);
    const dist = at.distanceTo(game.player.position);
    const k = ride.on ? 1 : clamp(1 - dist / 32, 0, 1);
    if (ride.on || dist < 20) emitStep(at, 0.45 + 0.55 * clamp(v / 12, 0, 1), 'horse');
    if (v > 9 && !L.front) fx.dust(at, v > 12 ? 2 : 1);
    else if (v > 6 && Math.random() < 0.25) fx.dust(at, 1);
  }
}

const _q = new THREE.Quaternion(),
  _up = new THREE.Vector3(0, 1, 0);
export let horse: Horse | null = null;

export function buildHorse() {
  horse = new Horse(HOME.x, HOME.z);
  horse.teleport(HOME.x, HOME.z, HOME.yaw);
  return horse;
}

export const isMounted = () => ride.on;

// ---------- Mounting, dismounting, the whistle ----------
let trans: { kind: 'on' | 'off'; t: number; dur: number; from: THREE.Vector3; yaw0: number } | null = null;
let tipShown = false;

function mount() {
  const h = horse,
    p = game.player;
  if (!h || ride.on || trans || !p.alive || p.attacking || game.mode !== 'play') return;
  trans = { kind: 'on', t: 0, dur: 0.75, from: p.model.root.position.clone(), yaw0: p.yaw };
  h.solid.setEnabled(false);
  h.state = 'idle';
  h.graze = 0;
  h.speed = h.angVel = 0;
  p.teleport(h.pos.x, h.pos.z, h.yaw, h.pos.y + 0.02);
  // a capsule as wide as the horse: centre height stays the same (0.15 + 0.7 = 0.5 + 0.35)
  p.collider.setHalfHeight(0.15);
  p.collider.setRadius(0.7);
  ride.on = true;
  ride.wantOff = false;
  xray(false);
  if (Math.random() < 0.5) sfx.snort();
}

/** Step off on the near (left) side if there's room, else the right, behind or in front. */
function dismount(away?: THREE.Vector3) {
  const h = horse,
    p = game.player;
  if (!h || !ride.on) return;
  const left = new THREE.Vector3(Math.cos(h.yaw), 0, -Math.sin(h.yaw));
  const fwd = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
  const cands = [
    left.clone().multiplyScalar(1.3),
    left.clone().multiplyScalar(-1.3),
    fwd.clone().multiplyScalar(-2.4),
    fwd.clone().multiplyScalar(2.3),
  ];
  if (away) cands.unshift(away.clone().setY(0).normalize().multiplyScalar(1.5));
  let spot: THREE.Vector3 | null = null;
  for (const c of cands) {
    const x = h.pos.x + c.x,
      z = h.pos.z + c.z;
    const y = floorAt(x, h.pos.y + 1.6, z) ?? heightAt(x, z);
    if (Math.abs(y - h.pos.y) > 0.8 || !roomAt(x, y, z, p.collider)) continue;
    spot = new THREE.Vector3(x, y, z);
    break;
  }
  if (!spot) {
    if (!away && p.alive) {
      ui.toast('No room to dismount here');
      ride.wantOff = false;
      return;
    }
    spot = h.pos.clone().addScaledVector(away ?? left, 1.3);
    spot.y = h.pos.y;
  }
  const from = p.model.root.position.clone();
  ride.on = false;
  ride.wantOff = false;
  ride.gallop = 0;
  p.collider.setHalfHeight(0.5);
  p.collider.setRadius(0.35);
  p.teleport(spot.x, spot.z, h.yaw, spot.y + 0.02);
  h.speed = Math.min(h.speed, 2);
  h.solid.setEnabled(true);
  trans = { kind: 'off', t: 0, dur: away ? 0.35 : 0.5, from, yaw0: h.yaw };
  xray(true);
}

/** The see-through-walls silhouette would outline the legs through the horse's own body: off while riding. */
function xray(on: boolean) {
  game.player.model.root.traverse((o) => {
    if (o.userData.xray) o.visible = on;
  });
}

/** Thrown from the saddle by a heavy blow (away: direction to fall toward). */
export function knockOff(away: THREE.Vector3) {
  dismount(away);
  if (horse) {
    horse.speed = 0;
    sfx.neigh();
  }
}

function whistle() {
  const h = horse,
    p = game.player;
  if (!h) return;
  sfx.whistle();
  ui.toast(`You whistle for ${HORSE_NAME}`);
  const d = h.pos.distanceTo(p.position);
  if (d > 70) h.arriveBehind(25);
  if (h.pos.distanceTo(p.position) > 4) {
    h.state = 'come';
    h.stuckT = 0;
    h.graze = 0;
  }
  if (d < 45) setTimeout(() => sfx.neigh(), 450);
}

// ---------- Steering while ridden (called from the player's update) ----------
let balkT = 0;
export function rideSteer(dt: number, wish: THREE.Vector3, run: boolean, p: { yaw: number; vel: THREE.Vector3 }) {
  const h = horse;
  if (!h) return 0;
  const control = ride.on && !trans && game.mode === 'play' && !ride.wantOff;
  let wantYaw = h.yaw,
    target = 0;
  if (control && wish.lengthSq() > 0) {
    wantYaw = Math.atan2(wish.x, wish.z);
    target = run ? GALLOP : input.isDown('KeyC') || Math.hypot(input.moveAxis.x, input.moveAxis.y) < 0.6 ? WALK : TROT;
  }
  h.drive(dt, wantYaw, target);
  if (h.balk && target > 0 && (balkT -= dt) <= 0) {
    balkT = 4;
    sfx.whinny();
    ui.toast(`${HORSE_NAME} won't go any deeper`);
  }
  p.yaw = h.yaw;
  p.vel.set(Math.sin(h.yaw) * h.speed, 0, Math.cos(h.yaw) * h.speed);
  return 0;
}

// ---------- The rider: seat, upper body, mounted sword cut ----------
const RIDE_POSE: Pose = {
  sx: -0.42,
  sy: 0.18,
  sz: -0.24,
  el: -1.3,
  wr: 0.5,
  wt: 0,
  lx: -0.62,
  ly: -0.3,
  lz: 0.1,
  lel: -1.0,
  ty: 0.05,
  tp: 0.1,
  tr: 0,
  hy: 0,
  crouch: 0,
  stance: 0,
};
let slash: { t: number; hit: boolean; left: boolean; whoosh: boolean } | null = null;
const SLASH_DUR = 0.52;
const trail = new SwordTrail();
let trailLive = 0;

/** Upper-body pose for the rider this frame: reins in the left hand, sword carried, leaning into the gallop. */
export function riderAction(): Pose {
  const g = ride.gallop;
  const base: Pose = {
    ...RIDE_POSE,
    tp: RIDE_POSE.tp + g * 0.32 + ride.bounce,
    lx: RIDE_POSE.lx - g * 0.15,
    lel: RIDE_POSE.lel + g * 0.2,
    sx: RIDE_POSE.sx - g * 0.12,
  };
  if (!slash) return base;
  const u = slash.t / SLASH_DUR;
  const cut = samplePose(SWINGS[slash.left ? 'slashL' : 'slashR'], u, base);
  const w = u > 0.78 ? (1 - u) / 0.22 : 1;
  const out = { ...base };
  for (const k of Object.keys(out) as (keyof Pose)[]) out[k] = lerp(base[k], cut[k], w);
  out.crouch = 0;
  out.stance = 0;
  out.hy = 0;
  return out;
}

function updateSlash(dt: number) {
  const h = horse!,
    p = game.player;
  const can = ride.on && !trans && ride.k >= 1 && game.mode === 'play' && p.alive;
  if (can && !slash && (input.pressed('Mouse0') || input.pressed('KeyF'))) {
    // cut toward the side the nearest foe is on (backhand across to the left)
    let left = false,
      best = 7;
    for (const e of game.enemies) {
      if (!e.canBeHit()) continue;
      const dx = e.position.x - h.pos.x,
        dz = e.position.z - h.pos.z,
        d = Math.hypot(dx, dz);
      if (d < best) {
        best = d;
        left = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw) > 0;
      }
    }
    slash = { t: 0, hit: false, left, whoosh: false };
  }
  let active = false;
  if (slash) {
    slash.t += dt;
    const u = slash.t / SLASH_DUR;
    if (!slash.whoosh && u > 0.26) {
      slash.whoosh = true;
      sfx.swoosh(1.05);
    }
    if (!slash.hit && u >= 0.42) {
      slash.hit = true;
      const fast = h.gs > 9;
      const hits = playerStrike(
        h.pos,
        h.yaw + (slash.left ? 0.75 : -0.75),
        { damage: Math.round(15 + h.gs * 0.9), reach: 3.4, arc: 1.15, knock: 6 + h.gs * 0.4, heavy: fast },
        p.mult,
      );
      if (hits) sfx.hit(fast);
    }
    active = u > 0.2 && u < 0.62;
    if (u >= 1 || !ride.on) slash = null;
  }
  if (ride.k > 0 || slash) trailLive = 0.3;
  if ((trailLive -= dt) <= 0) return;
  p.model.root.updateMatrixWorld(true);
  trail.update(dt, p.model.bladeBase.getWorldPosition(_v), p.model.bladeTip.getWorldPosition(_w), active);
}

let riderY = 0,
  seatPrevY = 0,
  seatVy = 0;
function placeRider(dt: number) {
  const h = horse!,
    p = game.player,
    root = p.model.root;
  h.root.updateMatrixWorld(true);
  const seat = h.seat.getWorldPosition(new THREE.Vector3());
  // the rider rides the saddle's motion with a little give; the torso answers its bumps
  seatVy = lerp(seatVy, (seat.y - seatPrevY) / Math.max(dt, 1e-4), damp(20, dt));
  if (Math.abs(seat.y - seatPrevY) > 1) {
    seatVy = 0;
    riderY = seat.y;
  }
  seatPrevY = seat.y;
  riderY = lerp(riderY, seat.y, damp(28, dt));
  riderY = clamp(riderY, seat.y - 0.04, seat.y + 0.04);
  ride.bounce = clamp(-seatVy * 0.035, -0.1, 0.1);
  seat.y = riderY + ride.gallop * 0.05; // up off the seat at the gallop
  root.rotation.order = 'YXZ';
  if (trans) {
    trans.t += dt;
    const e = clamp(trans.t / trans.dur, 0, 1),
      s = e * e * (3 - 2 * e);
    if (trans.kind === 'on') {
      root.position.lerpVectors(trans.from, seat, s);
      root.position.y += Math.sin(Math.PI * e) * 0.45;
      root.rotation.set(0, trans.yaw0 + angleDelta(trans.yaw0, h.yaw) * s, 0);
      ride.k = smoothstep(0.25, 0.9, e);
    } else {
      root.position.lerpVectors(trans.from, p.position, s);
      root.position.y += Math.sin(Math.PI * e) * 0.25;
      ride.k = 1 - smoothstep(0.05, 0.75, e);
    }
    if (e >= 1) {
      if (trans.kind === 'on' && !tipShown) {
        tipShown = true;
        ui.toast(`Shift: gallop · C: walk · E: dismount · G: whistle for ${HORSE_NAME}`);
      }
      if (trans.kind === 'off') {
        root.rotation.set(0, p.yaw, 0);
        ride.k = 0;
      }
      trans = null;
    }
    if (trans?.kind !== 'on') return;
  }
  if (!ride.on) return;
  if (!trans) {
    ride.k = 1;
    root.position.copy(seat);
    root.rotation.set(h.body.rotation.x * 0.45, h.yaw, h.body.rotation.z * 0.7);
  }
}

/** Stirrups under the rider's feet (or hanging free), reins from the bit to the hand (or the pommel). */
function updateTack() {
  const h = horse!,
    p = game.player;
  const k = ride.k;
  if (k > 0) p.model.root.updateMatrixWorld(true);
  h.root.updateMatrixWorld(true);
  const feet = [p.model.rig.footL, p.model.rig.footR];
  for (let i = 0; i < 2; i++) {
    const s = h.stirrups[i];
    const rest = h.body.localToWorld(_v.copy(s.rest));
    if (k > 0) {
      const ball = feet[i].localToWorld(_w.set(0, -0.06, 0.05));
      rest.lerp(ball.add(new THREE.Vector3(0, 0.055, 0)), k); // tread under the ball of the foot
    }
    s.g.position.copy(h.body.worldToLocal(rest.clone()));
    const top = rest.clone().add(new THREE.Vector3(0, 0.0, 0));
    s.strap.set(h.body.localToWorld(s.anchor.clone()), top, 0);
  }
  const hand = p.model.rig.handL.localToWorld(new THREE.Vector3(0, -0.06, 0.04));
  const pom = h.pommel.getWorldPosition(new THREE.Vector3());
  const end = pom.lerp(hand, k);
  for (let i = 0; i < 2; i++) h.reins[i].set(h.bits[i].getWorldPosition(new THREE.Vector3()), end, lerp(0.16, 0.07, k));
}

export function updateHorse(dt: number) {
  const h = horse;
  if (!h) return;
  const p = game.player;
  if (game.mode === 'play' && p.alive && !ride.on && !trans && input.pressed('KeyG')) whistle();
  if (ride.on && !trans && game.mode === 'play' && input.pressed('KeyE')) {
    if (h.gs > 3.5) {
      ride.wantOff = true;
    } else dismount();
  }
  if (ride.wantOff && h.gs < 1.2) dismount();
  if (ride.on && !p.alive) dismount(new THREE.Vector3(Math.cos(h.yaw), 0, -Math.sin(h.yaw)));

  if (ride.on) {
    h.pos.copy(p.position);
    h.place();
  } else h.roam(dt);

  // measured ground speed (teleports don't count)
  const moved = Math.hypot(h.pos.x - h.prev.x, h.pos.z - h.prev.z);
  if (h.treadmill === null) h.gs = lerp(h.gs, moved > 4 ? h.gs : moved / Math.max(dt, 1e-4), damp(12, dt));
  h.prev.copy(h.pos);
  // blocked: don't keep galloping on the spot
  if (h.treadmill === null) h.speed = Math.min(h.speed, h.gs + 2.5);

  // far away and nobody riding: stop drawing it
  const far = !ride.on && h.pos.distanceToSquared(p.position) > 160 * 160;
  if (far === h.shown) {
    h.shown = !far;
    if (far) h.root.removeFromParent();
    else scene.add(h.root);
    for (const s of [...h.reins, ...h.stirrups.map((x) => x.strap)]) s.mesh.visible = !far;
  }
  h.it.pos.copy(h.pos);
  h.it.enabled = !ride.on && !trans && h.gs < 1.5;
  if (far) return;
  h.animate(dt);
  placeRider(dt);
  updateTack();
  updateSlash(dt);
}

// ---------- Save / debug ----------
export function horseSave() {
  return horse ? { x: horse.pos.x, z: horse.pos.z, yaw: horse.yaw } : undefined;
}
export function horseLoad(s: { x: number; z: number; yaw: number }) {
  const h = horse;
  if (!h) return;
  let { x, z } = s;
  const p = game.player.position;
  // saved while riding: stand beside the rider instead of on top of them
  if (Math.hypot(x - p.x, z - p.z) < 2) {
    x = p.x + Math.cos(s.yaw) * 2.2;
    z = p.z - Math.sin(s.yaw) * 2.2;
  }
  h.teleport(x, z, s.yaw);
}

/** Debug handle for window.game.horse. */
export const horseDebug = {
  get h() {
    return horse;
  },
  get state() {
    return horse
      ? {
          x: horse.pos.x,
          z: horse.pos.z,
          yaw: horse.yaw,
          gs: horse.gs,
          speed: horse.speed,
          mounted: ride.on,
          k: ride.k,
          trans: trans?.kind ?? null,
        }
      : null;
  },
  mount,
  dismount: () => dismount(),
  whistle,
  /** Run the gait in place at speed v (null to stop) for close-up animation checks. */
  treadmill(v: number | null) {
    if (horse) {
      horse.treadmill = v;
      if (v === null) horse.gs = horse.speed = 0;
    }
  },
  teleport(x: number, z: number, yaw?: number) {
    horse?.teleport(x, z, yaw);
  },
};
