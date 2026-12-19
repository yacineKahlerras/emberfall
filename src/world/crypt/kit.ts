import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batcher, hdr } from '../../core/batch';
import { mulberry32 } from '../../core/math';

/** Shared pieces for the Barrow of Hollow Rest: its own seeded random stream, materials and props. */

export const random = mulberry32(0xb4a77e);
export const randomRange = (a: number, batch: number) => a + random() * (batch - a);
export const pickRandom = <T>(a: readonly T[]) => a[Math.floor(random() * a.length)];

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
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vSP;\nvarying vec3 vSN;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
       vSP = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vSN = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader =
      `varying vec3 vSP;
      varying vec3 vSN;
      float ch2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(ch2(i), ch2(i + vec2(1, 0)), u.x), mix(ch2(i + vec2(0, 1)), ch2(i + vec2(1, 1)), u.x), u.y);
      }
      ` +
      shader.fragmentShader.replace(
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
  material.customProgramCacheKey = () => 'cryptStone';
  return material;
}

/** A non-indexed copy with one vertex colour, ready to merge with other coloured parts. */
export function painted(
  sourceGeometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  matrix?: THREE.Matrix4,
) {
  const geometry = sourceGeometry.index ? sourceGeometry.toNonIndexed() : sourceGeometry.clone();
  geometry.deleteAttribute('uv');
  if (matrix) geometry.applyMatrix4(matrix);
  const rgb = new THREE.Color(color);
  const vertexCount = geometry.attributes.position.count;
  const colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) colors.set([rgb.r, rgb.g, rgb.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
const composeMatrix = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );

/** A skull looking down +Z, sitting on y = 0 (vertex-coloured, for instancing). */
export function skullGeometry() {
  return mergeGeometries([
    painted(new THREE.SphereGeometry(0.1, 10, 8), BONE, composeMatrix(0, 0.115, -0.01, 0.92, 0.92, 1.08)),
    painted(new THREE.BoxGeometry(0.115, 0.07, 0.07), BONE, composeMatrix(0, 0.055, 0.06)),
    painted(new THREE.BoxGeometry(0.09, 0.03, 0.06), BONE_D, composeMatrix(0, 0.015, 0.06)),
    painted(new THREE.SphereGeometry(0.027, 6, 5), SOCKET, composeMatrix(-0.037, 0.098, 0.077, 1, 0.85, 0.6)),
    painted(new THREE.SphereGeometry(0.027, 6, 5), SOCKET, composeMatrix(0.037, 0.098, 0.077, 1, 0.85, 0.6)),
    painted(new THREE.ConeGeometry(0.014, 0.03, 3), SOCKET, composeMatrix(0, 0.068, 0.093, 1, 1, 0.5, Math.PI)),
    painted(new THREE.BoxGeometry(0.075, 0.012, 0.01), 0x8a7f68, composeMatrix(0, 0.037, 0.096)),
  ])!;
}

/** A long bone pointing down +Z with its knobbed end at the origin (stacked ossuary walls show only the ends). */
export function boneEndGeometry() {
  return mergeGeometries([
    painted(new THREE.CylinderGeometry(0.026, 0.03, 0.36, 6), BONE_D, composeMatrix(0, 0, -0.18, 1, 1, 1, Math.PI / 2)),
    painted(new THREE.SphereGeometry(0.042, 7, 5), BONE, composeMatrix(-0.018, 0, 0, 1, 0.9, 0.8)),
    painted(new THREE.SphereGeometry(0.038, 7, 5), BONE, composeMatrix(0.022, 0.004, -0.004, 1, 0.9, 0.8)),
  ])!;
}

// ---------- props added piece by piece to a Batcher ----------

/** A loose skull: facing yaw, optionally tipped over. */
export function skull(batch: Batcher, x: number, y: number, z: number, yaw: number, scale = 1, tip = 0) {
  const euler: [number, number, number] = [tip, yaw, tip * 0.5];
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, yaw, tip * 0.5, 'YXZ'));
  const toWorld = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(lx, ly, lz)
      .multiplyScalar(scale)
      .applyQuaternion(rotation)
      .add(new THREE.Vector3(x, y, z));
  batch.add(new THREE.SphereGeometry(0.1 * scale, 9, 7), BONE, toWorld(0, 0.115, -0.01), euler, {
    x: 0.92,
    y: 0.92,
    z: 1.08,
  });
  batch.add(new THREE.BoxGeometry(0.115 * scale, 0.07 * scale, 0.07 * scale), BONE, toWorld(0, 0.055, 0.06), euler);
  batch.add(new THREE.BoxGeometry(0.09 * scale, 0.03 * scale, 0.06 * scale), BONE_D, toWorld(0, 0.015, 0.055), euler);
  for (const sx of [-1, 1])
    batch.add(new THREE.SphereGeometry(0.027 * scale, 5, 4), SOCKET, toWorld(sx * 0.037, 0.098, 0.077), euler, {
      x: 1,
      y: 0.85,
      z: 0.6,
    });
  batch.add(new THREE.ConeGeometry(0.014 * scale, 0.03 * scale, 3), SOCKET, toWorld(0, 0.068, 0.093), [
    tip + Math.PI,
    yaw,
    0,
  ]);
}

