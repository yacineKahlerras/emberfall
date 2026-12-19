import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { batch, hdr } from '../../core/batch';
import { scene, timeUniform } from '../../core/engine';
import { staticBox, staticCylinder, camIgnore } from '../../core/physics';
import { cullable } from '../../core/cull';
import { range, rng, pick } from '../../core/math';
import { heightAt } from '../layout';

// Shared palette (matches the town: warm timber, worn plaster, grey-brown stone).
export const WOOD = 0x7a5636,
  WOOD_D = 0x4a3426,
  WOOD_L = 0x9a7048,
  BARK = 0x5e4130,
  IRON = 0x2e2e33;
export const STONE = 0x8d867b,
  STONE_D = 0x6f695f,
  HAY = 0xd8bc62,
  HAY_D = 0xb89a48,
  ROPE = 0x8a6a3a,
  BONE = 0xe6dcc0;
export const LOGS = [0x6b4a32, 0x5e4130, 0x735038, 0x67462e, 0x5a3d2b];

export const UP = new THREE.Vector3(0, 1, 0);
export const qY = (r: number) => new THREE.Quaternion().setFromAxisAngle(UP, r);
export const gy = (x: number, z: number) => heightAt(x, z);
/** Lowest terrain under a footprint (so a base never floats on a slope). */
export function minY(x: number, z: number, r: number) {
  let m = heightAt(x, z);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m = Math.min(m, heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r));
  }
  return m;
}

/** Local frame: local +Z is the facing direction (yaw = atan2(dx, dz), like three's rotation.y). */
export function local(x: number, z: number, rot: number) {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  return (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
}
/** Yaw that makes local +Z face from (x,z) toward (tx,tz). */
export const faceTo = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
/** Yaw that lays a box's local X along the segment a -> b. */
export const alongX = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bz - az), bx - ax);

/** A collider that stops walking but lets the camera pass (small props). */
export function propBox(
  x: number,
  y: number,
  z: number,
  hx: number,
  hy: number,
  hz: number,
  rot: THREE.Quaternion | number = 0,
) {
  const c = staticBox(x, y, z, hx, hy, hz, typeof rot === 'number' ? qY(rot) : rot);
  camIgnore.add(c.handle);
  return c;
}
export function propCyl(x: number, y: number, z: number, hh: number, r: number) {
  const c = staticCylinder(x, y, z, hh, r);
  camIgnore.add(c.handle);
  return c;
}

/** A cylinder (rope, pole, log) from a to b. */
export function line(
  a: THREE.Vector3,
  b: THREE.Vector3,
  r: number,
  color: THREE.ColorRepresentation,
  seg = 5,
  rEnd = r,
) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(rEnd, r, len, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  batch.add(g, color, a.clone().add(b).multiplyScalar(0.5));
}
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------- Small props ----------
const barrelGeo = new THREE.LatheGeometry(
  [
    new THREE.Vector2(0, -0.5),
    new THREE.Vector2(0.35, -0.5),
    new THREE.Vector2(0.41, -0.22),
    new THREE.Vector2(0.43, 0),
    new THREE.Vector2(0.41, 0.22),
    new THREE.Vector2(0.35, 0.5),
    new THREE.Vector2(0, 0.5),
  ],
  10,
);
export function barrel(x: number, z: number, s = 1, y0?: number, collide = true) {
  const y = (y0 ?? gy(x, z) - 0.03) + 0.5 * s;
  const ry = rng() * 6;
  batch.add(barrelGeo, pick([0x7a5233, 0x6e4a2e, 0x84593a]), { x, y, z }, [0, ry, 0], { x: s, y: s, z: s });
  for (const hy of [-0.3, 0.3]) batch.cyl(0.405 * s, 0.405 * s, 0.07 * s, 10, IRON, x, y + hy * s, z);
  batch.cyl(0.33 * s, 0.33 * s, 0.03 * s, 10, 0x8a6442, x, y + 0.5 * s, z);
  if (collide) propCyl(x, y, z, 0.5 * s, 0.42 * s);
}

