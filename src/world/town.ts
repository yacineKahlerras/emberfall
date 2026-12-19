import * as THREE from 'three';
import { batch, hdr } from '../core/batch';
import { scene, timeUniform } from '../core/engine';
import { staticBox, staticCylinder } from '../core/physics';
import { range, rng, pick } from '../core/math';
import { reserve } from './nature';
import { flame, lampPost, stall } from './structures';
import { CITY, heightAt } from './layout';
import { waterSurfaceMaterial, waterFallMaterial, pourSheet } from './water';
import { tavern, cottage } from './interiors';

// Town palette: warm plaster, terracotta and slate roofs, painted shutters.
const PLASTER = [0xf3ead8, 0xeadcc0, 0xf6f0e6, 0xe9d4b4, 0xdfe4e2, 0xf0dcc8];
const ROOFS = [0xa9472f, 0x8f3c2a, 0x3e5d78, 0x4b6b5c, 0x6e4a3a, 0xb5653a];
const SHUTTERS = [0x3f6f5a, 0x2f5f8a, 0x8a3a2a, 0x6a8a3a, 0x7a5a8a, 0xc08a2a];
const TIMBER = 0x4a3426,
  STONE = 0x8d867b,
  STONE_DARK = 0x6f695f;
const FLOWERS = [0xff6b8a, 0xffd166, 0xf8f8ff, 0xb388ff, 0xff9f43, 0xe84a5f];

export const smokeSpots: THREE.Vector3[] = [];
export const fountainSpout = new THREE.Vector3();
/** points where the falls land, for splash particles: [x, y, z, ringRadius] */
export const fountainSplash: [number, number, number, number][] = [];
let windmillBlades: THREE.Group | null = null;