/** A long bone lying on the ground. */
export function bone(batch: Batcher, x: number, y: number, z: number, yaw: number, len = 0.42, scale = 1) {
  const dx = (Math.sin(yaw) * len) / 2,
    dz = (Math.cos(yaw) * len) / 2;
  batch.add(new THREE.CylinderGeometry(0.022 * scale, 0.026 * scale, len, 5), BONE_D, { x, y: y + 0.03 * scale, z }, [
    Math.PI / 2,
    yaw,
    0,
  ]);
  for (const end of [-1, 1])
    batch.add(
      new THREE.SphereGeometry(0.04 * scale, 6, 4),
      BONE,
      { x: x + dx * end, y: y + 0.035 * scale, z: z + dz * end },
      [0, yaw, 0],
      { x: 1.2, y: 0.8, z: 0.8 },
    );
}

/** A heap of bones and a skull or two. */
export function bonePile(batch: Batcher, x: number, y: number, z: number, radius: number, count: number) {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2,
      distance = Math.sqrt(random()) * radius;
    bone(
      batch,
      x + Math.cos(angle) * distance,
      y + random() * 0.06,
      z + Math.sin(angle) * distance,
      random() * 6,
      randomRange(0.25, 0.45),
    );
  }
  for (let i = 0; i < Math.max(1, Math.round(count / 5)); i++) {
    const angle = random() * Math.PI * 2,
      distance = Math.sqrt(random()) * radius * 0.7;
    skull(
      batch,
      x + Math.cos(angle) * distance,
      y + 0.02,
      z + Math.sin(angle) * distance,
      random() * 6,
      randomRange(0.9, 1.05),
      randomRange(-0.4, 0.4),
    );
  }
  // ribs: thin arcs
  for (let i = 0; i < Math.round(count / 4); i++) {
    const angle = random() * Math.PI * 2,
      distance = Math.sqrt(random()) * radius;
    batch.add(
      new THREE.TorusGeometry(0.13, 0.012, 3, 8, Math.PI * 0.8),
      BONE_D,
      { x: x + Math.cos(angle) * distance, y: y + 0.02, z: z + Math.sin(angle) * distance },
      [Math.PI / 2 + randomRange(-0.2, 0.2), random() * 6, 0],
    );
  }
}

/** Halo spots for candle flames (one glowing point each), filled in by candle(). */
export const halos: THREE.Vector3[] = [];

/** A candle of height h with a glowing flame and a halo; drips of wax at its foot. */
export function candle(batch: Batcher, x: number, y: number, z: number, height = 0.2, radius = 0.035) {
  batch.cyl(radius, radius * 1.08, height, 7, WAX, x, y + height / 2, z);
  batch.cyl(radius * 1.7, radius * 2.1, 0.02, 7, 0xd8ccb0, x, y + 0.01, z);
  batch.cyl(0.004, 0.004, 0.03, 3, 0x1a1410, x, y + height + 0.012, z);
  batch.cone(radius * 0.55, radius * 2.4, 5, FLAME, x, y + height + radius * 1.4, z, true);
  halos.push(new THREE.Vector3(x, y + height + radius * 1.5, z));
}