export function crate(
  x: number,
  z: number,
  rot: number,
  s = 0.8,
  y0?: number,
  collide = true,
  color = pick([0xa07a48, 0x9a7044, 0x8a6038, 0xb08450]),
) {
  const y = (y0 ?? gy(x, z) - 0.02) + s / 2;
  batch.box(s, s, s, color, x, y, z, rot);
  const dark = new THREE.Color(color).multiplyScalar(0.62);
  for (const hy of [-0.42, 0.42]) batch.box(s + 0.03, s * 0.12, s + 0.03, dark, x, y + hy * s, z, rot);
  // diagonal brace on two faces
  const P = local(x, z, rot);
  for (const side of [1, -1]) {
    const [px, pz] = P(0, side * (s / 2 + 0.012));
    batch.add(new THREE.BoxGeometry(s * 1.2, s * 0.1, 0.02), dark, { x: px, y, z: pz }, [0, rot, side * 0.78]);
  }
  if (collide) propBox(x, y, z, s / 2, s / 2, s / 2, rot);
  return y + s / 2;
}

export function sack(x: number, z: number, rot: number, s = 1, y0?: number) {
  const y = (y0 ?? gy(x, z)) + 0.3 * s;
  batch.add(
    new THREE.IcosahedronGeometry(0.34, 1),
    pick([0xc8b08a, 0xbca37c, 0xd2bc94]),
    { x, y, z },
    [range(-0.15, 0.15), rot, range(-0.15, 0.15)],
    { x: s, y: s * 0.95, z: s * 0.85 },
  );
  batch.cyl(0.08 * s, 0.12 * s, 0.14 * s, 6, 0xb09a74, x, y + 0.33 * s, z);
  batch.cyl(0.09 * s, 0.09 * s, 0.04 * s, 6, ROPE, x, y + 0.28 * s, z);
}

export function hayBale(x: number, z: number, rot: number, y0?: number, collide = true) {
  const y = (y0 ?? gy(x, z) - 0.03) + 0.38;
  batch.box(1.25, 0.76, 0.8, pick([HAY, 0xd2b45a, 0xdcc26c]), x, y, z, rot);
  const P = local(x, z, rot);
  for (const lx of [-0.32, 0.32]) {
    const [px, pz] = P(lx, 0);
    batch.box(0.05, 0.78, 0.82, ROPE, px, y, pz, rot);
  }
  // loose straws on top
  for (let i = 0; i < 3; i++) {
    const [px, pz] = P(range(-0.5, 0.5), range(-0.3, 0.3));
    batch.add(new THREE.BoxGeometry(0.4, 0.02, 0.03), HAY_D, { x: px, y: y + 0.39, z: pz }, [0, rng() * 6, 0]);
  }
  if (collide) propBox(x, y, z, 0.63, 0.38, 0.4, rot);
  return y + 0.38;
}

export function roundBale(x: number, z: number, rot: number) {
  const y = gy(x, z) + 0.68;
  const g = new THREE.CylinderGeometry(0.72, 0.72, 1.2, 12).rotateZ(Math.PI / 2);
  batch.add(g, HAY, { x, y, z }, [0, rot, 0]);
  const P = local(x, z, rot);
  for (const lx of [-0.61, 0.61]) {
    const [px, pz] = P(lx, 0);
    batch.add(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 12).rotateZ(Math.PI / 2), HAY_D, { x: px, y, z: pz }, [
      0,
      rot,
      0,
    ]);
  }
  propBox(x, y, z, 0.62, 0.68, 0.7, rot);
}

