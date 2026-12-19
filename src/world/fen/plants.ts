import * as THREE from 'three';
import { mulberry32 } from '../../core/math';
import { MARSH, roadDistance } from '../layout';
import { W, blocked, gy, nearGroup, rand, rr } from './common';
import { jitter, merge, paint } from './geo';
import { swayingMaterial } from './materials';

/**
 * Marsh plants: reed beds with cattails along the shallows, sedge tufts on the mud banks,
 * lily pads (a few in flower) and duckweed rafts floating on the pools.
 */

function blade(h: number, w: number, bend: number, base: number, tip: number, seed: number) {
  const g = new THREE.PlaneGeometry(w, h, 1, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / h + 0.5;
    p.setXYZ(i, p.getX(i) * (1 - t * 0.92), t * h, t * t * bend);
  }
  g.rotateY(seed * 2.399);
  const out = paint(g, base);
  const c = out.attributes.color as THREE.BufferAttribute,
    sw = out.attributes.aSway as THREE.BufferAttribute,
    q = out.attributes.position;
  const a = new THREE.Color(base),
    b = new THREE.Color(tip),
    m = new THREE.Color();
  for (let i = 0; i < q.count; i++) {
    const t = Math.min(1, Math.max(0, q.getY(i) / h));
    m.copy(a).lerp(b, t * t);
    c.setXYZ(i, m.r, m.g, m.b);
    sw.setX(i, t * t * h * 0.16);
  }
  return out;
}

function reedClump(seed: number, cattails: number, tall: boolean) {
  const r = mulberry32(seed);
  const rn = (a: number, b: number) => a + r() * (b - a);
  const parts: THREE.BufferGeometry[] = [];
  const n = tall ? 16 : 12;
  for (let k = 0; k < n; k++) {
    const a = r() * Math.PI * 2,
      d = Math.sqrt(r()) * (tall ? 0.45 : 0.3);
    const h = tall ? rn(1.3, 2.3) : rn(0.45, 0.85);
    const g = blade(
      h,
      tall ? rn(0.05, 0.08) : rn(0.06, 0.1),
      rn(0.1, 0.5) * h,
      tall ? 0x435226 : 0x56602e,
      tall ? (r() < 0.4 ? 0xb3a466 : 0x8a9448) : 0xa39a5c,
      seed + k,
    );
    parts.push(g.translate(Math.cos(a) * d, -0.25, Math.sin(a) * d));
  }
  for (let k = 0; k < cattails; k++) {
    const a = r() * Math.PI * 2,
      d = rn(0.05, 0.3),
      h = rn(1.6, 2.4);
    const x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      lean = rn(-0.08, 0.08);
    const stem = paint(
      new THREE.CylinderGeometry(0.011, 0.017, h, 3, 1, true)
        .translate(0, h / 2 - 0.25, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
      0x56632f,
    );
    const head = paint(
      new THREE.CylinderGeometry(0.045, 0.042, 0.32, 6)
        .translate(0, h - 0.45, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
      0x4a2c1a,
    );
    const tip = paint(
      new THREE.CylinderGeometry(0.005, 0.007, 0.2, 3, 1, true)
        .translate(0, h - 0.18, 0)
        .rotateZ(lean)
        .translate(x, 0, z),
      0x7a6a4a,
    );
    for (const g of [stem, head, tip]) {
      const q = g.attributes.position,
        sw = g.attributes.aSway as THREE.BufferAttribute;
      for (let i = 0; i < q.count; i++) {
        const t = Math.max(0, q.getY(i) / h);
        sw.setX(i, t * t * h * 0.16);
      }
      parts.push(g);
    }
  }
  return jitter(merge(parts), 0.12, seed);
}

function lilyPadGeometry() {
  const g = new THREE.CircleGeometry(0.34, 12, 0.35, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.getX(i), p.getZ(i));
    p.setY(i, d * d * 0.12 + Math.sin(p.getX(i) * 13) * 0.004);
  }
  g.computeVertexNormals();
  const out = paint(g, 0x4c6a30);
  // paler veins toward the rim
  const c = out.attributes.color as THREE.BufferAttribute,
    q = out.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const k = 0.85 + Math.hypot(q.getX(i), q.getZ(i)) * 0.6;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return out;
}

function lilyFlowerGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    parts.push(
      paint(
        new THREE.SphereGeometry(0.07, 5, 3).scale(0.45, 0.25, 1).translate(0, 0.04, 0.06).rotateX(-0.5).rotateY(a),
        0xffffff,
      ),
    );
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    parts.push(
      paint(
        new THREE.SphereGeometry(0.05, 5, 3).scale(0.45, 0.3, 1).translate(0, 0.06, 0.035).rotateX(-0.9).rotateY(a),
        0xffffff,
      ),
    );
  }
  parts.push(paint(new THREE.SphereGeometry(0.03, 6, 4).translate(0, 0.07, 0), 0xffd36a));
  return merge(parts);
}