/** A cluster of candles of mixed heights, as left on shelves and altars. */
export function candles(batch: Batcher, x: number, y: number, z: number, count: number, spread = 0.18) {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2,
      distance = i === 0 ? 0 : randomRange(0.06, spread);
    candle(
      batch,
      x + Math.cos(angle) * distance,
      y,
      z + Math.sin(angle) * distance,
      randomRange(0.08, 0.3),
      randomRange(0.025, 0.045),
    );
  }
}

/** A clay or bronze funerary urn. */
export function urn(
  batch: Batcher,
  x: number,
  y: number,
  z: number,
  scale = 1,
  color = pickRandom([0x7a5a3e, 0x6a4a34, 0x5e6a5a, 0x8a6a4a]),
) {
  const profile = [
    [0.0, 0],
    [0.07, 0],
    [0.08, 0.03],
    [0.13, 0.12],
    [0.15, 0.2],
    [0.12, 0.3],
    [0.065, 0.36],
    [0.07, 0.4],
    [0.0, 0.4],
  ].map(([px, py]) => new THREE.Vector2(px * scale, py * scale));
  batch.add(new THREE.LatheGeometry(profile, 9), color, { x, y, z });
  batch.cyl(0.075 * scale, 0.075 * scale, 0.03 * scale, 9, 0x4a3a2a, x, y + 0.415 * scale, z);
}

/** A wrapped body lying along yaw (local Z), head at +Z. */
export function shroud(batch: Batcher, x: number, y: number, z: number, yaw: number, len = 1.6) {
  const linenColor = pickRandom(LINEN);
  batch.add(
    new THREE.CapsuleGeometry(0.2, len - 0.45, 4, 8),
    linenColor,
    { x, y: y + 0.17, z },
    [Math.PI / 2, yaw, 0],
    {
      x: 1.05,
      y: 1,
      z: 0.75,
    },
  );
  const headX = x + Math.sin(yaw) * (len / 2 - 0.08),
    headZ = z + Math.cos(yaw) * (len / 2 - 0.08);
  batch.add(new THREE.SphereGeometry(0.15, 8, 6), linenColor, { x: headX, y: y + 0.2, z: headZ }, [0, yaw, 0], {
    x: 1,
    y: 0.95,
    z: 1.1,
  });
  // bindings
  for (const along of [-0.3, 0, 0.28]) {
    const bindingX = x + Math.sin(yaw) * along * len,
      bindingZ = z + Math.cos(yaw) * along * len;
    batch.add(
      new THREE.TorusGeometry(0.2, 0.012, 3, 10),
      0x6a5a44,
      { x: bindingX, y: y + 0.17, z: bindingZ },
      [0, yaw, 0],
      {
        x: 1.06,
        y: 0.78,
        z: 1,
      },
    );
  }
}

/** A plain wooden coffin (six-sided), lid on, ajar or broken open. Local Z is its length, head at +Z. */
export function coffin(
  batch: Batcher,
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
  const cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw);
  const toWorld = (lx: number, ly: number, lz: number) => ({
    x: x + lx * cosYaw + lz * sinYaw,
    y: y + ly,
    z: z - lx * sinYaw + lz * cosYaw,
  });
  batch.add(body, pickRandom([WOOD, 0x553c28, 0x3f2d1f]), toWorld(0, 0, 0), [tilt, yaw, 0]);
  batch.add(
    new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(0.88, 1, 0.88),
    0x120d0a,
    toWorld(0, 0.385, 0),
    [tilt, yaw, 0],
  );
  const lid = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }).rotateX(-Math.PI / 2);
  if (state === 'shut') batch.add(lid, WOOD_D, toWorld(0, 0.42, 0), [tilt, yaw, 0]);
  else if (state === 'ajar') batch.add(lid, WOOD_D, toWorld(0.28, 0.44, -0.15), [tilt + 0.05, yaw + 0.3, 0.12]);
  else {
    // the lid lies split on the floor beside it
    batch.add(lid.clone().scale(1, 1, 0.55), WOOD_D, toWorld(0.75, -y + 0.06, 0.35), [0.06, yaw - 0.4, 0.05]);
    batch.add(lid.clone().scale(1, 1, 0.45), WOOD_D, toWorld(0.65, -y + 0.12, -0.6), [0.25, yaw + 0.5, 0.3]);
  }
}