/** Two-wheeled farm cart. Shafts point along local +Z and rest on the ground. */
export function cart(x: number, z: number, rot: number, load: 'hay' | 'produce' | 'barrels' | 'none') {
  const y = gy(x, z);
  const P = local(x, z, rot);
  const box = (
    w: number,
    h: number,
    d: number,
    c: THREE.ColorRepresentation,
    lx: number,
    ly: number,
    lz: number,
    tilt = 0,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.add(new THREE.BoxGeometry(w, h, d), c, { x: px, y: y + ly, z: pz }, [tilt, rot, 0]);
  };
  box(1.5, 0.12, 2.4, WOOD, 0, 0.95, 0);
  for (const sx of [-1, 1]) box(0.08, 0.45, 2.4, WOOD_L, sx * 0.72, 1.22, 0);
  for (const sz of [-1, 1]) box(1.5, 0.45, 0.08, WOOD_L, 0, 1.22, sz * 1.18);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    box(0.1, 0.6, 0.1, WOOD_D, sx * 0.72, 1.18, sz * 1.18);
  box(1.9, 0.1, 0.1, WOOD_D, 0, 0.6, -0.2); // axle
  for (const sx of [-1, 1]) {
    const [wx, wz] = P(sx * 0.88, -0.2);
    batch.add(
      new THREE.CylinderGeometry(0.6, 0.6, 0.1, 14).rotateZ(Math.PI / 2),
      0x5a3d2b,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.64, 0.64, 0.06, 14).rotateZ(Math.PI / 2),
      IRON,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.14, 0.14, 0.2, 8).rotateZ(Math.PI / 2),
      WOOD_D,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    const [sx2, sz2] = P(sx * 0.95, -0.2);
    for (let k = 0; k < 4; k++)
      batch.add(new THREE.BoxGeometry(0.05, 1.12, 0.07), WOOD_L, { x: sx2, y: y + 0.6, z: sz2 }, [
        (k * Math.PI) / 4,
        rot,
        0,
      ]);
  }
  // shafts slope down to the ground in front
  const tilt = Math.atan2(0.82, 2.1);
  for (const sx of [-0.5, 0.5]) box(0.09, 0.09, 2.3, WOOD_D, sx, 0.56, 2.2, tilt);
  if (load === 'hay') {
    box(1.35, 0.55, 2.25, HAY, 0, 1.35, 0);
    const [hx, hz] = P(0.1, 0.1);
    batch.add(new THREE.IcosahedronGeometry(0.8, 1), HAY_D, { x: hx, y: y + 1.65, z: hz }, [0, rot, 0], {
      x: 0.85,
      y: 0.45,
      z: 1.3,
    });
  } else if (load === 'produce') {
    for (const [lx, lz] of [
      [-0.35, -0.6],
      [0.35, -0.6],
      [-0.35, 0.5],
      [0.3, 0.45],
    ]) {
      const [px, pz] = P(lx, lz);
      const top = crate(px, pz, rot + range(-0.15, 0.15), 0.6, y + 1.0, false);
      const c = pick([0xd9534f, 0x8bc34a, 0xf0ad4e, 0x7a3a8a]);
      for (let i = 0; i < 5; i++)
        batch.add(new THREE.IcosahedronGeometry(0.1, 0), c, {
          x: px + range(-0.18, 0.18),
          y: top + 0.04,
          z: pz + range(-0.18, 0.18),
        });
    }
  } else if (load === 'barrels') {
    for (const lz of [-0.6, 0.5]) {
      const [px, pz] = P(0, lz);
      barrel(px, pz, 0.85, y + 1.0, false);
    }
  }
  const [cx, cz] = P(0, 0.4);
  propBox(cx, y + 0.8, cz, 0.85, 0.8, 1.6, rot);
}

export function woodpile(x: number, z: number, rot: number, n = 4) {
  const y = gy(x, z);
  const P = local(x, z, rot);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < n - row; i++) {
      const [px, pz] = P(0, (i - (n - row - 1) / 2) * 0.27);
      batch.add(
        new THREE.CylinderGeometry(0.13, 0.13, 1.4, 6).rotateZ(Math.PI / 2),
        pick(LOGS),
        { x: px, y: y + 0.13 + row * 0.23, z: pz },
        [rng() * 0.2, rot, 0],
      );
      const [ex, ez] = P(0.7, (i - (n - row - 1) / 2) * 0.27);
      batch.add(
        new THREE.CylinderGeometry(0.11, 0.11, 0.02, 6).rotateZ(Math.PI / 2),
        0xc49a6a,
        { x: ex, y: y + 0.13 + row * 0.23, z: ez },
        [0, rot, 0],
      );
    }
  }
  propBox(x, y + 0.35, z, 0.7, 0.35, n * 0.14, rot);
}

