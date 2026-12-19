import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { staticCylinder } from '../../core/physics';
import { CHAPEL, MARSH, roadDistance } from '../layout';
import { isFree, reserve } from '../nature';
import { W, blocked, farGroup, gy, ignoreCam, rand, rr } from './common';
import { jitter, limb, merge, paint, shadeY, strand } from './geo';
import { swayingMaterial } from './materials';

/**
 * Dead and drowned trees of the fen: gnarled bare oaks (some bearded with moss), weeping willows
 * with curtains of fronds, and broken stumps leaning out of the water. All instanced.
 */

const BARK = 0x4b4138,
  BARK_DARK = 0x3a332d,
  MOSS_A = 0x8a9670,
  MOSS_B = 0x5d6a48;

function gnarledGeometry(seed: number, mossy: boolean) {
  const r = mulberry32(seed * 977 + 13);
  const rn = (a: number, b: number) => a + r() * (b - a);
  const parts: THREE.BufferGeometry[] = [];
  // twisting trunk: offset segments with knots at the joints
  const H = rn(3.8, 4.8);
  const pts: THREE.Vector3[] = [new THREE.Vector3(0, -0.8, 0)];
  let ox = 0,
    oz = 0;
  for (let i = 1; i <= 4; i++) {
    ox += rn(-0.32, 0.32) + 0.05;
    oz += rn(-0.32, 0.32);
    pts.push(new THREE.Vector3(ox, -0.8 + ((H + 0.8) * i) / 4, oz));
  }
  const rad = [0.46, 0.38, 0.3, 0.22, 0.15];
  for (let i = 0; i < 4; i++) {
    parts.push(jitter(limb(pts[i], pts[i + 1], rad[i], rad[i + 1], BARK, 7), 0.2, seed + i));
    if (i > 0)
      parts.push(
        paint(new THREE.DodecahedronGeometry(rad[i] * 1.12, 0).translate(pts[i].x, pts[i].y, pts[i].z), BARK_DARK),
      );
  }
  // buttress roots clawing into the mud
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rn(0, 0.8);
    parts.push(
      limb(
        new THREE.Vector3(Math.cos(a) * 0.2, 0.45, Math.sin(a) * 0.2),
        new THREE.Vector3(Math.cos(a) * rn(1.0, 1.6), -0.35, Math.sin(a) * rn(1.0, 1.6)),
        0.22,
        0.05,
        BARK_DARK,
        5,
      ),
    );
  }
  // forking limbs, crooked and thinning
  const tips: THREE.Vector3[] = [];
  const grow = (a: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, depth: number) => {
    const b = a.clone().addScaledVector(dir, len);
    parts.push(limb(a, b, r0, r0 * 0.62, BARK, depth > 1 ? 6 : 4));
    if (depth === 0) {
      tips.push(b);
      return;
    }
    const n = depth > 1 ? 2 : r() < 0.5 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const side = new THREE.Vector3(rn(-1, 1), 0, rn(-1, 1)).normalize().multiplyScalar(rn(0.45, 0.9));
      const nd = dir
        .clone()
        .add(side)
        .add(new THREE.Vector3(0, rn(-0.25, 0.35), 0))
        .normalize();
      grow(b, nd, len * rn(0.6, 0.78), r0 * 0.62, depth - 1);
    }
    if (depth === 1) tips.push(b);
  };
  const limbs = 3 + Math.floor(r() * 2);
  for (let k = 0; k < limbs; k++) {
    const a = (k / limbs) * Math.PI * 2 + rn(0, 1);
    const from = pts[3 + (k % 2)].clone();
    grow(from, new THREE.Vector3(Math.cos(a), rn(0.5, 1.1), Math.sin(a)).normalize(), rn(1.3, 1.9), 0.13, 2 + (k % 2));
  }
  // bracket fungus shelves on the trunk
  for (let k = 0; k < 3; k++) {
    const t = rn(0.15, 0.6),
      i = Math.floor(t * 4);
    const p = pts[i].clone().lerp(pts[i + 1], t * 4 - i);
    const a = rn(0, Math.PI * 2),
      rr0 = rad[i] * 0.95;
    const g = new THREE.CylinderGeometry(0.2, 0.17, 0.05, 8, 1, false, -Math.PI / 2, Math.PI).rotateY(-a);
    parts.push(paint(g.translate(p.x + Math.cos(a) * rr0, p.y, p.z + Math.sin(a) * rr0), 0xb3a688));
  }
  // a dark hollow
  parts.push(
    paint(
      new THREE.SphereGeometry(0.16, 6, 4)
        .scale(0.8, 1.3, 0.5)
        .translate(pts[1].x + rad[1] * 0.85, pts[1].y + 0.3, pts[1].z),
      0x15110e,
    ),
  );
  // grey beards of moss hanging from the limbs
  if (mossy) {
    tips.forEach((tp, k) => {
      if (r() < 0.45 || tp.y < 2.6) return;
      parts.push(strand(tp, Math.min(rn(0.9, 2.2), tp.y - 0.6), rn(0.12, 0.22), MOSS_A, MOSS_B, seed * 3 + k));
    });
  }
  return shadeY(merge(parts), -0.5, 5, 0.6, 1.08);
}