/** Builds a 1–2 storey half-timbered house. Front (door) faces local +Z. */
export function house(x: number, z: number, rotY: number, w: number, d: number, floors: 1 | 2, sign = false) {
  const plaster = pick(PLASTER),
    plaster2 = pick(PLASTER),
    roof = pick(ROOFS),
    shutter = pick(SHUTTERS);
  const c = Math.cos(rotY),
    s = Math.sin(rotY);
  const P = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  const box = (
    bw: number,
    bh: number,
    bd: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    glow = false,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.box(bw, bh, bd, color, px, y, pz, rotY, glow);
  };
  const tilted = (
    bw: number,
    bh: number,
    bd: number,
    color: number,
    lx: number,
    y: number,
    lz: number,
    angle: number,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.add(new THREE.BoxGeometry(bw, bh, bd), color, { x: px, y, z: pz }, [0, rotY, angle]);
  };

  const base = 0.6,
    f1 = 2.7,
    f2 = 2.4;
  box(w + 0.35, base, d + 0.35, STONE, 0, base / 2, 0);
  box(w, f1, d, plaster, 0, base + f1 / 2, 0);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const totalH = base + f1 + (floors === 2 ? f2 : 0);
  staticBox(x, totalH / 2, z, w / 2 + 0.2, totalH / 2, d / 2 + 0.2, q);

  // corner posts and floor beam of the ground floor
  for (const [lx, lz] of [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ])
    box(0.22, f1, 0.22, TIMBER, lx, base + f1 / 2, lz);
  let top = base + f1;
  let W = w,
    D = d;
  if (floors === 2) {
    // upper floor juts out over the street (jettying)
    W = w + 0.5;
    D = d + 0.5;
    box(W + 0.12, 0.24, D + 0.12, TIMBER, 0, top + 0.12, 0);
    box(W, f2, D, plaster2, 0, top + f2 / 2 + 0.12, 0);
    for (const [lx, lz] of [
      [-W / 2, -D / 2],
      [W / 2, -D / 2],
      [-W / 2, D / 2],
      [W / 2, D / 2],
    ])
      box(0.2, f2, 0.2, TIMBER, lx, top + f2 / 2 + 0.12, lz);
    // decorative braces on front & back
    for (const side of [1, -1]) {
      const lz = (side * D) / 2 + side * 0.04;
      box(0.16, f2, 0.06, TIMBER, 0, top + f2 / 2 + 0.12, lz);
      tilted(0.12, f2 * 1.12, 0.06, TIMBER, -W / 4 - 0.2, top + f2 / 2 + 0.12, lz, 0.5);
      tilted(0.12, f2 * 1.12, 0.06, TIMBER, W / 4 + 0.2, top + f2 / 2 + 0.12, lz, -0.5);
      box(W, 0.14, 0.06, TIMBER, 0, top + f2 + 0.05, lz);
    }
    top += f2 + 0.12;
  } else {
    box(w + 0.1, 0.18, d + 0.1, TIMBER, 0, top, 0);
  }

  // roof with generous overhang + ridge beam
  const roofH = Math.max(1.8, D * 0.5);
  const [rx, rz] = P(0, 0);
  batch.roof(W + 1.1, D + 1.3, roofH, roof, rx, top, rz, rotY);
  box(W + 1.2, 0.16, 0.22, new THREE.Color(roof).multiplyScalar(0.7), 0, top + roofH - 0.02, 0);
  // gable timbers (triangle edge hints)
  for (const side of [1, -1]) {
    const [gx, gz] = P(side * (W / 2 + 0.03), 0);
    batch.add(new THREE.BoxGeometry(0.06, 0.14, D * 0.9), TIMBER, { x: gx, y: top + 0.35, z: gz }, [0, rotY, 0]);
  }

  // chimney with smoke
  const [cx, cz] = P(W / 4, -D / 5);
  batch.box(0.7, roofH + 1.2, 0.7, STONE_DARK, cx, top + roofH / 2 + 0.4, cz, rotY);
  batch.box(0.85, 0.15, 0.85, STONE, cx, top + roofH + 1.05, cz, rotY);
  smokeSpots.push(new THREE.Vector3(cx, top + roofH + 1.2, cz));

  // windows with shutters and flower boxes
  const win = hdr(0xffb653, 2.4);
  const windowAt = (lx: number, y: number, side: number, faceD: number, flowers: boolean) => {
    const lz = (side * faceD) / 2;
    box(0.9, 1.05, 0.06, TIMBER, lx, y, lz + side * 0.03);
    box(0.68, 0.82, 0.06, win, lx, y, lz + side * 0.06, true);
    box(0.06, 0.82, 0.07, TIMBER, lx, y, lz + side * 0.07);
    for (const sx of [-1, 1]) box(0.34, 0.95, 0.05, shutter, lx + sx * 0.64, y, lz + side * 0.08);
    if (flowers) {
      box(0.95, 0.2, 0.26, TIMBER, lx, y - 0.6, lz + side * 0.16);
      for (let i = 0; i < 4; i++) {
        const [fx, fz] = P(lx - 0.33 + i * 0.22, lz + side * 0.17);
        batch.add(new THREE.IcosahedronGeometry(0.1, 0), pick(FLOWERS), { x: fx, y: y - 0.43, z: fz });
      }
    }
  };
  for (const side of [1, -1]) {
    for (const lx of [-w / 3, w / 3]) windowAt(lx, base + 1.5, side, d, side === 1);
    if (floors === 2) for (const lx of [-W / 3.2, W / 3.2]) windowAt(lx, base + f1 + 1.3, side, D, rng() < 0.6);
  }

  // arched door, stone frame, step, lantern
  const dz = d / 2;
  box(1.5, 2.25, 0.08, STONE, 0, base + 1.05, dz + 0.02);
  const [ax, az] = P(0, dz + 0.03);
  batch.add(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 14), STONE, { x: ax, y: base + 2.15, z: az }, [
    Math.PI / 2,
    rotY,
    0,
  ]);
  box(1.1, 1.9, 0.1, 0x5c3a22, 0, base + 0.95, dz + 0.06);
  const [bx, bz] = P(0, dz + 0.07);
  batch.add(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 14), 0x5c3a22, { x: bx, y: base + 1.9, z: bz }, [
    Math.PI / 2,
    rotY,
    0,
  ]);
  box(0.08, 0.08, 0.06, 0xd4af37, 0.35, base + 0.95, dz + 0.13);
  box(1.6, 0.3, 0.8, STONE, 0, base - 0.15, dz + 0.5);
  box(0.06, 0.4, 0.3, 0x2e2e33, 0.95, base + 2.0, dz + 0.15);
  box(0.24, 0.3, 0.24, hdr(0xffc46b, 3), 0.95, base + 1.75, dz + 0.28, true);

  if (sign) {
    box(0.08, 0.08, 0.9, TIMBER, w / 2 - 0.1, base + 2.6, dz + 0.45);
    box(0.05, 0.6, 0.75, pick(SHUTTERS), w / 2 - 0.1, base + 2.2, dz + 0.65);
  }
  reserve(x, z, Math.max(W, D) * 0.8);
}