/** Log lying on the ground along local X (a seat). */
export function seatLog(x: number, z: number, rot: number, len = 2, r = 0.24) {
  const y = gy(x, z) + r * 0.85;
  batch.add(new THREE.CylinderGeometry(r, r * 1.05, len, 8).rotateZ(Math.PI / 2), pick(LOGS), { x, y, z }, [0, rot, 0]);
  const P = local(x, z, rot);
  for (const sx of [-1, 1]) {
    const [ex, ez] = P((sx * len) / 2, 0);
    batch.add(
      new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.02, 8).rotateZ(Math.PI / 2),
      0xc49a6a,
      { x: ex, y, z: ez },
      [0, rot, 0],
    );
  }
  propBox(x, y, z, len / 2, r, r, rot);
}

/** Rubble: a cluster of broken stones. */
export function rubble(b: typeof batch, x: number, z: number, r: number, n: number, colors: number[]) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2,
      d = Math.sqrt(rng()) * r;
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    const s = range(0.18, 0.5) * (1 - d / (r * 1.6));
    b.add(
      new THREE.DodecahedronGeometry(s, 0),
      pick(colors),
      { x: px, y: gy(px, pz) + s * 0.35, z: pz },
      [rng() * 3, rng() * 3, rng() * 3],
      { x: 1, y: range(0.6, 1), z: 1 },
    );
  }
}