/** Iron wall bracket holding a torch; returns the flame position (add the flame yourself). */
export function sconce(batch: Batcher, x: number, y: number, z: number, nx: number, nz: number) {
  const yaw = Math.atan2(nx, nz);
  batch.box(0.16, 0.36, 0.05, IRON, x + nx * 0.02, y - 0.1, z + nz * 0.02, yaw);
  batch.add(new THREE.BoxGeometry(0.04, 0.04, 0.34), IRON, { x: x + nx * 0.17, y: y - 0.12, z: z + nz * 0.17 }, [
    0.5,
    yaw,
    0,
  ]);
  batch.add(new THREE.TorusGeometry(0.06, 0.012, 3, 8), IRON, { x: x + nx * 0.3, y: y + 0.02, z: z + nz * 0.3 }, [
    Math.PI / 2,
    yaw,
    0,
  ]);
  batch.add(
    new THREE.CylinderGeometry(0.035, 0.028, 0.55, 6),
    WOOD,
    { x: x + nx * 0.33, y: y + 0.08, z: z + nz * 0.33 },
    [0.22, yaw, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(0.065, 0.045, 0.14, 7),
    0x2a1c12,
    { x: x + nx * 0.39, y: y + 0.33, z: z + nz * 0.39 },
    [0.22, yaw, 0],
  );
  return new THREE.Vector3(x + nx * 0.4, y + 0.38, z + nz * 0.4);
}

/** A standing iron brazier with glowing coals; returns the flame position. */
export function brazier(batch: Batcher, x: number, z: number, height = 1.05) {
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    batch.add(
      new THREE.CylinderGeometry(0.025, 0.03, height + 0.1, 5),
      IRON,
      { x: x + Math.cos(angle) * 0.2, y: height / 2, z: z + Math.sin(angle) * 0.2 },
      [Math.sin(angle) * 0.22, 0, -Math.cos(angle) * 0.22],
    );
    batch.add(new THREE.SphereGeometry(0.05, 5, 4), IRON, {
      x: x + Math.cos(angle) * 0.32,
      y: 0.04,
      z: z + Math.sin(angle) * 0.32,
    });
  }
  batch.add(new THREE.CylinderGeometry(0.42, 0.22, 0.28, 10, 1, true), IRON, { x, y: height + 0.1, z });
  batch.add(new THREE.TorusGeometry(0.42, 0.03, 4, 12), RUST, { x, y: height + 0.24, z }, [Math.PI / 2, 0, 0]);
  batch.cyl(0.36, 0.36, 0.06, 10, hdr(0xff5a1a, 2.2), x, height + 0.16, z, true);
  for (let i = 0; i < 6; i++)
    batch.add(
      new THREE.DodecahedronGeometry(0.07, 0),
      hdr(0xff7a2a, randomRange(1.2, 2.6)),
      { x: x + randomRange(-0.22, 0.22), y: height + 0.2, z: z + randomRange(-0.22, 0.22) },
      [random(), random(), 0],
      undefined,
      true,
    );
  return new THREE.Vector3(x, height + 0.2, z);
}