export function bench(x: number, z: number, rotY: number) {
  batch.box(1.8, 0.12, 0.5, 0x7a5636, x, 0.5, z, rotY);
  batch.box(1.8, 0.4, 0.1, 0x7a5636, x - Math.sin(rotY) * 0.22, 0.75, z - Math.cos(rotY) * 0.22, rotY);
  for (const sx of [-0.75, 0.75])
    batch.box(0.12, 0.5, 0.45, 0x4a3426, x + Math.cos(rotY) * sx, 0.25, z - Math.sin(rotY) * sx, rotY);
  staticBox(x, 0.4, z, 0.9, 0.4, 0.3, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY));
}

export function planterTree(x: number, z: number) {
  batch.solidCyl(0.8, 0.9, 0.6, 10, STONE, x, 0.3, z);
  batch.cyl(0.7, 0.7, 0.05, 10, 0x4a3a2a, x, 0.61, z);
  batch.cyl(0.12, 0.18, 2.4, 6, 0x6b4a32, x, 1.6, z);
  for (const [ox, oy, oz, r] of [
    [0, 3.3, 0, 1.3],
    [0.7, 2.9, 0.3, 0.8],
    [-0.6, 3.0, -0.4, 0.85],
    [0.1, 3.9, -0.2, 0.8],
  ]) {
    batch.add(new THREE.IcosahedronGeometry(r, 1), pick([0x5f9e3f, 0x6aab45, 0x548f38]), {
      x: x + ox,
      y: oy,
      z: z + oz,
    });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    batch.add(new THREE.IcosahedronGeometry(0.11, 0), pick(FLOWERS), {
      x: x + Math.cos(a) * 0.55,
      y: 0.72,
      z: z + Math.sin(a) * 0.55,
    });
  }
}

/** Festive pennant strings: sagging rope with little triangle flags. */
export function bunting(a: THREE.Vector3, b: THREE.Vector3, sag = 0.9) {
  const flag = new THREE.ConeGeometry(0.17, 0.36, 3);
  flag.rotateX(Math.PI).scale(1, 1, 0.12);
  const n = Math.max(4, Math.floor(a.distanceTo(b) / 0.7));
  let prev = a.clone();
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    const mid = prev.clone().add(p).multiplyScalar(0.5);
    const len = prev.distanceTo(p);
    const dir = p.clone().sub(prev).normalize();
    const g = new THREE.CylinderGeometry(0.015, 0.015, len, 4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    batch.add(g, 0x3a2a1e, mid);
    if (i < n)
      batch.add(flag, FLOWERS[i % FLOWERS.length], { x: p.x, y: p.y - 0.2, z: p.z }, [
        0,
        Math.atan2(dir.x, dir.z) + Math.PI / 2,
        0,
      ]);
    prev = p;
  }
}

/** Wooden archway marking a road into town. */
export function gate(x: number, z: number, rotY: number, banner: number) {
  const c = Math.cos(rotY),
    s = Math.sin(rotY);
  for (const sx of [-3.2, 3.2]) {
    const px = x + c * sx,
      pz = z - s * sx;
    batch.solidBox(0.5, 4.6, 0.5, TIMBER, px, 2.3, pz, rotY);
    batch.box(0.8, 0.5, 0.8, STONE, px, 0.25, pz, rotY);
    batch.box(0.22, 0.3, 0.22, hdr(0xffc46b, 3), px + s * 0.4, 3.4, pz + c * 0.4, rotY, true);
  }
  batch.box(7.6, 0.4, 0.5, TIMBER, x, 4.7, z, rotY);
  batch.roof(8.2, 1.4, 0.9, 0x8f3c2a, x, 4.9, z, rotY);
  batch.box(1.4, 1.6, 0.06, banner, x, 3.6, z, rotY);
  batch.box(0.6, 0.6, 0.07, 0xd4af37, x, 3.7, z, rotY);
}

export function fence(points: [number, number][], closed = true) {
  const pts = closed ? [...points, points[0]] : points;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i],
      [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const rot = Math.atan2(-(bz - az), bx - ax);
    const n = Math.ceil(len / 2.2);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n,
        z = az + ((bz - az) * k) / n;
      batch.box(0.16, 1.2, 0.16, 0x6b4a32, x, heightAt(x, z) + 0.55, z);
    }
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / n,
        z = az + ((bz - az) * (k + 0.5)) / n;
      const y = heightAt(x, z);
      batch.box(len / n + 0.1, 0.1, 0.07, 0x7a5636, x, y + 0.9, z, rot);
      batch.box(len / n + 0.1, 0.1, 0.07, 0x7a5636, x, y + 0.45, z, rot);
    }
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    staticBox((ax + bx) / 2, heightAt((ax + bx) / 2, (az + bz) / 2) + 0.6, (az + bz) / 2, len / 2, 0.6, 0.1, q);
  }
}

