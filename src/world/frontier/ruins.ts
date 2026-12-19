import * as THREE from 'three';
import { batch, hdr, stoneBatch } from '../../core/batch';
import { staticBox, staticCylinder } from '../../core/physics';
import { range, rng, pick, fbm } from '../../core/math';
import { reserve } from '../nature';
import { flame } from '../structures';
import { RUINS } from '../layout';
import { frontierSpots } from './spots';
import { WOOD_D, BONE, gy, minY, V, line, qY, alongX, rubble, brazier, greenFlame, banner, propBox } from './props';

const ST = [0x8a857b, 0x938d82, 0x7f7a71, 0x8c887f];
const TRIM = 0x9a948a,
  DARK = 0x1e1a18,
  IVY = [0x3d6b2e, 0x4a7a35, 0x355e28];
const st = () => pick(ST);

/** Ivy: flattened leafy clumps hugging a face, with a few hanging strands. */
function ivy(x: number, y0: number, z: number, rot: number, h: number, w: number) {
  batch.add(new THREE.IcosahedronGeometry(1, 1), pick(IVY), { x, y: y0 + h / 2, z }, [0, rot, 0], {
    x: w / 2,
    y: h / 2,
    z: 0.18,
  });
  for (let i = 0; i < 3; i++) {
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const lx = range(-w / 2, w / 2);
    const px = x + lx * c,
      pz = z - lx * s;
    batch.add(
      new THREE.IcosahedronGeometry(1, 0),
      pick(IVY),
      { x: px, y: y0 + h * range(0.5, 1.05), z: pz },
      [0, rot, 0],
      { x: range(0.3, 0.6), y: range(0.4, 0.8), z: 0.14 },
    );
  }
}

