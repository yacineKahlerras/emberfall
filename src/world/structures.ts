import * as THREE from 'three';
import { cullable } from '../core/cull';
import { batch, hdr, stoneBatch } from '../core/batch';
import { addSmokeSource } from '../game/smoke';
import { scene, timeUniform } from '../core/engine';
import { staticBox, staticCylinder } from '../core/physics';
import { range, rng, pick } from '../core/math';
import { reserve } from './nature';
import { CAMP, CASTLE, CITY } from './layout';

// ---------- Flickering lights (torches, lamps, campfire) ----------
type Flame = { light: THREE.PointLight | null; mesh: THREE.Object3D; base: number; seed: number };
const flames: Flame[] = [];
export const fireSpots: THREE.Vector3[] = []; // for ember particles

export function flame(x: number, y: number, z: number, withLight: boolean, size = 1) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.16 * size, 0.5 * size, 6),
    new THREE.MeshBasicMaterial({ color: hdr(0xff7a1a, 4), toneMapped: false }),
  );
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.08 * size, 0.3 * size, 6),
    new THREE.MeshBasicMaterial({ color: hdr(0xffe08a, 6), toneMapped: false }),
  );
  outer.position.y = 0.25 * size;
  inner.position.y = 0.17 * size;
  g.add(outer, inner);
  g.position.set(x, y, z);
  scene.add(g);
  cullable(g, 95);
  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight(0xff9a40, 0, 16 * size, 1.6);
    light.position.set(x, y + 0.5, z);
    scene.add(light);
  }
  flames.push({ light, mesh: g, base: 14 * size, seed: rng() * 100 });
  fireSpots.push(new THREE.Vector3(x, y + 0.4 * size, z));
}

export function updateFlames(t: number) {
  for (const f of flames) {
    const k = 0.8 + Math.sin(t * 13 + f.seed) * 0.1 + Math.sin(t * 7.3 + f.seed * 2) * 0.1;
    f.mesh.scale.set(1, k, 1);
    f.mesh.rotation.y = t * 2 + f.seed;
    if (f.light) f.light.intensity = f.base * k;
  }
}

function torch(x: number, y: number, z: number, light: boolean) {
  batch.cyl(0.06, 0.08, 0.9, 5, 0x4a3426, x, y - 0.45, z);
  batch.cyl(0.14, 0.1, 0.15, 6, 0x2a2a2a, x, y, z);
  flame(x, y + 0.05, z, light);
}

// ---------- City ----------
export function lampPost(x: number, z: number, light: boolean) {
  batch.solidCyl(0.08, 0.12, 3.2, 6, 0x2e2e33, x, 1.6, z);
  batch.box(0.4, 0.5, 0.4, 0x2e2e33, x, 3.25, z);
  batch.box(0.28, 0.36, 0.28, hdr(0xffc46b, 3.5), x, 3.25, z, 0, true);
  batch.cone(0.35, 0.3, 4, 0x2e2e33, x, 3.65, z);
  if (light) {
    const l = new THREE.PointLight(0xffb45e, 10, 14, 1.6);
    l.position.set(x, 3.1, z);
    scene.add(l);
  }
}

export function stall(x: number, z: number, rotY: number, color: number) {
  const c = Math.cos(rotY),
    s = Math.sin(rotY);
  for (const [lx, lz] of [
    [-1.4, -0.9],
    [1.4, -0.9],
    [-1.4, 0.9],
    [1.4, 0.9],
  ]) {
    batch.box(0.12, 2.4, 0.12, 0x5a3d2b, x + lx * c + lz * s, 1.2, z - lx * s + lz * c, rotY);
  }
  batch.solidBox(2.8, 0.9, 1.4, 0x7a5636, x, 0.45, z, rotY);
  for (let i = 0; i < 5; i++) {
    const lx = -1.35 + i * 0.68;
    batch.box(0.68, 0.12, 2.2, i % 2 ? 0xf4efe6 : color, x + lx * c, 2.45, z - lx * s, rotY);
  }
  // goods
  for (let i = 0; i < 4; i++) {
    const lx = -1 + i * 0.66;
    batch.box(0.4, 0.3, 0.4, pick([0xd9534f, 0xf0ad4e, 0x8bc34a, 0xffe082]), x + lx * c, 1.05, z - lx * s, rotY);
  }
}