/** A loose length of iron chain hanging from (x, top, z), n links long. */
export function chain(batch: Batcher, x: number, top: number, z: number, linkCount: number, color = IRON) {
  for (let i = 0; i < linkCount; i++)
    batch.add(new THREE.TorusGeometry(0.045, 0.012, 3, 7), color, { x, y: top - i * 0.075 - 0.04, z }, [
      0,
      ((i % 2) * Math.PI) / 2,
      Math.PI / 2,
    ]);
}

/** Roots hanging from a crack in the ceiling: tapered, kinked strands. */
export function roots(batch: Batcher, x: number, top: number, z: number, count: number, len: number) {
  for (let i = 0; i < count; i++) {
    let px = x + randomRange(-0.5, 0.5),
      pz = z + randomRange(-0.5, 0.5),
      py = top,
      radius = randomRange(0.025, 0.05);
    const strandLength = len * randomRange(0.4, 1);
    const segmentCount = 4;
    for (let k = 0; k < segmentCount; k++) {
      const segmentLength = strandLength / segmentCount,
        kinkX = randomRange(-0.35, 0.35),
        kinkZ = randomRange(-0.35, 0.35);
      batch.add(
        new THREE.CylinderGeometry(radius * 0.75, radius, segmentLength, 4),
        pickRandom([0x3a2a1c, 0x2e2216, 0x47331f]),
        { x: px, y: py - segmentLength / 2, z: pz },
        [kinkX, 0, kinkZ],
      );
      px += Math.sin(kinkZ) * -segmentLength * 0.5;
      pz += Math.sin(kinkX) * segmentLength * 0.5;
      py -= segmentLength * 0.95;
      radius *= 0.72;
    }
  }
}

/** Canvas cobweb: strands radiating from the (0,0) corner, sagging spiral threads between them. */
export function webTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.3;
  const spokes = 9;
  const spokeAngle = (i: number) => (i / (spokes - 1)) * (Math.PI / 2);
  for (let i = 0; i < spokes; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(spokeAngle(i)) * size * 1.2, Math.sin(spokeAngle(i)) * size * 1.2);
    ctx.stroke();
  }
  ctx.lineWidth = 0.9;
  for (let ringRadius = 18; ringRadius < size * 0.98; ringRadius += 11 + ringRadius * 0.06) {
    ctx.beginPath();
    for (let i = 0; i < spokes; i++) {
      const wobblyRadius = ringRadius * (1 + Math.sin(i * 3.1 + ringRadius) * 0.04);
      const pointX = Math.cos(spokeAngle(i)) * wobblyRadius,
        pointY = Math.sin(spokeAngle(i)) * wobblyRadius;
      if (i === 0) ctx.moveTo(pointX, pointY);
      else {
        const midAngle = spokeAngle(i - 0.5),
          sag = ringRadius * 0.9;
        ctx.quadraticCurveTo(Math.cos(midAngle) * sag, Math.sin(midAngle) * sag, pointX, pointY);
      }
    }
    ctx.stroke();
  }
  // a torn patch
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(size * 0.62, size * 0.45, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Collects cobweb triangles (apex corner p0, edges toward p1 and p2) into one mesh. */
export class Webs {
  private pos: number[] = [];
  private uv: number[] = [];
  add(p0: THREE.Vector3Like, p1: THREE.Vector3Like, p2: THREE.Vector3Like) {
    this.pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    this.uv.push(0, 0, 1, 0, 0, 1);
  }
  /** A web filling the corner where two surfaces meet: from the apex, reaching lengthA along dirA and lengthB along dirB. */
  corner(apex: THREE.Vector3, dirA: THREE.Vector3, dirB: THREE.Vector3, lengthA: number, lengthB: number) {
    this.add(apex, apex.clone().addScaledVector(dirA, lengthA), apex.clone().addScaledVector(dirB, lengthB));
  }
  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.computeVertexNormals();
    const material = new THREE.MeshLambertMaterial({
      map: webTexture(),
      color: 0xd8d2c4,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    return mesh;
  }
}

/** Soft vertical gradient (bright top, fading out) for light shafts. */
export function shaftTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 256);
  const side = ctx.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.3, 'rgba(0,0,0,0)');
  side.addColorStop(0.7, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 64, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