// ---------- Hanging cloth banners that ripple in the wind ----------
let bannerMat: THREE.MeshStandardMaterial | null = null;
function bannerMaterial() {
  if (bannerMat) return bannerMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeUniform;
    sh.vertexShader =
      'uniform float uTime;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float hang = -position.y;               // 0 at the crossbar
       float seed = modelMatrix[3].x * 0.7 + modelMatrix[3].z * 0.3;
       float w = sin(hang * 1.8 + position.x * 1.3 - uTime * 2.6 + seed) * 0.5 + sin(hang * 3.1 - uTime * 4.1 + seed) * 0.2;
       transformed.z += w * 0.16 * hang;
       transformed.x += sin(uTime * 1.3 + seed) * 0.05 * hang;`,
      );
  };
  m.customProgramCacheKey = () => 'frontier-banner';
  bannerMat = m;
  return m;
}
const tint = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

/** Tattered banner hanging from a T-pole. Emblem: a bone-white skull over crossed bones. */
export function banner(
  x: number,
  z: number,
  rot: number,
  color: number,
  poleH: number,
  w: number,
  h: number,
  emblem: 'skull' | 'none' = 'skull',
  y0?: number,
) {
  const y = y0 ?? gy(x, z);
  const P = local(x, z, rot);
  line(V(x, y - 0.3, z), V(x, y + poleH + 0.3, z), 0.08, WOOD_D, 6, 0.06);
  const [bx0, bz0] = P(-0.15, 0.08),
    [bx1, bz1] = P(w + 0.25, 0.08);
  line(V(bx0, y + poleH, bz0), V(bx1, y + poleH, bz1), 0.045, WOOD_D, 5);
  const cloth = new THREE.PlaneGeometry(w, h, 6, 9).translate(w / 2, -h / 2, 0);
  const p = cloth.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    // ragged hem: the bottom row is torn to uneven lengths
    if (p.getY(i) < -h * 0.99)
      p.setY(i, -h + rng() * h * 0.28 + (Math.abs(p.getX(i) - w / 2) < w * 0.2 ? h * 0.15 : 0));
  }
  const parts = [tint(cloth, color)];
  if (emblem === 'skull') {
    const cx = w / 2,
      cy = -h * 0.42,
      s = w * 0.22;
    for (const a of [0.75, -0.75])
      parts.push(tint(new THREE.PlaneGeometry(s * 2.6, s * 0.28).rotateZ(a).translate(cx, cy - s * 0.2, 0.01), BONE));
    parts.push(tint(new THREE.CircleGeometry(s, 12).translate(cx, cy, 0.02), BONE));
    parts.push(tint(new THREE.PlaneGeometry(s * 1.1, s * 0.7).translate(cx, cy - s * 0.8, 0.02), BONE));
    for (const ex of [-0.38, 0.38])
      parts.push(tint(new THREE.CircleGeometry(s * 0.28, 8).translate(cx + ex * s, cy - s * 0.1, 0.03), 0x1a1210));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts.map((g) => g.toNonIndexed())), bannerMaterial());
  const [mx, mz] = P(0.05, 0.12);
  mesh.position.set(mx, y + poleH - 0.04, mz);
  mesh.rotation.y = rot;
  mesh.castShadow = true;
  scene.add(mesh);
  cullable(mesh, 120);
  propCyl(x, y + poleH / 2, z, poleH / 2, 0.12);
}

// ---------- Ghostly green flames (the Old Watch) ----------
type GFlame = { mesh: THREE.Object3D; light: THREE.PointLight | null; seed: number; base: number };
const gflames: GFlame[] = [];
let gOuter: THREE.MeshBasicMaterial | null = null,
  gInner: THREE.MeshBasicMaterial | null = null;
export function greenFlame(x: number, y: number, z: number, withLight: boolean, size = 1) {
  gOuter ??= new THREE.MeshBasicMaterial({ color: hdr(0x46e07a, 3.2), toneMapped: false });
  gInner ??= new THREE.MeshBasicMaterial({ color: hdr(0xc8ffd8, 4.5), toneMapped: false });
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.17 * size, 0.6 * size, 6), gOuter);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.34 * size, 6), gInner);
  outer.position.y = 0.3 * size;
  inner.position.y = 0.18 * size;
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.08 * size, 0.32 * size, 5), gOuter);
    const a = (i / 3) * Math.PI * 2;
    t.position.set(Math.cos(a) * 0.12 * size, 0.16 * size, Math.sin(a) * 0.12 * size);
    g.add(t);
  }
  g.add(outer, inner);
  g.position.set(x, y, z);
  scene.add(g);
  cullable(g, 95);
  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight(0x5cff8e, 0, 15 * size, 1.6);
    light.position.set(x, y + 0.6, z);
    scene.add(light);
  }
  gflames.push({ mesh: g, light, seed: rng() * 100, base: 9 * size });
}

/** Iron brazier on three legs, coals glowing in the bowl. Returns the y of the coals. */
export function brazier(x: number, z: number, h = 1.1, y0?: number) {
  const y = y0 ?? gy(x, z);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    line(
      V(x + Math.cos(a) * 0.45, y - 0.05, z + Math.sin(a) * 0.45),
      V(x + Math.cos(a) * 0.2, y + h - 0.2, z + Math.sin(a) * 0.2),
      0.04,
      IRON,
      4,
    );
  }
  batch.cyl(0.5, 0.28, 0.36, 10, 0x3a3532, x, y + h, z);
  batch.add(new THREE.TorusGeometry(0.5, 0.04, 4, 12).rotateX(Math.PI / 2), 0x4a4540, { x, y: y + h + 0.18, z });
  batch.cyl(0.42, 0.42, 0.05, 10, hdr(0xff5a1a, 1.6), x, y + h + 0.13, z, true);
  for (let i = 0; i < 5; i++)
    batch.add(new THREE.DodecahedronGeometry(0.1, 0), 0x2a2220, {
      x: x + range(-0.25, 0.25),
      y: y + h + 0.17,
      z: z + range(-0.25, 0.25),
    });
  propCyl(x, y + h / 2, z, h / 2 + 0.1, 0.45);
  return y + h + 0.15;
}

export function updateProps(dt: number, t: number) {
  void dt;
  for (const f of gflames) {
    const k = 0.8 + Math.sin(t * 11 + f.seed) * 0.12 + Math.sin(t * 6.1 + f.seed * 2) * 0.1;
    f.mesh.scale.set(1 + Math.sin(t * 5 + f.seed) * 0.08, k * 1.1, 1);
    f.mesh.rotation.y = t * 1.5 + f.seed;
    if (f.light) f.light.intensity = f.base * k;
  }
}