// ---------- Captain's camp on the north road ----------
export function buildCamp() {
  const { x, z } = CAMP;
  // tent
  batch.roof(4, 3.6, 2.4, 0x7a6a4f, x + 3, 0, z - 1, 0.3);
  staticCylinder(x + 3, 1, z - 1, 1, 1.7);
  // campfire ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    batch.add(new THREE.DodecahedronGeometry(0.25, 0), 0x77736c, {
      x: x + Math.cos(a) * 0.8,
      y: 0.1,
      z: z + 3 + Math.sin(a) * 0.8,
    });
  }
  batch.box(1.2, 0.15, 0.15, 0x4a3426, x, 0.12, z + 3, 0.6);
  batch.box(1.2, 0.15, 0.15, 0x4a3426, x, 0.15, z + 3, -0.6);
  flame(x, 0.15, z + 3, true, 1.8);
  // log benches
  batch.box(2, 0.35, 0.45, 0x6b4a32, x - 2.2, 0.2, z + 3, Math.PI / 2);
  // weapon rack and banner
  batch.box(0.1, 2.8, 0.1, 0x5a3d2b, x - 2, 1.4, z - 2);
  batch.box(0.9, 1.4, 0.05, 0x8e1f2b, x - 1.5, 2.0, z - 2);
  reserve(x, z, 6);
}

// ---------- Castle ----------
export const castleTorchSpots: THREE.Vector3[] = [];

