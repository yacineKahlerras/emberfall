import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batcher, hdr } from '../../core/batch';
import { mulberry32 } from '../../core/math';

/** Shared pieces for the Barrow of Hollow Rest: its own seeded random stream, materials and props. */

export const rand = mulberry32(0xb4a77e);
export const rr = (a: number, b: number) => a + rand() * (b - a);
export const pickR = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

export const STONE = [0x837d72, 0x7a746a, 0x8a8478, 0x766f64];
export const TRIM = 0x928b7e;
export const FLOOR = 0x6c665c;
export const DARK = 0x0d0b0a;
export const BONE = 0xd6cbb0,
  BONE_D = 0xb3a78c,
  SOCKET = 0x16110d;
export const WOOD = 0x4a3524,
  WOOD_D = 0x30231a,
  IRON = 0x26252a,
  RUST = 0x4a3326;
export const LINEN = [0xb5a88a, 0xa69a7d, 0xc0b498];
export const WAX = 0xe8dcc0;
export const FLAME = hdr(0xffb04a, 4.5);

/**
 * Crypt masonry: like the overworld stone (world-space courses, mortar, per-stone tint) but with
 * square flagstones underfoot, damp dark footings and pale nitre blooming on the walls instead of moss.
 */
export function cryptStoneMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 vSP;\nvarying vec3 vSN;\n' +
      sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
       vSP = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vSN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    sh.fragmentShader =
      `varying vec3 vSP;
      varying vec3 vSN;
      float ch2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(ch2(i), ch2(i + vec2(1, 0)), u.x), mix(ch2(i + vec2(0, 1)), ch2(i + vec2(1, 1)), u.x), u.y);
      }
      ` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
       {
         vec3 an = abs(vSN);
         bool isFlat = an.y > max(an.x, an.z);
         vec2 st = isFlat ? vSP.xz : (an.x > an.z ? vSP.zy : vSP.xy);
         vec2 uv = isFlat ? st / vec2(1.3, 0.95) : st / vec2(0.92, 0.44);
         float row = floor(uv.y);
         uv.x += mod(row, 2.0) * 0.5 + ch2(vec2(row, 7.0)) * 0.35;
         vec2 cell = floor(uv), f = fract(uv);
         vec2 sz = isFlat ? vec2(1.3, 0.95) : vec2(0.92, 0.44);
         float edge = min(min(f.x, 1.0 - f.x) * sz.x, min(f.y, 1.0 - f.y) * sz.y);
         float mortar = smoothstep(0.018, 0.05, edge);
         float bevel = smoothstep(0.02, 0.12, edge);
         float tint = 0.8 + ch2(cell) * 0.34;
         float grain = 0.88 + cn(vSP.xz * 3.1 + vSP.y * 2.3) * 0.24;
         vec3 c = diffuseColor.rgb * tint * grain * (0.74 + 0.26 * bevel);
         c = mix(c * 0.45, c, mortar);
         // worn, darker flagstones along the walking line; cracks
         if (isFlat) c *= 0.92 + cn(vSP.xz * 0.6) * 0.16;
         // damp footings and salt-white nitre creeping out of the joints
         float wall = step(an.y, 0.7);
         float dampK = (1.0 - smoothstep(0.0, 1.5, vSP.y + cn(vSP.xz * 0.7 + vSP.y) * 0.7)) * wall;
         c *= 1.0 - dampK * 0.4;
         float nitre = smoothstep(0.66, 0.86, cn(vec2(vSP.x * 0.8 + vSP.z * 0.8, vSP.y * 0.45))) * wall;
         c = mix(c, vec3(0.62, 0.6, 0.54), nitre * 0.3 * (1.0 - mortar * 0.4));
         float streak = cn(vec2(vSP.x * 2.1 + vSP.z * 2.1, vSP.y * 0.12));
         c *= 1.0 - smoothstep(0.55, 0.85, streak) * 0.22 * wall;
         diffuseColor.rgb = c;
       }`,
      );
  };
  m.customProgramCacheKey = () => 'cryptStone';
  return m;
}

/** A non-indexed copy with one vertex colour, ready to merge with other coloured parts. */
export function painted(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  if (m) g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );

/** A skull looking down +Z, sitting on y = 0 (vertex-coloured, for instancing). */
export function skullGeometry() {
  return mergeGeometries([
    painted(new THREE.SphereGeometry(0.1, 10, 8), BONE, at(0, 0.115, -0.01, 0.92, 0.92, 1.08)),
    painted(new THREE.BoxGeometry(0.115, 0.07, 0.07), BONE, at(0, 0.055, 0.06)),
    painted(new THREE.BoxGeometry(0.09, 0.03, 0.06), BONE_D, at(0, 0.015, 0.06)),
    painted(new THREE.SphereGeometry(0.027, 6, 5), SOCKET, at(-0.037, 0.098, 0.077, 1, 0.85, 0.6)),
    painted(new THREE.SphereGeometry(0.027, 6, 5), SOCKET, at(0.037, 0.098, 0.077, 1, 0.85, 0.6)),
    painted(new THREE.ConeGeometry(0.014, 0.03, 3), SOCKET, at(0, 0.068, 0.093, 1, 1, 0.5, Math.PI)),
    painted(new THREE.BoxGeometry(0.075, 0.012, 0.01), 0x8a7f68, at(0, 0.037, 0.096)),
  ])!;
}

/** A long bone pointing down +Z with its knobbed end at the origin (stacked ossuary walls show only the ends). */
export function boneEndGeometry() {
  return mergeGeometries([
    painted(new THREE.CylinderGeometry(0.026, 0.03, 0.36, 6), BONE_D, at(0, 0, -0.18, 1, 1, 1, Math.PI / 2)),
    painted(new THREE.SphereGeometry(0.042, 7, 5), BONE, at(-0.018, 0, 0, 1, 0.9, 0.8)),
    painted(new THREE.SphereGeometry(0.038, 7, 5), BONE, at(0.022, 0.004, -0.004, 1, 0.9, 0.8)),
  ])!;
}

// ---------- props added piece by piece to a Batcher ----------

/** A loose skull: facing yaw, optionally tipped over. */
export function skull(b: Batcher, x: number, y: number, z: number, yaw: number, s = 1, tip = 0) {
  const e: [number, number, number] = [tip, yaw, tip * 0.5];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, yaw, tip * 0.5, 'YXZ'));
  const p = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(lx, ly, lz)
      .multiplyScalar(s)
      .applyQuaternion(q)
      .add(new THREE.Vector3(x, y, z));
  b.add(new THREE.SphereGeometry(0.1 * s, 9, 7), BONE, p(0, 0.115, -0.01), e, { x: 0.92, y: 0.92, z: 1.08 });
  b.add(new THREE.BoxGeometry(0.115 * s, 0.07 * s, 0.07 * s), BONE, p(0, 0.055, 0.06), e);
  b.add(new THREE.BoxGeometry(0.09 * s, 0.03 * s, 0.06 * s), BONE_D, p(0, 0.015, 0.055), e);
  for (const sx of [-1, 1])
    b.add(new THREE.SphereGeometry(0.027 * s, 5, 4), SOCKET, p(sx * 0.037, 0.098, 0.077), e, { x: 1, y: 0.85, z: 0.6 });
  b.add(new THREE.ConeGeometry(0.014 * s, 0.03 * s, 3), SOCKET, p(0, 0.068, 0.093), [tip + Math.PI, yaw, 0]);
}

/** A long bone lying on the ground. */
export function bone(b: Batcher, x: number, y: number, z: number, yaw: number, len = 0.42, s = 1) {
  const dx = (Math.sin(yaw) * len) / 2,
    dz = (Math.cos(yaw) * len) / 2;
  b.add(new THREE.CylinderGeometry(0.022 * s, 0.026 * s, len, 5), BONE_D, { x, y: y + 0.03 * s, z }, [
    Math.PI / 2,
    yaw,
    0,
  ]);
  for (const k of [-1, 1])
    b.add(
      new THREE.SphereGeometry(0.04 * s, 6, 4),
      BONE,
      { x: x + dx * k, y: y + 0.035 * s, z: z + dz * k },
      [0, yaw, 0],
      { x: 1.2, y: 0.8, z: 0.8 },
    );
}

/** A heap of bones and a skull or two. */
export function bonePile(b: Batcher, x: number, y: number, z: number, r: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * r;
    bone(b, x + Math.cos(a) * d, y + rand() * 0.06, z + Math.sin(a) * d, rand() * 6, rr(0.25, 0.45));
  }
  for (let i = 0; i < Math.max(1, Math.round(n / 5)); i++) {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * r * 0.7;
    skull(b, x + Math.cos(a) * d, y + 0.02, z + Math.sin(a) * d, rand() * 6, rr(0.9, 1.05), rr(-0.4, 0.4));
  }
  // ribs: thin arcs
  for (let i = 0; i < Math.round(n / 4); i++) {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * r;
    b.add(
      new THREE.TorusGeometry(0.13, 0.012, 3, 8, Math.PI * 0.8),
      BONE_D,
      { x: x + Math.cos(a) * d, y: y + 0.02, z: z + Math.sin(a) * d },
      [Math.PI / 2 + rr(-0.2, 0.2), rand() * 6, 0],
    );
  }
}

/** Halo spots for candle flames (one glowing point each), filled in by candle(). */
export const halos: THREE.Vector3[] = [];

/** A candle of height h with a glowing flame and a halo; drips of wax at its foot. */
export function candle(b: Batcher, x: number, y: number, z: number, h = 0.2, r = 0.035) {
  b.cyl(r, r * 1.08, h, 7, WAX, x, y + h / 2, z);
  b.cyl(r * 1.7, r * 2.1, 0.02, 7, 0xd8ccb0, x, y + 0.01, z);
  b.cyl(0.004, 0.004, 0.03, 3, 0x1a1410, x, y + h + 0.012, z);
  b.cone(r * 0.55, r * 2.4, 5, FLAME, x, y + h + r * 1.4, z, true);
  halos.push(new THREE.Vector3(x, y + h + r * 1.5, z));
}

/** A cluster of candles of mixed heights, as left on shelves and altars. */
export function candles(b: Batcher, x: number, y: number, z: number, n: number, spread = 0.18) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2,
      d = i === 0 ? 0 : rr(0.06, spread);
    candle(b, x + Math.cos(a) * d, y, z + Math.sin(a) * d, rr(0.08, 0.3), rr(0.025, 0.045));
  }
}

/** A clay or bronze funerary urn. */
export function urn(
  b: Batcher,
  x: number,
  y: number,
  z: number,
  s = 1,
  color = pickR([0x7a5a3e, 0x6a4a34, 0x5e6a5a, 0x8a6a4a]),
) {
  const pts = [
    [0.0, 0],
    [0.07, 0],
    [0.08, 0.03],
    [0.13, 0.12],
    [0.15, 0.2],
    [0.12, 0.3],
    [0.065, 0.36],
    [0.07, 0.4],
    [0.0, 0.4],
  ].map(([px, py]) => new THREE.Vector2(px * s, py * s));
  b.add(new THREE.LatheGeometry(pts, 9), color, { x, y, z });
  b.cyl(0.075 * s, 0.075 * s, 0.03 * s, 9, 0x4a3a2a, x, y + 0.415 * s, z);
}

/** A wrapped body lying along yaw (local Z), head at +Z. */
export function shroud(b: Batcher, x: number, y: number, z: number, yaw: number, len = 1.6) {
  const c = pickR(LINEN);
  b.add(new THREE.CapsuleGeometry(0.2, len - 0.45, 4, 8), c, { x, y: y + 0.17, z }, [Math.PI / 2, yaw, 0], {
    x: 1.05,
    y: 1,
    z: 0.75,
  });
  const hx = x + Math.sin(yaw) * (len / 2 - 0.08),
    hz = z + Math.cos(yaw) * (len / 2 - 0.08);
  b.add(new THREE.SphereGeometry(0.15, 8, 6), c, { x: hx, y: y + 0.2, z: hz }, [0, yaw, 0], { x: 1, y: 0.95, z: 1.1 });
  // bindings
  for (const t of [-0.3, 0, 0.28]) {
    const bx = x + Math.sin(yaw) * t * len,
      bz = z + Math.cos(yaw) * t * len;
    b.add(new THREE.TorusGeometry(0.2, 0.012, 3, 10), 0x6a5a44, { x: bx, y: y + 0.17, z: bz }, [0, yaw, 0], {
      x: 1.06,
      y: 0.78,
      z: 1,
    });
  }
}

/** A plain wooden coffin (six-sided), lid on, ajar or broken open. Local Z is its length, head at +Z. */
export function coffin(
  b: Batcher,
  x: number,
  y: number,
  z: number,
  yaw: number,
  state: 'shut' | 'ajar' | 'broken',
  tilt = 0,
) {
  const shape = new THREE.Shape([
    new THREE.Vector2(-0.22, -0.95),
    new THREE.Vector2(0.22, -0.95),
    new THREE.Vector2(0.33, 0.45),
    new THREE.Vector2(0.2, 0.95),
    new THREE.Vector2(-0.2, 0.95),
    new THREE.Vector2(-0.33, 0.45),
  ]);
  const body = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const W = (lx: number, ly: number, lz: number) => ({ x: x + lx * c + lz * s, y: y + ly, z: z - lx * s + lz * c });
  b.add(body, pickR([WOOD, 0x553c28, 0x3f2d1f]), W(0, 0, 0), [tilt, yaw, 0]);
  b.add(
    new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(0.88, 1, 0.88),
    0x120d0a,
    W(0, 0.385, 0),
    [tilt, yaw, 0],
  );
  const lid = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }).rotateX(-Math.PI / 2);
  if (state === 'shut') b.add(lid, WOOD_D, W(0, 0.42, 0), [tilt, yaw, 0]);
  else if (state === 'ajar') b.add(lid, WOOD_D, W(0.28, 0.44, -0.15), [tilt + 0.05, yaw + 0.3, 0.12]);
  else {
    // the lid lies split on the floor beside it
    b.add(lid.clone().scale(1, 1, 0.55), WOOD_D, W(0.75, -y + 0.06, 0.35), [0.06, yaw - 0.4, 0.05]);
    b.add(lid.clone().scale(1, 1, 0.45), WOOD_D, W(0.65, -y + 0.12, -0.6), [0.25, yaw + 0.5, 0.3]);
  }
}

/** Iron wall bracket holding a torch; returns the flame position (add the flame yourself). */
export function sconce(b: Batcher, x: number, y: number, z: number, nx: number, nz: number) {
  const yaw = Math.atan2(nx, nz);
  b.box(0.16, 0.36, 0.05, IRON, x + nx * 0.02, y - 0.1, z + nz * 0.02, yaw);
  b.add(new THREE.BoxGeometry(0.04, 0.04, 0.34), IRON, { x: x + nx * 0.17, y: y - 0.12, z: z + nz * 0.17 }, [
    0.5,
    yaw,
    0,
  ]);
  b.add(new THREE.TorusGeometry(0.06, 0.012, 3, 8), IRON, { x: x + nx * 0.3, y: y + 0.02, z: z + nz * 0.3 }, [
    Math.PI / 2,
    yaw,
    0,
  ]);
  b.add(new THREE.CylinderGeometry(0.035, 0.028, 0.55, 6), WOOD, { x: x + nx * 0.33, y: y + 0.08, z: z + nz * 0.33 }, [
    0.22,
    yaw,
    0,
  ]);
  b.add(
    new THREE.CylinderGeometry(0.065, 0.045, 0.14, 7),
    0x2a1c12,
    { x: x + nx * 0.39, y: y + 0.33, z: z + nz * 0.39 },
    [0.22, yaw, 0],
  );
  return new THREE.Vector3(x + nx * 0.4, y + 0.38, z + nz * 0.4);
}

/** A standing iron brazier with glowing coals; returns the flame position. */
export function brazier(b: Batcher, x: number, z: number, h = 1.05) {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.add(
      new THREE.CylinderGeometry(0.025, 0.03, h + 0.1, 5),
      IRON,
      { x: x + Math.cos(a) * 0.2, y: h / 2, z: z + Math.sin(a) * 0.2 },
      [Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22],
    );
    b.add(new THREE.SphereGeometry(0.05, 5, 4), IRON, {
      x: x + Math.cos(a) * 0.32,
      y: 0.04,
      z: z + Math.sin(a) * 0.32,
    });
  }
  b.add(new THREE.CylinderGeometry(0.42, 0.22, 0.28, 10, 1, true), IRON, { x, y: h + 0.1, z });
  b.add(new THREE.TorusGeometry(0.42, 0.03, 4, 12), RUST, { x, y: h + 0.24, z }, [Math.PI / 2, 0, 0]);
  b.cyl(0.36, 0.36, 0.06, 10, hdr(0xff5a1a, 2.2), x, h + 0.16, z, true);
  for (let i = 0; i < 6; i++)
    b.add(
      new THREE.DodecahedronGeometry(0.07, 0),
      hdr(0xff7a2a, rr(1.2, 2.6)),
      { x: x + rr(-0.22, 0.22), y: h + 0.2, z: z + rr(-0.22, 0.22) },
      [rand(), rand(), 0],
      undefined,
      true,
    );
  return new THREE.Vector3(x, h + 0.2, z);
}

/** A loose length of iron chain hanging from (x, top, z), n links long. */
export function chain(b: Batcher, x: number, top: number, z: number, n: number, color = IRON) {
  for (let i = 0; i < n; i++)
    b.add(new THREE.TorusGeometry(0.045, 0.012, 3, 7), color, { x, y: top - i * 0.075 - 0.04, z }, [
      0,
      ((i % 2) * Math.PI) / 2,
      Math.PI / 2,
    ]);
}

/** Roots hanging from a crack in the ceiling: tapered, kinked strands. */
export function roots(b: Batcher, x: number, top: number, z: number, n: number, len: number) {
  for (let i = 0; i < n; i++) {
    let px = x + rr(-0.5, 0.5),
      pz = z + rr(-0.5, 0.5),
      py = top,
      r = rr(0.025, 0.05);
    const L = len * rr(0.4, 1);
    const segs = 4;
    for (let k = 0; k < segs; k++) {
      const sl = L / segs,
        ax = rr(-0.35, 0.35),
        az = rr(-0.35, 0.35);
      b.add(
        new THREE.CylinderGeometry(r * 0.75, r, sl, 4),
        pickR([0x3a2a1c, 0x2e2216, 0x47331f]),
        { x: px, y: py - sl / 2, z: pz },
        [ax, 0, az],
      );
      px += Math.sin(az) * -sl * 0.5;
      pz += Math.sin(ax) * sl * 0.5;
      py -= sl * 0.95;
      r *= 0.72;
    }
  }
}

/** Canvas cobweb: strands radiating from the (0,0) corner, sagging spiral threads between them. */
export function webTexture() {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 1.3;
  const spokes = 9;
  const ang = (i: number) => (i / (spokes - 1)) * (Math.PI / 2);
  for (let i = 0; i < spokes; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(ang(i)) * S * 1.2, Math.sin(ang(i)) * S * 1.2);
    g.stroke();
  }
  g.lineWidth = 0.9;
  for (let r = 18; r < S * 0.98; r += 11 + r * 0.06) {
    g.beginPath();
    for (let i = 0; i < spokes; i++) {
      const rr2 = r * (1 + Math.sin(i * 3.1 + r) * 0.04);
      const px = Math.cos(ang(i)) * rr2,
        py = Math.sin(ang(i)) * rr2;
      if (i === 0) g.moveTo(px, py);
      else {
        const pa = ang(i - 0.5),
          sag = r * 0.9;
        g.quadraticCurveTo(Math.cos(pa) * sag, Math.sin(pa) * sag, px, py);
      }
    }
    g.stroke();
  }
  // a torn patch
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(S * 0.62, S * 0.45, S * 0.16, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Collects cobweb triangles (apex corner p0, edges toward p1 and p2) into one mesh. */
export class Webs {
  private pos: number[] = [];
  private uv: number[] = [];
  add(p0: THREE.Vector3Like, p1: THREE.Vector3Like, p2: THREE.Vector3Like) {
    this.pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    this.uv.push(0, 0, 1, 0, 0, 1);
  }
  /** A web filling the corner where two surfaces meet: apex at c, reaching a along u and b along v. */
  corner(c: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, a: number, b2: number) {
    this.add(c, c.clone().addScaledVector(u, a), c.clone().addScaledVector(v, b2));
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({
      map: webTexture(),
      color: 0xd8d2c4,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    return mesh;
  }
}

/** Soft vertical gradient (bright top, fading out) for light shafts. */
export function shaftTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 256;
  const g = cv.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 256);
  const side = g.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.3, 'rgba(0,0,0,0)');
  side.addColorStop(0.7, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = side;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