export function buildRuins() {
  const { x: RX, z: RZ } = RUINS;
  const TX = RX - 3,
    TZ = RZ - 2; // the tower
  const Ro = 5.4,
    T = 1.1,
    Ri = Ro - T,
    Rm = Ro - T / 2;
  const y0 = minY(TX, TZ, Ro) - 0.35;
  let floorY = -Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    floorY = Math.max(floorY, gy(TX + Math.cos(a) * Ri * 0.8, TZ + Math.sin(a) * Ri * 0.8));
  }
  floorY = Math.max(floorY, gy(TX, TZ)) + 0.12;
  const D = Math.atan2(-42 - TZ, -214 - TX); // doorway faces the road in from the east
  const angD = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const ring = (a: number, r: number): [number, number] => [TX + Math.cos(a) * r, TZ + Math.sin(a) * r];
  const tang = (a: number) => alongX(0, 0, -Math.sin(a), Math.cos(a));

  // stair + ledge layout (inside, along the wall, turning away from the door)
  const STEPS = 14,
    RISE = 0.34,
    DA = 0.2,
    A0 = D + 0.72;
  const ledgeY = floorY + STEPS * RISE;
  const L0 = A0 + STEPS * DA,
    L1 = L0 + 1.25;
  const breach = (L0 + L1) / 2; // the wall broke away above the ledge: a lookout

  // --- the tower wall: segments with a jagged, broken top ---
  const N = 26;
  let crown = { a: 0, top: -Infinity };
  for (let i = 0; i < N; i++) {
    const a = D + ((i + 0.5) / N) * Math.PI * 2;
    const k = Math.exp(-((angD(a, breach) / 0.55) ** 2));
    const k2 = Math.exp(-((angD(a, breach - 2.0) / 0.4) ** 2)); // a second, smaller collapse
    let h = 14.2 - (14.2 - (ledgeY - floorY) - 1.25) * k - 3.2 * k2 + fbm(i * 0.9, 3.3) * 2.2;
    h = Math.max(h, ledgeY - floorY + 1.1);
    const top = floorY + h;
    const [px, pz] = ring(a, Rm);
    const w = (2 * Math.PI * Ro) / N + 0.12;
    const r2 = tang(a);
    const isDoor = i === 0 || i === N - 1;
    if (!isDoor && top > crown.top && angD(a, breach) > 1.2) crown = { a, top };
    const bottom = y0 - 0.4;
    if (isDoor) {
      const lintel = floorY + 3.3;
      stoneBatch.box(w, top - lintel, T, st(), px, (lintel + top) / 2, pz, r2);
      staticBox(px, (lintel + top) / 2, pz, w / 2, (top - lintel) / 2, T / 2, qY(r2));
    } else {
      stoneBatch.box(w, top - bottom, T, st(), px, (bottom + top) / 2, pz, r2);
      staticBox(px, (bottom + top) / 2, pz, w / 2, (top - bottom) / 2, T / 2, qY(r2));
    }
    // jagged crown: a smaller stone or two left standing on top
    if (rng() < 0.7) {
      const [qx, qz] = ring(a + range(-0.05, 0.05), Rm + range(-0.15, 0.15));
      const hh = range(0.3, 0.9);
      stoneBatch.box(
        w * range(0.4, 0.8),
        hh,
        T * range(0.6, 0.9),
        st(),
        qx,
        top + hh / 2 - 0.05,
        qz,
        r2 + range(-0.1, 0.1),
      );
    }
    // corbels and merlons survive only where the wall is near full height
    if (h > 13.2) {
      const [cx, cz] = ring(a, Ro + 0.25);
      stoneBatch.box(w, 0.6, 0.6, TRIM, cx, floorY + 12.7, cz, r2);
      if (i % 2 === 0) {
        const [mx, mz] = ring(a, Ro + 0.05);
        stoneBatch.box(w * 0.8, 1.1, 0.7, st(), mx, top + 0.5, mz, r2);
      }
    }
    // battered plinth and a string course
    const [bx, bz] = ring(a, Ro + 0.3);
    if (!isDoor) stoneBatch.box(w + 0.2, 1.4, 0.9, TRIM, bx, y0 + 0.55, bz, r2);
    if (h > 7.4) {
      const [sx, sz] = ring(a, Ro + 0.08);
      stoneBatch.box(w + 0.05, 0.3, 0.35, TRIM, sx, floorY + 7.0, sz, r2);
    }
    // arrow slits
    if (!isDoor && i % 4 === 1) {
      for (const sy of [2.6, 8.8]) {
        if (sy + 1 > h) continue;
        const [lx, lz] = ring(a, Ro + 0.02);
        batch.box(0.2, 1.3, 0.08, DARK, lx, floorY + sy, lz, r2);
      }
    }
    // ivy creeping up the outside
    if (rng() < 0.4) {
      const [vx, vz] = ring(a, Ro + 0.12);
      ivy(vx, y0 + 0.5, vz, r2, Math.min(h - 0.5, range(3, 8)), w * 1.1);
    }
  }
  // doorway: jambs, a broken arch, threshold
  for (const s of [-1, 1]) {
    const a = D + s * 0.27;
    const [jx, jz] = ring(a, Ro + 0.15);
    stoneBatch.box(0.6, 3.6, 1.0, TRIM, jx, floorY + 1.6, jz, tang(a));
  }
  {
    const [lx, lz] = ring(D, Ro + 0.2);
    stoneBatch.box(2.9, 0.55, 0.9, TRIM, lx, floorY + 3.55, lz, tang(D));
    const [kx, kz] = ring(D, Ro + 0.35);
    stoneBatch.box(0.5, 0.75, 0.5, TRIM, kx, floorY + 3.75, kz, tang(D));
    const [hx, hz] = ring(D, Rm);
    stoneBatch.box(2.4, floorY - y0 + 0.4, T + 0.3, TRIM, hx, (floorY + y0 - 0.4) / 2 + 0.01, hz, tang(D));
  }
  // interior floor of flagstones
  stoneBatch.cyl(Ri + 0.05, Ri + 0.05, floorY - y0 + 0.4, 20, 0x857f76, TX, (floorY + y0 - 0.4) / 2, TZ);
  staticCylinder(TX, (floorY + y0 - 0.4) / 2, TZ, (floorY - y0 + 0.4) / 2, Ri + 0.05);
  // the stair, hugging the inner wall
  for (let k = 0; k < STEPS; k++) {
    const a = A0 + (k + 0.5) * DA;
    const [px, pz] = ring(a, Ri - 0.72);
    const h = (k + 1) * RISE;
    const wdt = (Ri - 0.72) * DA + 0.12;
    stoneBatch.box(wdt, h, 1.45, k % 2 ? TRIM : 0x908a80, px, floorY + h / 2, pz, tang(a));
    staticBox(px, floorY + h / 2, pz, wdt / 2, h / 2, 0.72, qY(tang(a)));
  }
  // the ledge: a broad stone walk on corbels, looking out through the breach
  const LS = 6;
  for (let k = 0; k < LS; k++) {
    const a = L0 + ((k + 0.5) / LS) * (L1 - L0);
    const [px, pz] = ring(a, Ri - 0.8);
    const wdt = (Ri - 0.8) * ((L1 - L0) / LS) + 0.14;
    stoneBatch.box(wdt, 0.45, 1.6, 0x908a80, px, ledgeY - 0.225, pz, tang(a));
    staticBox(px, ledgeY - 0.225, pz, wdt / 2, 0.225, 0.8, qY(tang(a)));
    // low lip along the inner edge so nothing tumbles off
    const [ix, iz] = ring(a, Ri - 1.5);
    const lw = (Ri - 1.5) * ((L1 - L0) / LS) + 0.06;
    stoneBatch.box(lw, 0.5, 0.25, TRIM, ix, ledgeY + 0.25, iz, tang(a));
    staticBox(ix, ledgeY + 0.25, iz, lw / 2, 0.25, 0.13, qY(tang(a)));
    const [cx, cz] = ring(a, Ri - 0.35);
    stoneBatch.box(0.4, 0.7, 0.7, TRIM, cx, ledgeY - 0.75, cz, tang(a));
  }
  {
    const [lx, lz] = ring(breach, Ri - 0.8);
    frontierSpots.ruinsLedge = new THREE.Vector3(lx, ledgeY, lz);
  }
  // old joist sockets and a broken beam high inside
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    if (angD(a, breach) < 0.7) continue;
    const [sx, sz] = ring(a, Ri - 0.01);
    batch.box(0.3, 0.3, 0.08, DARK, sx, floorY + 9.0, sz, tang(a));
  }
  {
    const a = breach + Math.PI;
    const [ax, az] = ring(a, Ri - 0.1),
      [bx, bz] = ring(a + 0.25, Ri - 2.6);
    line(V(ax, floorY + 9.0, az), V(bx, floorY + 8.3, bz), 0.14, 0x4a3a2a, 4);
  }
  // a cold hearth brazier inside, normal fire
  {
    const a = A0 - 1.35;
    const [bx, bz] = ring(a, Ri - 1.0);
    const fy = brazier(bx, bz, 0.95, floorY);
    flame(bx, fy, bz, true, 1.1);
  }
  // tattered standard still flying from the highest stretch
  {
    const [fx, fz] = ring(crown.a, Rm);
    banner(fx, fz, tang(crown.a), 0x3e4a3a, 3.4, 1.0, 2.2, 'none', crown.top - 0.3);
  }
  reserve(TX, TZ, Ro + 1.5);

  // --- rubble spilling out of the breach ---
  {
    const [cx, cz] = ring(breach, Ro + 3.2);
    rubble(stoneBatch, cx, cz, 3.6, 34, ST);
    for (let i = 0; i < 7; i++) {
      const [px, pz] = ring(breach + range(-0.5, 0.5), Ro + range(1.2, 6.5));
      const s = range(0.6, 1.1);
      stoneBatch.add(
        new THREE.BoxGeometry(1.15 * s, 0.58 * s, 0.9 * s),
        st(),
        { x: px, y: gy(px, pz) + 0.2 * s, z: pz },
        [range(-0.4, 0.4), rng() * 6, range(-0.4, 0.4)],
      );
    }
    reserve(cx, cz, 4);
    const [p2x, p2z] = ring(breach - 2.0, Ro + 2.2);
    rubble(stoneBatch, p2x, p2z, 2.2, 16, ST);
  }

  // --- curtain-wall fragments running out from the tower ---
  const wallRun = (a: number, r0: number, r1: number, hs: number[], thick = 1.5, gapAt = -1) => {
    const [ax, az] = ring(a, r0),
      [bx, bz] = ring(a, r1);
    const n = hs.length;
    const r2 = alongX(ax, az, bx, bz);
    const seg = (r1 - r0) / n;
    for (let i = 0; i < n; i++) {
      if (i === gapAt) continue;
      const t = (i + 0.5) / n;
      const px = ax + (bx - ax) * t,
        pz = az + (bz - az) * t;
      const by = minY(px, pz, 1) - 0.4;
      const h = hs[i];
      stoneBatch.box(seg + 0.04, h + 0.4, thick, st(), px, by + (h + 0.4) / 2, pz, r2);
      staticBox(px, by + (h + 0.4) / 2, pz, seg / 2, (h + 0.4) / 2, thick / 2, qY(r2));
      // the remains of a parapet on the tallest blocks
      if (h > 4.5) {
        const nx = Math.sin(r2),
          nz = Math.cos(r2);
        for (const o of [-1, 1])
          stoneBatch.box(
            0.8,
            0.9,
            0.45,
            st(),
            px + nx * o * (thick / 2 - 0.2),
            by + h + 0.85,
            pz + nz * o * (thick / 2 - 0.2),
            r2,
          );
      }
      if (rng() < 0.45)
        ivy(
          px + Math.sin(r2) * (thick / 2 + 0.1),
          by + 0.4,
          pz + Math.cos(r2) * (thick / 2 + 0.1),
          r2,
          Math.min(h, range(1.5, 3.5)),
          seg,
        );
      // fallen blocks at its foot
      if (rng() < 0.6) {
        const side = rng() < 0.5 ? -1 : 1;
        const fx = px + Math.sin(r2) * side * range(1.4, 2.4),
          fz = pz + Math.cos(r2) * side * range(1.4, 2.4);
        stoneBatch.add(new THREE.BoxGeometry(1.0, 0.55, 0.8), st(), { x: fx, y: gy(fx, fz) + 0.15, z: fz }, [
          range(-0.3, 0.3),
          rng() * 6,
          range(-0.3, 0.3),
        ]);
      }
    }
    reserve((ax + bx) / 2, (az + bz) / 2, (r1 - r0) / 2 + 1.5);
  };
  wallRun(D + 1.9, Ro - 0.3, 17, [6.2, 5.8, 4.9, 4.1, 2.6, 3.1, 1.6, 0.9]);
  wallRun(D - 1.75, Ro - 0.3, 15.5, [5.5, 4.6, 2.2, 3.6, 3.0, 1.4], 1.5, 2);
  // an old gate on the road in: two pillars, the lintel fallen beside them
  {
    const [gx, gz] = ring(D, 14);
    const r2 = tang(D);
    const lx = Math.cos(r2),
      lz = -Math.sin(r2),
      rx = Math.sin(r2),
      rz = Math.cos(r2);
    const hs = [4.6, 3.1];
    [-1, 1].forEach((o, i) => {
      const px = gx + lx * o * 2.3,
        pz = gz + lz * o * 2.3;
      const by = minY(px, pz, 0.8) - 0.4;
      stoneBatch.box(1.3, hs[i] + 0.4, 1.3, st(), px, by + (hs[i] + 0.4) / 2, pz, r2);
      stoneBatch.box(1.6, 0.6, 1.6, TRIM, px, by + 0.6, pz, r2);
      staticBox(px, by + (hs[i] + 0.4) / 2, pz, 0.65, (hs[i] + 0.4) / 2, 0.65, qY(r2));
      if (i === 0) stoneBatch.box(1.5, 0.4, 1.5, TRIM, px, by + hs[i] + 0.55, pz, r2);
      if (i === 0) ivy(px + rx * 0.7, by + 0.4, pz + rz * 0.7, r2, 3.2, 1.2);
    });
    const fx = gx + lx * 3.6 + rx * 1.2,
      fz = gz + lz * 3.6 + rz * 1.2;
    stoneBatch.add(new THREE.BoxGeometry(4.6, 0.6, 0.9), TRIM, { x: fx, y: gy(fx, fz) + 0.18, z: fz }, [
      0.08,
      r2 + 1.2,
      0.1,
    ]);
    propBox(fx, gy(fx, fz) + 0.3, fz, 2.3, 0.3, 0.45, r2 + 1.2);
    rubble(stoneBatch, gx + lx * 2.3, gz + lz * 2.3, 1.6, 8, ST);
    reserve(gx, gz, 4);
  }
  // a worn step up to the threshold
  {
    const [sx, sz] = ring(D, Ro + 0.95);
    const g = gy(sx, sz);
    const top = Math.max(g + 0.05, (floorY + g) / 2);
    stoneBatch.box(2.4, top - g + 0.5, 0.9, TRIM, sx, (top + g - 0.5) / 2, sz, tang(D));
    staticBox(sx, (top + g - 0.5) / 2, sz, 1.2, (top - g + 0.5) / 2, 0.45, qY(tang(D)));
  }

  // --- braziers with ghostly green fire flanking the doorway ---
  for (const s of [-1, 1]) {
    const [bx, bz] = ring(D + s * 0.42, Ro + 2.4);
    const fy = brazier(bx, bz, 1.15);
    greenFlame(bx, fy, bz, s === 1, 1.15);
    reserve(bx, bz, 0.8);
  }
  // bones and a broken shield: the garrison that did not leave
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2,
      r = range(Ro + 1.5, 14);
    const [bx, bz] = ring(a, r);
    if (angD(a, D) < 0.3) continue;
    const by = gy(bx, bz);
    if (i % 3 === 0) {
      batch.add(new THREE.IcosahedronGeometry(0.15, 1), BONE, { x: bx, y: by + 0.12, z: bz }, [0, rng() * 6, 0], {
        x: 1,
        y: 0.9,
        z: 1.15,
      });
    }
    batch.add(
      new THREE.CylinderGeometry(0.035, 0.035, 0.5, 5).rotateZ(Math.PI / 2),
      BONE,
      { x: bx + 0.25, y: by + 0.04, z: bz },
      [0, rng() * 6, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5).rotateZ(Math.PI / 2),
      BONE,
      { x: bx - 0.1, y: by + 0.04, z: bz + 0.2 },
      [0, rng() * 6, 0],
    );
  }
  {
    const [sx, sz] = ring(D - 0.9, Ro + 3);
    batch.add(
      new THREE.CylinderGeometry(0.45, 0.45, 0.06, 10),
      0x4a5a6a,
      { x: sx, y: gy(sx, sz) + 0.12, z: sz },
      [0.25, 0.7, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8),
      0x8a8a90,
      { x: sx, y: gy(sx, sz) + 0.16, z: sz },
      [0.25, 0.7, 0],
    );
    const [wx, wz] = ring(D - 1.05, Ro + 3.6);
    batch.add(new THREE.BoxGeometry(0.06, 0.02, 1.0), 0x9aa0a8, { x: wx, y: gy(wx, wz) + 0.04, z: wz }, [0, 0.9, 0]);
    batch.add(new THREE.BoxGeometry(0.3, 0.05, 0.06), WOOD_D, { x: wx, y: gy(wx, wz) + 0.05, z: wz }, [0, 0.9, 0]);
  }
  // a dim ghost-light hovering in the doorway
  {
    const [gx, gz] = ring(D, Ri - 0.5);
    batch.box(0.12, 0.12, 0.12, hdr(0x7affb0, 1.6), gx, floorY + 2.6, gz, 0, true);
  }

  // --- spots for the undead garrison ---
  const spot = (a: number, r: number) => {
    const [x, z] = ring(a, r);
    return new THREE.Vector3(x, gy(x, z), z);
  };
  frontierSpots.ruinsPosts.push(
    spot(D, Ro + 5.5),
    spot(D + 1.1, Ro + 6),
    spot(D - 1.0, Ro + 5),
    spot(D + 2.6, Ro + 5),
    new THREE.Vector3(TX, floorY, TZ),
  );
}