// ---------- Waving flags ----------
const flagMats = new Map<number, THREE.MeshStandardMaterial>();
function flagMaterial(color: number) {
  let m = flagMats.get(color);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeUniform;
    sh.vertexShader =
      'uniform float uTime;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float fx = position.x;  // distance from the pole
       transformed.z += sin(fx * 2.6 - uTime * 6.0 + position.y) * 0.16 * fx;
       transformed.y -= fx * fx * 0.04;`,
      );
  };
  m.customProgramCacheKey = () => 'flag';
  flagMats.set(color, m);
  return m;
}
function flag(x: number, y: number, z: number, rotY: number, color: number, w = 2.6, h = 1.5) {
  batch.cyl(0.07, 0.09, 4, 6, 0x4a3a2a, x, y - 1.5, z);
  batch.add(new THREE.SphereGeometry(0.14, 8, 6), 0xd4af37, { x, y: y + 0.55, z });
  const g = new THREE.PlaneGeometry(w, h, 10, 4).translate(w / 2, 0, 0);
  // swallowtail cut
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > w * 0.99) p.setX(i, w - (1 - Math.abs(p.getY(i)) / (h / 2)) * 0.5);
  const mesh = new THREE.Mesh(g, flagMaterial(color));
  mesh.position.set(x, y - h / 2 + 0.4, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  scene.add(mesh);
}

/** Arch: a block with a half-round opening, extruded along its depth (local Z). */
function archGeometry(span: number, rise: number, width: number, depth: number) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(-span, 0);
  s.absarc(0, 0, span, Math.PI, 0, true);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, rise);
  s.lineTo(-width / 2, rise);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function buildCastle() {
  const { x: cx, z: cz, half: H } = CASTLE;
  const sb = stoneBatch;
  const wallH = 9,
    thick = 2.6;
  const STONE = [0x8c867c, 0x958f85, 0x857f76];
  const stone = () => pick(STONE);
  const TRIM = 0x878178,
    DARK = 0x1e1a18,
    WOOD = 0x6a4a30,
    WOOD2 = 0x4e3624,
    SLATE = 0x3a4760,
    RED = 0x8e1f2b,
    GOLD = 0xd4af37,
    IVY = 0x3d6b2e;
  const WIN = hdr(0xffa040, 2.0);

  // --- curtain walls ---
  const wall = (x0: number, z0: number, x1: number, z1: number, slits = true) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const dx = (x1 - x0) / len,
      dz = (z1 - z0) / len;
    const rot = Math.atan2(-dz, dx);
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2;
    let nx = -dz,
      nz = dx; // outward normal
    if ((mx - cx) * nx + (mz - cz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const at = (t: number, out: number): [number, number] => [
      x0 + (x1 - x0) * t + nx * out,
      z0 + (z1 - z0) * t + nz * out,
    ];
    const n = Math.ceil(len / 6);
    for (let i = 0; i < n; i++) {
      const [px, pz] = at((i + 0.5) / n, 0);
      sb.box(len / n + 0.02, wallH, thick, stone(), px, wallH / 2, pz, rot);
    }
    staticBox(
      mx,
      wallH / 2,
      mz,
      len / 2,
      wallH / 2,
      thick / 2,
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot),
    );
    // battered plinth and a string course
    sb.box(len, 1.4, thick + 1.1, TRIM, mx, 0.7, mz, rot);
    sb.box(len, 0.3, thick + 0.35, TRIM, mx, wallH * 0.6, mz, rot);
    // machicolations: corbels carrying an overhanging parapet
    const corb = Math.floor(len / 1.2);
    for (let i = 0; i < corb; i++) {
      const [px, pz] = at((i + 0.5) / corb, thick / 2 + 0.3);
      sb.box(0.35, 0.7, 0.6, TRIM, px, wallH - 0.45, pz, rot);
    }
    const [ox, oz] = at(0.5, thick / 2 + 0.3);
    sb.box(len, 0.9, 0.7, stone(), ox, wallH + 0.25, oz, rot);
    // crenellations on the outer edge, a low parapet on the inner edge
    const m = Math.floor(len / 1.6);
    for (let i = 0; i < m; i += 2) {
      const [px, pz] = at((i + 0.5) / m, thick / 2 + 0.25);
      sb.box(1.1, 1.3, 0.8, stone(), px, wallH + 1.35, pz, rot);
    }
    const [ix, iz] = at(0.5, -thick / 2 + 0.2);
    sb.box(len, 0.7, 0.4, stone(), ix, wallH + 0.35, iz, rot);
    // buttresses outside, arrow slits between them, ivy here and there
    const bn = Math.floor(len / 9);
    for (let i = 1; i < bn; i++) {
      const t = i / bn;
      const [px, pz] = at(t, thick / 2 + 0.6);
      sb.box(1.3, wallH * 0.7, 1.3, stone(), px, wallH * 0.35, pz, rot);
      sb.add(
        new THREE.CylinderGeometry(0.01, 0.92, 1.1, 4, 1).rotateY(Math.PI / 4),
        stone(),
        { x: px, y: wallH * 0.7 + 0.5, z: pz },
        [0, rot, 0],
        { x: 1, y: 1, z: 1 },
      );
    }
    if (slits)
      for (let i = 0; i < bn; i++) {
        const [px, pz] = at((i + 0.5) / bn, thick / 2 + 0.02);
        batch.box(0.2, 1.5, 0.06, DARK, px, 5.2, pz, rot);
        batch.box(0.6, 0.18, 0.06, DARK, px, 5.2, pz, rot);
      }
    for (let i = 0; i < Math.floor(len / 12); i++) {
      const side = rng() < 0.6 ? 1 : -1;
      const [px, pz] = at(range(0.1, 0.9), side * (thick / 2 + 0.05));
      const hgt = range(2.5, 6);
      batch.add(new THREE.IcosahedronGeometry(1, 1), IVY, { x: px, y: hgt / 2, z: pz }, [0, rot, 0], {
        x: range(1.2, 2.2),
        y: hgt / 2,
        z: 0.22,
      });
      batch.add(
        new THREE.IcosahedronGeometry(1, 1),
        0x4a7a35,
        { x: px + range(-0.6, 0.6), y: hgt * 0.8, z: pz },
        [0, rot, 0],
        { x: 0.9, y: 0.9, z: 0.2 },
      );
    }
    return { at, rot, len };
  };

  const gate = 4.2;
  wall(cx - H, cz - H, cx + H, cz - H);
  const west = wall(cx - H, cz - H, cx - H, cz + H);
  wall(cx + H, cz - H, cx + H, cz + H);
  wall(cx - H, cz + H, cx - gate - 2.5, cz + H, false);
  wall(cx + gate + 2.5, cz + H, cx + H, cz + H, false);

  // stairs up to the wall walk along the inside of the west wall
  for (let i = 0; i < 14; i++) {
    const [px, pz] = west.at(0.62 + i * 0.016, -thick / 2 - 0.8);
    sb.box(1.6, (i + 1) * 0.64, 1.15, TRIM, px, ((i + 1) * 0.64) / 2, pz, west.rot);
  }

  // --- round towers ---
  const tower = (tx: number, tz: number, r: number, h: number, outDir: number, flagColor: number) => {
    sb.cyl(r + 0.9, r + 1.4, 2.4, 14, TRIM, tx, 1.2, tz);
    sb.solidCyl(r, r + 0.15, h, 14, stone(), tx, h / 2, tz);
    for (const y of [h * 0.35, h * 0.7]) sb.cyl(r + 0.2, r + 0.2, 0.35, 14, TRIM, tx, y, tz);
    sb.cyl(r + 0.7, r, 1.2, 14, TRIM, tx, h + 0.1, tz); // corbelled ring
    sb.cyl(r + 0.7, r + 0.7, 0.9, 14, stone(), tx, h + 1.1, tz);
    const merl = 14;
    for (let i = 0; i < merl; i += 1) {
      if (i % 2) continue;
      const a = (i / merl) * Math.PI * 2;
      sb.box(
        1.25,
        1.3,
        0.8,
        stone(),
        tx + Math.cos(a) * (r + 0.4),
        h + 2.2,
        tz + Math.sin(a) * (r + 0.4),
        -a + Math.PI / 2,
      );
    }
    // conical slate roof with flared eaves, finial and a flag
    batch.cone(r + 0.2, h * 0.5, 14, SLATE, tx, h + 1.5 + h * 0.25, tz);
    batch.cyl(r - 0.2, r + 0.5, 0.6, 14, 0x313c52, tx, h + 1.8, tz);
    flag(tx, h + 1.5 + h * 0.5 + 1.6, tz, outDir, flagColor);
    // arrow slits and a lit window
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3;
      const y = k % 2 ? h * 0.5 : h * 0.25;
      batch.box(0.2, 1.4, 0.1, DARK, tx + Math.cos(a) * (r + 0.05), y, tz + Math.sin(a) * (r + 0.05), -a + Math.PI / 2);
    }
    const wa = -outDir + Math.PI / 2;
    batch.box(
      0.9,
      1.6,
      0.1,
      WIN,
      tx + Math.cos(wa) * (r + 0.08),
      h * 0.82,
      tz + Math.sin(wa) * (r + 0.08),
      -wa + Math.PI / 2,
      true,
    );
  };
  tower(cx - H, cz - H, 4.6, 15, Math.PI * 0.75, RED);
  tower(cx + H, cz - H, 4.6, 15, Math.PI * 0.25, RED);
  tower(cx - H, cz + H, 4.6, 15, -Math.PI * 0.75, 0x2c4a8a);
  tower(cx + H, cz + H, 4.6, 15, -Math.PI * 0.25, 0x2c4a8a);

  // --- gatehouse: twin drum towers, an arched passage, portcullis, drawbridge ---
  const gz = cz + H;
  for (const sx of [-1, 1]) tower(cx + sx * (gate + 3.4), gz + 1.2, 3.1, 13, sx > 0 ? -0.4 : Math.PI + 0.4, RED);
  sb.add(archGeometry(gate, 5.5, gate * 2 + 2, 5.4), stone(), { x: cx, y: 6.2, z: gz });
  sb.box(gate * 2 + 2, 2.5, 5.4, stone(), cx, 12.9, gz);
  for (let i = -3; i <= 3; i += 2) sb.box(1.1, 1.2, 0.8, stone(), cx + i * 1.3, 14.7, gz + 2.4);
  // keystone + coat of arms over the arch
  sb.box(0.9, 1.3, 0.3, TRIM, cx, 10.9, gz + 2.75);
  batch.add(new THREE.CylinderGeometry(1.0, 1.0, 0.15, 6).rotateX(Math.PI / 2), RED, { x: cx, y: 12.9, z: gz + 2.8 });
  batch.add(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 12).rotateX(Math.PI / 2), GOLD, {
    x: cx,
    y: 12.9,
    z: gz + 2.86,
  });
  // portcullis, half raised
  for (let i = -3; i <= 3; i++) {
    batch.box(0.14, 3.6, 0.14, 0x2c2c30, cx + i * 1.15, 9.0, gz + 1.6);
    batch.cone(0.1, 0.35, 4, 0x2c2c30, cx + i * 1.15, 7.05, gz + 1.6);
  }
  for (const y of [8, 9.2, 10.4]) batch.box(gate * 2 - 0.2, 0.14, 0.14, 0x2c2c30, cx, y, gz + 1.6);
  // open gate doors and the lowered drawbridge with chains
  for (const sx of [-1, 1]) {
    batch.box(0.3, 6.5, gate - 0.2, WOOD2, cx + sx * (gate - 0.3), 3.25, gz - 3 - gate / 2 + 0.3);
    for (const y of [1.2, 3.2, 5.2])
      batch.box(0.36, 0.2, gate - 0.3, 0x2c2c30, cx + sx * (gate - 0.3), y, gz - 3 - gate / 2 + 0.3);
    torch(cx + sx * (gate + 0.4), 4.2, gz + 2.9, true);
  }
  for (let i = 0; i < 9; i++)
    batch.box(gate * 2 - 0.4, 0.25, 0.9, i % 2 ? WOOD : 0x76553a, cx, 0.13, gz + 3.2 + i * 0.95);
  for (const sx of [-1, 1]) {
    const ax = cx + sx * (gate - 0.6),
      y0 = 9.5,
      z0 = gz + 2.7,
      z1 = gz + 11.4;
    const len = Math.hypot(z1 - z0, y0 - 0.3);
    batch.add(
      new THREE.CylinderGeometry(0.06, 0.06, len, 4),
      0x3a3a3e,
      { x: ax, y: (y0 + 0.3) / 2, z: (z0 + z1) / 2 },
      [Math.atan2(z1 - z0, y0 - 0.3), 0, 0],
    );
  }
  // banners on the gatehouse
  for (const sx of [-1, 1]) {
    const bx = cx + sx * (gate + 3.4),
      bz = gz + 4.35;
    batch.box(1.6, 4.4, 0.08, RED, bx, 7.4, bz);
    batch.add(
      new THREE.CylinderGeometry(0.01, 0.8, 0.9, 3)
        .rotateZ(Math.PI)
        .rotateY(Math.PI / 6)
        .scale(1, 1, 0.05),
      RED,
      { x: bx, y: 4.75, z: bz },
    );
    batch.box(0.75, 0.75, 0.1, GOLD, bx, 8.3, bz + 0.03);
    batch.box(1.8, 0.14, 0.14, WOOD2, bx, 9.65, bz);
  }

  // --- the keep ---
  const kz = cz - 14;
  const KW = 26,
    KD = 14,
    KH = 16;
  sb.box(KW + 2, 1.6, KD + 2, TRIM, cx, 0.8, kz);
  sb.solidBox(KW, KH, KD, stone(), cx, KH / 2, kz);
  sb.box(KW + 0.4, 0.35, KD + 0.4, TRIM, cx, KH * 0.55, kz);
  // buttresses
  for (const bx of [-KW / 2, -6.5, 6.5, KW / 2]) {
    sb.box(1.4, KH * 0.8, 1.4, stone(), cx + bx, KH * 0.4, kz + KD / 2 + 0.5);
    sb.box(1.4, KH * 0.8, 1.4, stone(), cx + bx, KH * 0.4, kz - KD / 2 - 0.5);
  }
  // machicolated parapet + crenellations
  sb.box(KW + 1.2, 1.0, KD + 1.2, TRIM, cx, KH + 0.2, kz);
  for (let i = 0; i < 17; i += 2) {
    const x = cx - KW / 2 + 0.2 + (i / 16) * (KW - 0.4);
    for (const zz of [kz + KD / 2 + 0.35, kz - KD / 2 - 0.35]) sb.box(1.1, 1.3, 0.6, stone(), x, KH + 1.35, zz);
  }
  for (let i = 0; i < 9; i += 2) {
    const z = kz - KD / 2 + 0.2 + (i / 8) * (KD - 0.4);
    for (const xx of [cx + KW / 2 + 0.35, cx - KW / 2 - 0.35]) sb.box(0.6, 1.3, 1.1, stone(), xx, KH + 1.35, z);
  }
  batch.roof(KW - 2, KD - 2, 6, SLATE, cx, KH + 0.6, kz, 0);
  // corner bartizans with little roofs
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const bx = cx + sx * (KW / 2 + 0.3),
      bz = kz + sz * (KD / 2 + 0.3);
    sb.cyl(1.4, 0.4, 1.6, 10, TRIM, bx, KH - 1, bz);
    sb.cyl(1.4, 1.4, 3.4, 10, stone(), bx, KH + 1.5, bz);
    batch.cone(1.7, 3.2, 10, SLATE, bx, KH + 4.8, bz);
    batch.box(0.4, 0.9, 0.1, WIN, bx, KH + 1.6, bz + sz * 1.42, 0, true);
  }
  // chimneys with smoke
  for (const sx of [-7, 7]) {
    sb.box(1.4, 4, 1.4, stone(), cx + sx, KH + 3.5, kz - 2);
    addSmokeSource(new THREE.Vector3(cx + sx, KH + 6.2, kz - 2));
  }
  // tall arched windows in two rows with stone frames
  const archWin = (x: number, y: number, z: number, w: number, h: number) => {
    sb.box(w + 0.5, h + 0.4, 0.3, TRIM, x, y, z);
    batch.box(w, h, 0.1, WIN, x, y - 0.1, z + 0.12, 0, true);
    batch.add(
      new THREE.CylinderGeometry(w / 2, w / 2, 0.1, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
      WIN,
      { x, y: y + h / 2 - 0.1, z: z + 0.12 },
      undefined,
      undefined,
      true,
    );
    sb.box(w + 0.7, 0.2, 0.55, TRIM, x, y - h / 2 - 0.25, z + 0.1);
    batch.box(0.08, h, 0.12, DARK, x, y - 0.1, z + 0.14);
  };
  for (const x of [-10, -3.5, 3.5, 10]) archWin(cx + x, 11.6, kz + KD / 2 + 0.02, 1.2, 2.4);
  for (const x of [-10, 10]) archWin(cx + x, 5.2, kz + KD / 2 + 0.02, 1.0, 2.0);
  // grand door: arch, studded doors, steps
  sb.add(archGeometry(2.1, 1.6, 6.2, 1.2), TRIM, { x: cx, y: 4.6, z: kz + KD / 2 + 0.3 });
  sb.box(1.0, 4.6, 1.2, TRIM, cx - 2.6, 2.3, kz + KD / 2 + 0.3);
  sb.box(1.0, 4.6, 1.2, TRIM, cx + 2.6, 2.3, kz + KD / 2 + 0.3);
  batch.box(4.2, 4.6, 0.25, WOOD2, cx, 2.3, kz + KD / 2 + 0.05);
  batch.add(
    new THREE.CylinderGeometry(2.1, 2.1, 0.25, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
    WOOD2,
    { x: cx, y: 4.6, z: kz + KD / 2 + 0.05 },
  );
  batch.box(0.1, 6.6, 0.3, DARK, cx, 3.3, kz + KD / 2 + 0.12);
  for (let i = 0; i < 4; i++)
    for (const sx of [-1, 1])
      batch.add(new THREE.SphereGeometry(0.09, 6, 4), 0x2c2c30, {
        x: cx + sx * 1.2,
        y: 0.9 + i * 1.1,
        z: kz + KD / 2 + 0.2,
      });
  for (let i = 0; i < 3; i++) sb.box(7 - i * 0.6, 0.3, 1.2, TRIM, cx, 0.15 + i * 0.3, kz + KD / 2 + 2.6 - i * 0.6);
  for (const sx of [-1, 1]) {
    batch.box(2.2, 6, 0.1, RED, cx + sx * 6.2, 9, kz + KD / 2 + 0.6);
    batch.add(
      new THREE.CylinderGeometry(0.01, 1.1, 1.2, 3)
        .rotateZ(Math.PI)
        .rotateY(Math.PI / 6)
        .scale(1, 1, 0.05),
      RED,
      { x: cx + sx * 6.2, y: 5.4, z: kz + KD / 2 + 0.6 },
    );
    batch.box(0.9, 0.9, 0.12, GOLD, cx + sx * 6.2, 10.4, kz + KD / 2 + 0.65);
    batch.box(2.5, 0.16, 0.16, WOOD2, cx + sx * 6.2, 12.1, kz + KD / 2 + 0.6);
    torch(cx + sx * 3.4, 3.6, kz + KD / 2 + 0.9, true);
  }
  // the great tower and a smaller one behind the keep
  tower(cx + 10, kz - 4, 4, 26, -Math.PI / 2, 0xd4af37);
  tower(cx - 10, kz - 4, 3, 21, -Math.PI / 2, RED);

  // --- courtyard ---
  sb.box(H * 2 - 6, 0.1, H * 2 - 8, 0x958f85, cx, 0.04, cz + 3); // flagstone paving
  // well
  sb.cyl(1.3, 1.4, 1.0, 14, TRIM, cx - 14, 0.5, cz + 16);
  batch.cyl(1.05, 1.05, 0.05, 14, 0x23384a, cx - 14, 0.75, cz + 16);
  for (const sx of [-1, 1]) batch.box(0.18, 2.6, 0.18, WOOD, cx - 14 + sx * 1.2, 1.8, cz + 16);
  batch.roof(3.2, 2.2, 1.0, 0x6b3a2a, cx - 14, 3.1, cz + 16, 0);
  batch.cyl(0.08, 0.08, 2.4, 6, WOOD2, cx - 14, 2.6, cz + 16);
  staticCylinder(cx - 14, 0.5, cz + 16, 0.5, 1.4);
  reserve(cx - 14, cz + 16, 2);
  // training dummies
  for (let i = 0; i < 3; i++) {
    const dx = cx + 13 + i * 2.6,
      dz = cz + 18;
    batch.box(0.16, 1.9, 0.16, WOOD, dx, 0.95, dz);
    batch.box(1.4, 0.14, 0.14, WOOD, dx, 1.4, dz);
    batch.add(new THREE.CapsuleGeometry(0.3, 0.5, 3, 8), 0xc8b088, { x: dx, y: 1.3, z: dz });
    batch.add(new THREE.SphereGeometry(0.22, 8, 6), 0xc8b088, { x: dx, y: 2.0, z: dz });
  }
  // weapon racks
  for (const rz of [cz + 6, cz + 10]) {
    const rx = cx + H - 4;
    batch.box(0.15, 1.6, 2.4, WOOD2, rx, 0.8, rz);
    batch.box(0.25, 0.12, 2.6, WOOD2, rx, 1.3, rz);
    for (let i = 0; i < 5; i++) {
      batch.cyl(0.03, 0.03, 2.4, 5, WOOD, rx - 0.15, 1.2, rz - 1 + i * 0.5);
      batch.cone(0.07, 0.3, 4, 0xb0b8c0, rx - 0.15, 2.55, rz - 1 + i * 0.5);
    }
  }
  // lean-to sheds against the east wall, crates and barrels
  for (let i = 0; i < 3; i++) {
    const sz = cz - 2 - i * 7;
    const sx = cx + H - thick / 2 - 2.4;
    for (const dz of [-2.6, 2.6]) batch.box(0.2, 3, 0.2, WOOD, sx - 2, 1.5, sz + dz);
    batch.add(new THREE.BoxGeometry(4.6, 0.15, 6), 0x6b3a2a, { x: sx - 0.1, y: 3.3, z: sz }, [0, 0, -0.35]);
    batch.box(1, 1, 1, 0x9a7044, sx, 0.5, sz - 1.4, 0.2);
    batch.box(0.8, 0.8, 0.8, 0x8a6038, sx - 0.3, 1.4, sz - 1.3, 0.5);
    batch.cyl(0.42, 0.42, 1, 10, 0x7a5233, sx + 0.2, 0.5, sz + 1.2);
    batch.box(1.2, 0.8, 0.8, 0xd4b85a, sx - 0.2, 0.4, sz + 0.2); // hay bale
  }
  // broken pillars along the sides, fallen drums and rubble: the arena stays open
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const px = cx + sx * 24,
        pz = cz - 6 + i * 8;
      const h = range(1.5, 5);
      sb.cyl(1.0, 1.1, 0.5, 10, TRIM, px, 0.25, pz);
      sb.solidCyl(0.65, 0.72, h, 10, 0xa39d93, px, h / 2, pz);
      reserve(px, pz, 1.5);
      if (i % 2)
        sb.add(
          new THREE.CylinderGeometry(0.65, 0.65, 1.4, 10).rotateZ(Math.PI / 2),
          0xa39d93,
          { x: px + sx * 1.2, y: 0.65, z: pz + 1.8 },
          [0, range(0, 3), 0],
        );
      for (let k = 0; k < 5; k++)
        sb.add(
          new THREE.DodecahedronGeometry(range(0.2, 0.45), 0),
          0x9a948a,
          { x: px + range(-1.8, 1.8), y: 0.15, z: pz + range(-1.8, 1.8) },
          [rng() * 3, rng() * 3, 0],
        );
    }
  }
  // scaffolding on a damaged stretch of the north wall
  for (let i = 0; i < 4; i++) {
    const x = cx - 18 + i * 2.5,
      z = cz - H + thick / 2 + 1.2;
    batch.box(0.14, 7, 0.14, WOOD, x, 3.5, z);
    batch.box(0.14, 7, 0.14, WOOD, x, 3.5, z + 1.4);
  }
  for (const y of [2.4, 4.8]) batch.box(8, 0.12, 1.6, 0x8a6a48, cx - 14.25, y, cz - H + thick / 2 + 1.9);
  for (let k = 0; k < 7; k++)
    sb.add(
      new THREE.DodecahedronGeometry(range(0.3, 0.6), 0),
      0x9a948a,
      { x: cx - 16 + range(-3, 3), y: 0.2, z: cz - H + 4 + range(0, 2) },
      [rng() * 3, rng() * 3, 0],
    );

  // wall torches inside & outside
  for (const [tx, tz] of [
    [-H + 2, -6],
    [H - 2, -6],
    [-H + 2, 14],
    [H - 2, 14],
    [-14, H + 1.8],
    [14, H + 1.8],
  ]) {
    torch(cx + tx, 4, cz + tz, false);
  }
  stoneBatch.build();
  reserve(cx, cz, H + 4);
}