function duckweedGeometry(seed: number) {
  const r = mulberry32(seed);
  const g = new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 1; i < p.count; i++) {
    const k = 0.7 + r() * 0.45;
    p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k);
  }
  return jitter(paint(g, 0x6f8a32), 0.25, seed);
}

export function buildPlants() {
  const reeds: THREE.Matrix4[] = [],
    sedges: THREE.Matrix4[] = [],
    pads: THREE.Matrix4[] = [],
    flowers: THREE.Matrix4[] = [],
    weed: THREE.Matrix4[] = [];
  const padTint: THREE.Color[] = [],
    flowerTint: THREE.Color[] = [],
    weedTint: THREE.Color[] = [];
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  const inFen = () => {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * MARSH.r * 1.15;
    return [MARSH.x + Math.cos(a) * d, MARSH.z + Math.sin(a) * d] as const;
  };
  const ok = (x: number, z: number, pad: number) => !blocked(x, z, pad) && roadDistance(x, z) > 3.5;

  // reed beds: clusters of clumps on the waterline
  for (let i = 0; i < 900 && reeds.length < 360; i++) {
    const [cx, cz] = inFen();
    const h = gy(cx, cz);
    if (h < W - 0.55 || h > W + 0.3 || !ok(cx, cz, 0.8)) continue;
    const n = 3 + Math.floor(rand() * 6);
    for (let k = 0; k < n; k++) {
      const x = cx + rr(-2.2, 2.2),
        z = cz + rr(-2.2, 2.2),
        y = gy(x, z);
      if (y < W - 0.7 || y > W + 0.45 || !ok(x, z, 0.6)) continue;
      e.set(rr(-0.08, 0.08), rand() * 6.28, rr(-0.08, 0.08), 'YXZ');
      const s = rr(0.75, 1.25);
      m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * rr(0.85, 1.2), s));
      reeds.push(m.clone());
    }
  }
  // sedge tufts on the mud banks
  for (let i = 0; i < 1400 && sedges.length < 420; i++) {
    const [x, z] = inFen();
    const h = gy(x, z);
    if (h < W - 0.05 || h > W + 1.4 || !ok(x, z, 0.4)) continue;
    const s = rr(0.7, 1.4);
    m.compose(
      new THREE.Vector3(x, h, z),
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
      new THREE.Vector3(s, s, s),
    );
    sedges.push(m.clone());
  }
  // lily pad colonies and duckweed rafts on open water
  for (let i = 0; i < 700 && pads.length < 420; i++) {
    const [cx, cz] = inFen();
    const depth = W - gy(cx, cz);
    if (depth < 0.2 || !ok(cx, cz, 1.6)) continue;
    const n = 4 + Math.floor(rand() * 10);
    for (let k = 0; k < n; k++) {
      const a = rand() * 6.28,
        d = Math.sqrt(rand()) * 2.0;
      const x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      if (W - gy(x, z) < 0.12 || !ok(x, z, 1.2)) continue;
      const s = rr(0.6, 1.5);
      m.compose(
        new THREE.Vector3(x, W + 0.025 + rand() * 0.006, z),
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
        new THREE.Vector3(s, 1, s),
      );
      pads.push(m.clone());
      const v = rr(0.75, 1.15);
      padTint.push(new THREE.Color(v * rr(0.9, 1.15), v, v * rr(0.8, 1.0)));
      if (rand() < 0.07) {
        m.compose(
          new THREE.Vector3(x + rr(-0.08, 0.08), W + 0.035, z + rr(-0.08, 0.08)),
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
          new THREE.Vector3(1, 1, 1).multiplyScalar(rr(0.8, 1.3)),
        );
        flowers.push(m.clone());
        flowerTint.push(new THREE.Color(rand() < 0.5 ? 0xf4f1ea : 0xe9c6d2));
      }
    }
    if (rand() < 0.6) {
      for (let k = 0; k < 3; k++) {
        const x = cx + rr(-4, 4),
          z = cz + rr(-4, 4);
        if (W - gy(x, z) < 0.08 || !ok(x, z, 1.2)) continue;
        m.compose(
          new THREE.Vector3(x, W + 0.02, z),
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
          new THREE.Vector3(rr(0.5, 2.2), 1, rr(0.5, 1.6)),
        );
        weed.push(m.clone());
        const v = rr(0.8, 1.15);
        weedTint.push(new THREE.Color(v, v, v * rr(0.7, 1.0)));
      }
    }
  }

  const sway = swayingMaterial(1, false, 'reeds');
  const flat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], tints?: THREE.Color[]) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((mm, i) => {
      mesh.setMatrixAt(i, mm);
      if (tints) mesh.setColorAt(i, tints[i]);
    });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    nearGroup.add(mesh);
  };
  add(reedClump(11, 3, true), sway, reeds);
  add(reedClump(23, 0, false), sway, sedges);
  add(lilyPadGeometry(), flat, pads, padTint);
  add(lilyFlowerGeometry(), flat, flowers, flowerTint);
  add(duckweedGeometry(5), flat, weed, weedTint);
}