// ---------- Fields of wheat that sway in the wind ----------
export function wheatField(cx: number, cz: number, w: number, d: number, rot: number) {
  const stalk = new THREE.ConeGeometry(0.06, 1.1, 4, 1);
  stalk.translate(0, 0.55, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xe2c060, roughness: 0.8 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float w = sin(uTime * 1.6 + ip.x * 0.25 + ip.z * 0.2) * 0.2;
      transformed.x += w * position.y * position.y;`,
      );
  };
  const rows = Math.floor(d / 0.8),
    per = Math.floor(w / 0.22);
  const mesh = new THREE.InstancedMesh(stalk, mat, rows * per);
  const m = new THREE.Matrix4(),
    c = Math.cos(rot),
    s = Math.sin(rot);
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < per; i++) {
      const lx = -w / 2 + i * 0.22 + range(-0.08, 0.08),
        lz = -d / 2 + r * 0.8 + range(-0.12, 0.12);
      const x = cx + lx * c + lz * s,
        z = cz - lx * s + lz * c;
      const sc = range(0.8, 1.15);
      m.compose(
        new THREE.Vector3(x, heightAt(x, z) - 0.05, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(range(-0.1, 0.1), rng() * 6, range(-0.1, 0.1))),
        new THREE.Vector3(sc, sc, sc),
      );
      mesh.setMatrixAt(n++, m);
    }
  }
  mesh.receiveShadow = true;
  mesh.castShadow = false; // thousands of stalks: too costly in the shadow map
  scene.add(mesh);
  reserve(cx, cz, Math.max(w, d) * 0.6);
}

export function cropRows(cx: number, cz: number, rows: number, len: number, color: number, size: number) {
  for (let r = 0; r < rows; r++) {
    const z = cz - rows / 2 + r * 1.1;
    batch.box(len, 0.2, 0.7, 0x6b4f35, cx, heightAt(cx, z) + 0.05, z);
    for (let i = 0; i < len / 0.9; i++) {
      const x = cx - len / 2 + 0.45 + i * 0.9;
      batch.add(new THREE.IcosahedronGeometry(size, 0), color, { x, y: heightAt(x, z) + 0.15 + size * 0.6, z });
    }
  }
  reserve(cx, cz, Math.max(rows, len) * 0.7);
}

function windmill(x: number, z: number) {
  const y = heightAt(x, z) - 0.2;
  batch.solidCyl(2.4, 3.2, 9, 8, 0xe8dcc4, x, y + 4.5, z);
  batch.cyl(3.4, 3.4, 0.4, 8, STONE, x, y + 0.2, z);
  batch.cone(3.0, 3.6, 8, 0x8f3c2a, x, y + 10.8, z);
  batch.box(1.1, 1.9, 0.1, 0x5c3a22, x, y + 1.0, z + 3.0);
  batch.box(0.7, 0.8, 0.08, hdr(0xffb653, 2.2), x, y + 5.6, z + 2.62, 0, true);
  // blades on a hub facing +Z
  const hub = new THREE.Group();
  hub.position.set(x, y + 8.6, z + 2.9);
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85 });
  const sail = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.9, side: THREE.DoubleSide });
  hub.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 10).rotateX(Math.PI / 2), wood));
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * Math.PI * 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.5, 0.18), wood);
    beam.position.y = 3.3;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 5), sail);
    cloth.position.set(0.8, 3.6, 0.05);
    arm.add(beam, cloth);
    hub.add(arm);
  }
  hub.traverse((o) => {
    o.castShadow = true;
  });
  scene.add(hub);
  windmillBlades = hub;
  reserve(x, z, 5);
}

export function buildTown() {
  const { x: cx, z: cz } = CITY;

  // --- Plaza: cobblestones laid in rings around a three-tier fountain ---
  batch.cyl(17.4, 17.6, 0.1, 48, 0x7d7468, cx, 0.0, cz);
  const stoneGeo = new THREE.CylinderGeometry(0.3, 0.32, 0.1, 7);
  const stones: THREE.Matrix4[] = [],
    tints: THREE.Color[] = [];
  const m = new THREE.Matrix4();
  const addStone = (x: number, z: number, s = 1) => {
    // sit on the terrain and tilt with it, so stones never float or poke out on slopes
    const h = heightAt(x, z),
      e = 0.3;
    const n = new THREE.Vector3(
      heightAt(x - e, z) - heightAt(x + e, z),
      2 * e,
      heightAt(x, z - e) - heightAt(x, z + e),
    ).normalize();
    const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    const q = tilt.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6));
    m.compose(
      new THREE.Vector3(x, h + 0.035 + rng() * 0.015, z),
      q,
      new THREE.Vector3(s * range(0.95, 1.15), 0.7, s * range(0.95, 1.15)),
    );
    stones.push(m.clone());
    tints.push(new THREE.Color().setHSL(0.07 + range(-0.025, 0.025), range(0.1, 0.2), range(0.4, 0.52)));
  };
  for (let r = 4.2; r < 17; r += 0.62) {
    const n = Math.floor((Math.PI * 2 * r) / 0.62);
    const off = rng();
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * Math.PI * 2;
      addStone(cx + Math.cos(a) * r, cz + Math.sin(a) * r);
    }
  }
  // cobbled streets out of the plaza
  for (const ang of [-Math.PI / 2, Math.PI / 2, Math.PI - 0.5, -0.3]) {
    for (let r = 17; r < 44; r += 0.62) {
      for (let k = -3; k <= 3; k++) {
        const px = cx + Math.cos(ang) * r - Math.sin(ang) * k * 0.62 + range(-0.08, 0.08);
        const pz = cz + Math.sin(ang) * r + Math.cos(ang) * k * 0.62 + range(-0.08, 0.08);
        if (Math.abs(heightAt(px, pz)) > 0.6) continue;
        addStone(px, pz, 0.95);
      }
    }
  }
  const cobble = new THREE.InstancedMesh(
    stoneGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
    stones.length,
  );
  stones.forEach((mm, i) => {
    cobble.setMatrixAt(i, mm);
    cobble.setColorAt(i, tints[i]);
  });
  cobble.receiveShadow = true;
  scene.add(cobble);

  // fountain
  const FST = 0xa39a8c,
    FST2 = 0xb8ad9c;
  batch.solidCyl(3.6, 3.8, 0.9, 32, FST, cx, 0.45, cz);
  batch.cyl(3.15, 3.15, 0.1, 32, 0x2a4f58, cx, 0.3, cz); // dark basin floor under the water
  // the rim is a hollow ring so the water inside shows
  batch.add(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(3.12, 0.84),
        new THREE.Vector2(3.8, 0.84),
        new THREE.Vector2(3.8, 1.05),
        new THREE.Vector2(3.12, 1.05),
        new THREE.Vector2(3.12, 0.84),
      ],
      48,
    ),
    FST2,
    { x: cx, y: 0, z: cz },
  );
  batch.add(new THREE.TorusGeometry(3.72, 0.09, 6, 48).rotateX(Math.PI / 2), FST2, { x: cx, y: 0.84, z: cz });
  // carved panels around the basin wall
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    batch.box(0.16, 0.66, 0.12, FST2, cx + Math.sin(a) * 3.78, 0.45, cz + Math.cos(a) * 3.78, a);
  }
  batch.cyl(0.55, 0.75, 2.2, 10, 0xa39a8c, cx, 1.9, cz);
  batch.cyl(1.7, 0.6, 0.45, 24, FST, cx, 3.1, cz);
  batch.add(new THREE.TorusGeometry(1.7, 0.07, 6, 32).rotateX(Math.PI / 2), FST2, { x: cx, y: 3.32, z: cz });
  batch.cyl(0.25, 0.35, 1.1, 10, FST, cx, 3.8, cz);
  batch.cyl(0.7, 0.25, 0.3, 16, FST, cx, 4.4, cz);
  batch.add(new THREE.SphereGeometry(0.22, 12, 8), 0xd4af37, { x: cx, y: 4.7, z: cz });
  // the spray column is solid to the camera: conversation shots by the rim must not cut into the water
  staticCylinder(cx, 2.9, cz, 2.4, 3.3);
  fountainSpout.set(cx, 5.3, cz);

  // living water: three pools and the sheets pouring between them
  const pool = (r: number, y: number, impact: number) => {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2),
      waterSurfaceMaterial({ radius: r, impact }),
    );
    (m.material as THREE.ShaderMaterial).uniforms.uCenter.value.set(cx, y, cz);
    m.position.set(cx, y, cz);
    m.renderOrder = 2;
    scene.add(m);
  };
  pool(3.14, 0.93, 2.45);
  pool(1.62, 3.355, 1.15);
  pool(0.64, 4.57, 0.0);
  const falls = waterFallMaterial(1.6);
  for (const [r0, y0, r1, y1, segs] of [
    [0.05, 5.35, 0.55, 4.58, 24],
    [0.72, 4.58, 1.15, 3.36, 32],
    [1.76, 3.38, 2.45, 0.94, 48],
  ]) {
    const sheet = pourSheet(r0, y0, r1, y1, falls, segs);
    sheet.position.set(cx, 0, cz);
    scene.add(sheet);
  }
  // the jet rising out of the gilded spout
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.55, 8, 1, true), falls);
  jet.position.set(cx, 5.08, cz);
  jet.rotation.x = Math.PI; // streaks run upwards
  jet.renderOrder = 3;
  scene.add(jet);
  fountainSplash.push([cx, 0.96, cz, 2.45], [cx, 3.38, cz, 1.15]);
  reserve(cx, cz, 5);

  // --- Houses around the plaza, leaving the four streets open ---
  const gaps = [-Math.PI / 2, Math.PI / 2, Math.PI - 0.5, -0.3];
  const free = (a: number, width: number) =>
    !gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < width);
  const inner = 15;
  for (let i = 0; i < inner; i++) {
    const a = (i / inner) * Math.PI * 2 + 0.1;
    if (!free(a, 0.3)) continue;
    const r = 25 + range(-0.6, 0.8);
    const x = cx + Math.cos(a) * r,
      z = cz + Math.sin(a) * r;
    // two of the houses can be entered: the tavern and a family cottage
    if (i === 5) {
      const R = 26.5,
        tx = cx + Math.cos(a) * R,
        tz = cz + Math.sin(a) * R;
      tavern(tx, tz, Math.atan2(cx - tx, cz - tz), smokeSpots);
      continue;
    }
    if (i === 2) {
      const R = 26,
        tx = cx + Math.cos(a) * R,
        tz = cz + Math.sin(a) * R;
      cottage(tx, tz, Math.atan2(cx - tx, cz - tz), smokeSpots);
      continue;
    }
    house(
      x,
      z,
      Math.atan2(cx - x, cz - z) + range(-0.06, 0.06),
      range(5.2, 6.4),
      range(4.6, 5.4),
      rng() < 0.75 ? 2 : 1,
      i % 3 === 0,
    );
  }
  const outer = 22;
  for (let i = 0; i < outer; i++) {
    const a = (i / outer) * Math.PI * 2 + 0.07;
    if (!free(a, 0.22)) continue;
    const r = 36 + range(-1, 1.5);
    const x = cx + Math.cos(a) * r,
      z = cz + Math.sin(a) * r;
    // outer houses face the street behind them, alternating
    const face = i % 2 ? Math.atan2(cx - x, cz - z) : Math.atan2(x - cx, z - cz);
    house(x, z, face + range(-0.08, 0.08), range(4.8, 6), range(4.4, 5.2), rng() < 0.5 ? 2 : 1);
  }

  // lamps and bunting around the plaza
  const lamps: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const x = cx + Math.cos(a) * 15.5,
      z = cz + Math.sin(a) * 15.5;
    lampPost(x, z, i % 2 === 0);
    lamps.push(new THREE.Vector3(x, 3.5, z));
  }
  for (let i = 0; i < lamps.length; i++) bunting(lamps[i], lamps[(i + 1) % lamps.length], 0.7);
  for (let i = 0; i < 4; i++) bunting(lamps[i], new THREE.Vector3(cx, 5.2, cz), 0.4);

  // benches facing the fountain, trees in planters
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    bench(cx + Math.cos(a) * 9.5, cz + Math.sin(a) * 9.5, Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI);
  }
  for (const a of [0.55, 2.6, 3.7, 5.3]) planterTree(cx + Math.cos(a) * 19.5, cz + Math.sin(a) * 19.5);

  // market stalls, notice board, cart
  stall(cx - 9, cz + 8, 0.6, 0xc0392b);
  stall(cx + 9, cz + 8, -0.6, 0x2e86c1);
  stall(cx + 10, cz - 7, -2.4, 0x27ae60);
  batch.solidBox(1.8, 1.4, 0.15, 0x7a5636, cx + 6, 1.7, cz - 11, 0.3);
  for (const sx of [-0.8, 0.8]) batch.box(0.14, 2.4, 0.14, TIMBER, cx + 6 + sx * 0.95, 1.2, cz - 11 - sx * 0.3, 0.3);
  for (let i = 0; i < 4; i++)
    batch.box(
      0.35,
      0.45,
      0.02,
      0xf1e6c8,
      cx + 5.4 + (i % 2) * 0.6 + (i > 1 ? 0.2 : 0),
      1.9 - (i > 1 ? 0.5 : 0),
      cz - 10.88,
      0.3,
    );
  // hay cart
  const kx = cx - 12,
    kz = cz + 14;
  batch.solidBox(2.4, 0.5, 1.4, 0x7a5636, kx, 0.9, kz, 0.4);
  batch.box(2.1, 0.7, 1.2, 0xe0c060, kx, 1.45, kz, 0.4);
  for (const [sx, sz] of [
    [-0.8, 0.75],
    [0.8, 0.75],
    [-0.8, -0.75],
    [0.8, -0.75],
  ]) {
    const wx = kx + Math.cos(0.4) * sx + Math.sin(0.4) * sz,
      wz = kz - Math.sin(0.4) * sx + Math.cos(0.4) * sz;
    batch.add(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 12), 0x4a3426, { x: wx, y: 0.45, z: wz }, [
      0,
      0.4,
      Math.PI / 2,
    ]);
  }

  // blacksmith forge (east): stone forge with glowing coals, anvil, chimney
  const fx = cx + 18,
    fz = cz - 4;
  batch.solidBox(3, 2.2, 2.4, 0x6e655c, fx + 1.5, 1.1, fz);
  batch.box(1.4, 0.9, 0.1, hdr(0xff6a1a, 3.2), fx + 1.5, 0.9, fz - 1.22, 0, true);
  batch.box(1.2, 3, 1.2, STONE_DARK, fx + 2.2, 3.4, fz + 0.4);
  smokeSpots.push(new THREE.Vector3(fx + 2.2, 5, fz + 0.4));
  batch.box(0.9, 0.35, 0.4, 0x3a3a3f, fx - 1.2, 0.85, fz + 1);
  batch.box(0.4, 0.7, 0.3, 0x4a3426, fx - 1.2, 0.35, fz + 1);
  batch.roof(5, 4, 1.4, 0x6e4a3a, fx + 0.4, 3.0, fz, Math.PI / 2);
  for (const [px, pz] of [
    [-1.6, -1.8],
    [-1.6, 1.8],
  ])
    batch.box(0.2, 3, 0.2, TIMBER, fx + px, 1.5, fz + pz);
  flame(fx + 1.5, 2.2, fz, true, 1.4);

  // healer's pavilion (west): open-sided striped canopy on carved posts, a table of remedies
  const hx = cx - 20,
    hz = cz - 1;
  const R = 3.4,
    postH = 2.5;
  const LILAC = 0xb8a8d8,
    CREAM = 0xf3ead8,
    TRIMC = 0x6a4a8a;
  for (let i = 0; i < 12; i++) {
    // canopy in alternating stripes
    const seg = new THREE.ConeGeometry(R + 0.3, 1.9, 2, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6);
    batch.add(seg, i % 2 ? LILAC : CREAM, { x: hx, y: postH + 0.95, z: hz });
    // scalloped valance hanging from the rim
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    batch.add(
      new THREE.CircleGeometry(0.55, 10, 0, Math.PI).rotateZ(Math.PI),
      i % 2 ? CREAM : LILAC,
      { x: hx + Math.sin(a) * (R + 0.28), y: postH + 0.02, z: hz + Math.cos(a) * (R + 0.28) },
      [0, a, 0],
    );
  }
  // underside of the canopy (seen from inside)
  const canopyIn = new THREE.ConeGeometry(R + 0.26, 1.86, 24, 1, true);
  const idx = canopyIn.index!.array as Uint16Array;
  for (let i = 0; i < idx.length; i += 3) {
    const t = idx[i];
    idx[i] = idx[i + 2];
    idx[i + 2] = t;
  }
  canopyIn.computeVertexNormals();
  batch.add(canopyIn, 0x9a8ab8, { x: hx, y: postH + 0.94, z: hz });
  batch.cyl(R + 0.32, R + 0.32, 0.12, 24, TRIMC, hx, postH + 0.02, hz);
  batch.cyl(0.12, 0.12, 0.9, 8, TIMBER, hx, postH + 2.2, hz);
  batch.add(new THREE.SphereGeometry(0.2, 10, 8), 0xd4af37, { x: hx, y: postH + 2.75, z: hz });
  batch.box(0.04, 0.5, 0.7, TRIMC, hx, postH + 2.4, hz + 0.37);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = hx + Math.sin(a) * R,
      pz = hz + Math.cos(a) * R;
    batch.cyl(0.09, 0.11, postH, 8, TIMBER, px, postH / 2, pz);
    batch.add(new THREE.SphereGeometry(0.13, 8, 6), 0xd4af37, { x: px, y: postH + 0.12, z: pz });
    staticCylinder(px, postH / 2, pz, postH / 2, 0.12);
  }
  // rug, table with glowing potions, herb bundles, a cot, crates of supplies
  batch.cyl(2.6, 2.6, 0.03, 20, 0x7a3a4a, hx, 0.03, hz);
  batch.cyl(2.2, 2.2, 0.035, 20, 0xc89a5a, hx, 0.035, hz);
  batch.solidBox(2.2, 0.08, 0.9, 0x7a5636, hx - 0.6, 0.85, hz, Math.PI / 2);
  for (const [ox, oz] of [
    [-0.45, -0.9],
    [-0.45, 0.9],
    [-0.75, -0.9],
    [-0.75, 0.9],
  ])
    batch.box(0.08, 0.85, 0.08, TIMBER, hx + ox, 0.42, hz + oz);
  const POTIONS = [0x8bf0c0, 0xff7aa8, 0x7ab8ff, 0xffd166, 0xb388ff];
  for (let i = 0; i < 7; i++) {
    const px = hx - 0.6 + range(-0.3, 0.3),
      pz = hz - 0.85 + i * 0.28;
    const c = POTIONS[i % POTIONS.length];
    batch.add(new THREE.SphereGeometry(0.09, 8, 6), hdr(c, 1.8), { x: px, y: 0.98, z: pz }, undefined, undefined, true);
    batch.cyl(0.025, 0.03, 0.1, 6, 0xd8e8f0, px, 1.1, pz);
    batch.cyl(0.03, 0.03, 0.03, 6, 0x6a4a2e, px, 1.16, pz);
  }
  batch.box(0.4, 0.06, 0.3, 0xf1e6c8, hx - 0.65, 0.92, hz + 0.65, 0.3);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 1.2 + Math.PI * 0.9;
    const bx = hx + Math.sin(a) * (R - 0.4),
      bz = hz + Math.cos(a) * (R - 0.4);
    batch.box(0.02, 0.4, 0.02, 0x3a2a1e, bx, postH - 0.2, bz);
    batch.add(new THREE.ConeGeometry(0.12, 0.45, 6).rotateX(Math.PI), pick([0x6a9a3a, 0x8aa84a, 0xa86a3a]), {
      x: bx,
      y: postH - 0.55,
      z: bz,
    });
  }
  batch.solidBox(0.9, 0.45, 2.0, 0x7a5636, hx - 2.1, 0.25, hz + 0.6, 0.15);
  batch.box(0.85, 0.12, 1.9, 0xf3ead8, hx - 2.1, 0.52, hz + 0.6, 0.15);
  batch.box(0.6, 0.15, 0.35, 0xe9e2f5, hx - 2.1, 0.62, hz - 0.1, 0.15);
  batch.solidBox(0.7, 0.7, 0.7, 0xb58a4f, hx + 0.2, 0.35, hz - 2.4, 0.4);
  batch.box(0.55, 0.55, 0.55, 0xa07a44, hx + 0.25, 1.0, hz - 2.4, 0.9);
  reserve(hx, hz, R + 0.6);

  // archways where roads enter town
  gate(cx, cz - 44, 0, 0x8e1f2b);
  gate(cx, cz + 44, 0, 0x2c4a8a);

  // --- Countryside: windmill, wheat, vegetable rows, pasture ---
  windmill(46, 96);
  wheatField(30, 92, 14, 9, 0.15);
  wheatField(58, 78, 10, 12, -0.3);
  cropRows(22, 104, 5, 10, 0x3f8f3a, 0.28);
  cropRows(40, 110, 4, 8, 0xe07a2a, 0.36);
  fence([
    [-56, 74],
    [-28, 74],
    [-28, 100],
    [-56, 100],
  ]);
  reserve(-42, 87, 16);
}

/** Things in town that animate every frame. */
export function updateTown(dt: number) {
  if (windmillBlades) windmillBlades.rotation.z += dt * 0.5;
}