function willowGeometry(seed: number) {
  const r = mulberry32(seed * 131 + 7);
  const rn = (a: number, b: number) => a + r() * (b - a);
  const parts: THREE.BufferGeometry[] = [];
  const top = new THREE.Vector3(0.35, 2.5, 0.1);
  parts.push(
    jitter(limb(new THREE.Vector3(0, -0.8, 0), new THREE.Vector3(0.15, 1.2, 0.05), 0.72, 0.55, BARK, 9), 0.2, seed),
  );
  parts.push(jitter(limb(new THREE.Vector3(0.15, 1.2, 0.05), top, 0.55, 0.45, BARK, 9), 0.2, seed + 1));
  parts.push(paint(new THREE.DodecahedronGeometry(0.6, 0).translate(0.15, 1.2, 0.05), BARK_DARK));
  parts.push(paint(new THREE.DodecahedronGeometry(0.5, 0).translate(top.x, top.y, top.z), BARK_DARK));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    parts.push(
      limb(
        new THREE.Vector3(Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3),
        new THREE.Vector3(Math.cos(a) * 1.7, -0.4, Math.sin(a) * 1.7),
        0.3,
        0.07,
        BARK_DARK,
        5,
      ),
    );
  }
  const FROND = [0x5d6b38, 0x66733e, 0x52602f, 0x6f7a48];
  // arching limbs, fronds hanging from every point along them
  const n = 5;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rn(-0.3, 0.3);
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const s1 = top
      .clone()
      .addScaledVector(out, rn(0.9, 1.3))
      .add(new THREE.Vector3(0, rn(1.3, 1.9), 0));
    const s2 = s1
      .clone()
      .addScaledVector(out, rn(1.2, 1.6))
      .add(new THREE.Vector3(0, rn(0.2, 0.6), 0));
    const s3 = s2
      .clone()
      .addScaledVector(out, rn(0.9, 1.3))
      .add(new THREE.Vector3(0, -rn(0.5, 0.9), 0));
    parts.push(limb(top, s1, 0.3, 0.2, BARK, 6), limb(s1, s2, 0.2, 0.11, BARK, 5), limb(s2, s3, 0.11, 0.04, BARK, 4));
    for (let j = 0; j < 14; j++) {
      const t = j / 13;
      const p = t < 0.5 ? s1.clone().lerp(s2, t * 2) : s2.clone().lerp(s3, (t - 0.5) * 2);
      p.add(new THREE.Vector3(rn(-0.35, 0.35), rn(-0.1, 0.1), rn(-0.35, 0.35)));
      const len = Math.min(rn(2.2, 4.2), p.y - 0.15);
      const moss = r() < 0.2;
      parts.push(
        strand(
          p,
          len,
          rn(0.28, 0.45),
          moss ? MOSS_A : FROND[(j + k) % 4],
          moss ? MOSS_B : 0x3f4a26,
          seed * 50 + k * 14 + j,
          0.28,
        ),
      );
    }
  }
  return shadeY(merge(parts), -0.5, 6, 0.62, 1.1);
}

function stumpGeometry(seed: number) {
  const r = mulberry32(seed * 71 + 5);
  const g = new THREE.CylinderGeometry(0.3, 0.46, 2.2, 8, 4);
  g.translate(0, 0.3, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  // splintered, slanted top
  const tops = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 1.39) continue;
    const key = `${p.getX(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!tops.has(key)) tops.set(key, (r() - 0.5) * 0.7 + p.getX(i) * 0.6);
    p.setY(i, p.getY(i) + tops.get(key)!);
  }
  g.computeVertexNormals();
  const parts = [jitter(paint(g, BARK), 0.22, seed)];
  for (let k = 0; k < 3; k++) {
    const a = r() * Math.PI * 2;
    parts.push(
      paint(
        new THREE.ConeGeometry(0.06, rn(r, 0.4, 0.8), 4).translate(Math.cos(a) * 0.22, 1.55, Math.sin(a) * 0.22),
        0x6a5c4c,
      ),
    );
  }
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.03, 0.9, 4).rotateZ(1.1).translate(0.45, 0.9, 0.1), BARK_DARK));
  return shadeY(merge(parts), -0.8, 1.6, 0.55, 1.05);
}
const rn = (r: () => number, a: number, b: number) => a + r() * (b - a);

type Kind = 'gnarl0' | 'gnarl1' | 'gnarl2' | 'gnarl3' | 'willow' | 'stump';
const lists: Record<Kind, { m: THREE.Matrix4[]; c: THREE.Color[] }> = {
  gnarl0: { m: [], c: [] },
  gnarl1: { m: [], c: [] },
  gnarl2: { m: [], c: [] },
  gnarl3: { m: [], c: [] },
  willow: { m: [], c: [] },
  stump: { m: [], c: [] },
};

/** Plant one tree (also used by the graveyard). Gets a trunk collider the camera ignores. */
export function addFenTree(kind: Kind, x: number, z: number, scale: number, rotY = rand() * Math.PI * 2, tilt = 0.06) {
  const y = gy(x, z);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-tilt, tilt), rotY, rr(-tilt, tilt), 'YXZ'));
  lists[kind].m.push(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y - 0.05, z),
      q,
      new THREE.Vector3(scale, scale * rr(0.9, 1.15), scale),
    ),
  );
  const v = rr(0.85, 1.1);
  lists[kind].c.push(new THREE.Color(v * rr(0.95, 1.05), v, v * rr(0.9, 1.0)));
  const rad = (kind === 'willow' ? 0.6 : kind === 'stump' ? 0.38 : 0.36) * scale;
  const hh = kind === 'stump' ? 0.9 : 1.6;
  ignoreCam(staticCylinder(x, y + hh - 0.2, z, hh, rad));
  reserve(x, z, (kind === 'willow' ? 3 : kind === 'stump' ? 0.8 : 1.6) * scale);
}

/** Scatter trees through the fen, keeping clear of everything already reserved (paths, chapel, graves). */
export function scatterFenTrees() {
  const tryPlace = (
    n: number,
    attempts: number,
    accept: (x: number, z: number, h: number) => boolean,
    place: (x: number, z: number) => void,
    clear: number,
  ) => {
    for (let i = 0, k = 0; i < attempts && k < n; i++) {
      const a = rand() * Math.PI * 2,
        d = Math.sqrt(rand()) * MARSH.r * 1.08;
      const x = MARSH.x + Math.cos(a) * d,
        z = MARSH.z + Math.sin(a) * d;
      const h = gy(x, z);
      if (
        h > W + 2.2 ||
        blocked(x, z, 1.5) ||
        roadDistance(x, z) < 5 ||
        Math.hypot(x - CHAPEL.x, z - CHAPEL.z) < CHAPEL.r + 6
      )
        continue;
      if (!accept(x, z, h) || !isFree(x, z, clear)) continue;
      place(x, z);
      k++;
    }
  };
  // willows want their feet on the banks
  tryPlace(
    8,
    900,
    (_x, _z, h) => h > W - 0.25 && h < W + 1.2,
    (x, z) => addFenTree('willow', x, z, rr(0.95, 1.3), undefined, 0.05),
    4.5,
  );
  // gnarled dead oaks everywhere, drowned ones lean
  tryPlace(
    46,
    2000,
    () => true,
    (x, z) => {
      const wet = gy(x, z) < W - 0.2;
      addFenTree(
        (['gnarl0', 'gnarl1', 'gnarl2'] as const)[Math.floor(rand() * 3)],
        x,
        z,
        rr(0.8, 1.35),
        undefined,
        wet ? 0.16 : 0.07,
      );
    },
    2.6,
  );
  // broken stumps poking out of the pools
  tryPlace(
    34,
    1500,
    (_x, _z, h) => h < W + 0.3,
    (x, z) => addFenTree('stump', x, z, rr(0.7, 1.3), undefined, 0.35),
    1.2,
  );
}

export function buildTreeMeshes() {
  const wood = swayingMaterial(0.55, true, 'trees');
  const geos: Record<Kind, () => THREE.BufferGeometry> = {
    gnarl0: () => gnarledGeometry(1, true),
    gnarl1: () => gnarledGeometry(2, false),
    gnarl2: () => gnarledGeometry(3, true),
    gnarl3: () => gnarledGeometry(9, false),
    willow: () => willowGeometry(4),
    stump: () => stumpGeometry(5),
  };
  for (const k of Object.keys(lists) as Kind[]) {
    const L = lists[k];
    if (!L.m.length) continue;
    const mesh = new THREE.InstancedMesh(geos[k](), wood, L.m.length);
    L.m.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, L.c[i]);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    farGroup.add(mesh);
  }
}
