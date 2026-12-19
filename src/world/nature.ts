import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene, glowPointsMaterial } from '../core/engine';
import { distanceCull } from '../core/perf';
import { addSway } from './wind';
import { staticBall, staticBox, staticCylinder, camIgnore } from '../core/physics';
import { fbm, range, rng, smoothstep } from '../core/math';
import { daylight } from './atmosphere';
import {
  CAMP,
  CASTLE,
  CITY,
  FOREST_E,
  FOREST_W,
  FOREST_S,
  PINES_W,
  LAKE,
  POIS,
  MARSH,
  MARSH_WATER,
  KEEP_CLEAR,
  distCastle,
  distCity,
  distLake,
  heightAt,
  roadDistance,
  edgeRadius,
} from './layout';

/** Spots taken by trees/rocks/buildings so things don't overlap. */
const occupied: { x: number; z: number; r: number }[] = [];
export function reserve(x: number, z: number, r: number) {
  occupied.push({ x, z, r });
}
export function isFree(x: number, z: number, r: number) {
  for (const o of occupied) if (Math.hypot(o.x - x, o.z - z) < o.r + r) return false;
  return true;
}

function openGround(x: number, z: number) {
  return (
    roadDistance(x, z) > 6 &&
    distCity(x, z) > CITY.r + 4 &&
    distCastle(x, z) > CASTLE.half + 6 &&
    distLake(x, z) > LAKE.r + 3 &&
    Math.hypot(x - CAMP.x, z - CAMP.z) > 14 &&
    Math.hypot(x, z) < edgeRadius(x, z) - 44 &&
    heightAt(x, z) < 14 &&
    Math.hypot(x - MARSH.x, z - MARSH.z) > MARSH.r * 0.8 &&
    KEEP_CLEAR().every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 6)
  );
}

const colorize = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};

/** Vertical colour gradient (dark underside, sunlit top) on top of existing colours. */
function shadeY(g: THREE.BufferGeometry, y0: number, y1: number, lo: number, hi: number) {
  const p = g.attributes.position,
    c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    const k = lo + (hi - lo) * t;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}

/** Lumpy displacement keyed on position, so shared corners move together (no cracks). */
function lumpy(g: THREE.BufferGeometry, amt: number, seed: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const n = Math.sin(x * 4.1 + y * 7.3 + z * 5.7 + seed) * Math.cos(x * 2.3 - z * 3.1 + seed * 1.7);
    const k = 1 + n * amt;
    p.setXYZ(i, x * k, y * (1 + n * amt * 0.6), z * k);
  }
  g.computeVertexNormals();
  return g;
}

function blob(r: number, detail: number, x: number, y: number, z: number, hex: number, seed: number, sy = 0.85) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  lumpy(g, 0.13, seed);
  g.scale(1, sy, 1).translate(x, y, z);
  return shadeY(colorize(g, hex), y - r, y + r, 0.62, 1.15);
}

function pineGeometry() {
  const parts = [colorize(new THREE.CylinderGeometry(0.14, 0.32, 3.2, 7).translate(0, 1.6, 0), 0x5a3d2a)];
  // six drooping tiers with jagged, uneven edges
  const tiers = 8;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const r = 2.3 - t * 1.75,
      h = 1.5 - t * 0.45,
      y = 1.6 + t * 4.7;
    const g = new THREE.ConeGeometry(r, h, 11, 2, false);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k),
        z = p.getZ(k),
        yy = p.getY(k);
      if (yy < 0) {
        // bottom ring: zig-zag edge, drooping tips
        const ang = Math.atan2(z, x);
        const zig = 1 + Math.sin(ang * 11 + i) * 0.12;
        p.setXYZ(k, x * zig, yy - Math.abs(Math.sin(ang * 5.5 + i * 2)) * 0.25, z * zig);
      }
    }
    g.computeVertexNormals();
    g.translate(0, y, 0);
    const base = [0x285a30, 0x2b5e33, 0x2f6a38, 0x34743c, 0x3a7e41, 0x3e8446, 0x41884a, 0x4a9350][i];
    parts.push(jitter(shadeY(colorize(g, base), y - h / 2, y + h / 2, 0.5, 1.22), 0.1, i));
  }
  return mergeGeometries(parts);
}

function oakGeometry(seed: number) {
  const bark = 0x6a4a33;
  const parts = [
    colorize(new THREE.CylinderGeometry(0.22, 0.42, 3.0, 8).translate(0, 1.5, 0), bark),
    // forked branches up into the crown
    colorize(new THREE.CylinderGeometry(0.09, 0.18, 1.8, 6).rotateZ(0.6).translate(-0.55, 3.2, 0), bark),
    colorize(
      new THREE.CylinderGeometry(0.08, 0.16, 1.6, 6).rotateZ(-0.55).rotateY(1.2).translate(0.35, 3.1, 0.4),
      bark,
    ),
    // root flare
    ...[0, 1, 2, 3].map((k) =>
      colorize(
        new THREE.ConeGeometry(0.18, 0.7, 5)
          .rotateZ(Math.PI / 2 - 0.5)
          .rotateY((k / 4) * Math.PI * 2 + seed)
          .translate(Math.cos((k / 4) * Math.PI * 2 + seed) * 0.3, 0.15, -Math.sin((k / 4) * Math.PI * 2 + seed) * 0.3),
        bark,
      ),
    ),
  ];
  // crown: a cluster of leafy lobes
  const lobes: [number, number, number, number][] = [
    [0, 4.4, 0, 1.75],
    [-1.3, 3.9, 0.4, 1.25],
    [1.2, 4.0, -0.3, 1.3],
    [0.3, 3.8, 1.25, 1.2],
    [-0.4, 3.9, -1.2, 1.2],
    [0.5, 5.3, 0.2, 1.15],
    [-0.7, 5.0, -0.4, 1.0],
  ];
  const greens = [0x4f8f38, 0x5a9c3e, 0x66a845, 0x4a8636];
  lobes.forEach(([x, y, z, r], k) =>
    parts.push(jitter(blob(r, 1, x, y, z, greens[(k + seed) % greens.length], seed * 10 + k), 0.13, k)),
  );
  // small leaf clumps breaking up the silhouette, twigs poking out underneath
  for (let k = 0; k < 9; k++) {
    const a = k * 2.399 + seed,
      y = 3.6 + Math.sin(k * 1.9) * 1.1;
    parts.push(
      jitter(
        blob(0.55, 0, Math.cos(a) * 2.1, y, Math.sin(a) * 2.1, greens[(k + 1) % greens.length], seed * 31 + k),
        0.15,
        k,
      ),
    );
  }
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + seed;
    parts.push(
      branch(
        new THREE.Vector3(0, 2.6, 0),
        new THREE.Vector3(Math.cos(a) * 1.5, 3.4, Math.sin(a) * 1.5),
        0.08,
        0.03,
        bark,
      ),
    );
  }
  return mergeGeometries(parts);
}

function birchGeometry() {
  const trunk = colorize(new THREE.CylinderGeometry(0.12, 0.2, 5.2, 7).translate(0, 2.6, 0), 0xe8e4da);
  // dark bark marks
  const marks = [0.8, 1.6, 2.3, 3.1, 3.9].map((y, k) =>
    colorize(
      new THREE.CylinderGeometry(0.205 - y * 0.015, 0.21 - y * 0.015, 0.08, 7, 1, true).rotateY(k).translate(0, y, 0),
      0x2a2622,
    ),
  );
  const leaves = [
    blob(1.1, 1, 0, 5.4, 0, 0x9cc24a, 3, 1.25),
    blob(0.85, 1, 0.6, 4.5, 0.3, 0xa8cc52, 4, 1.2),
    blob(0.8, 1, -0.55, 4.7, -0.3, 0x8fb844, 5, 1.2),
    blob(0.6, 1, 0.1, 6.4, 0.1, 0xb4d45c, 6, 1.2),
  ];
  return mergeGeometries([trunk, ...marks, ...leaves]);
}

function bushGeometry(seed: number) {
  const parts = [
    blob(0.8, 1, 0, 0.45, 0, 0x4f8a37, seed),
    blob(0.6, 1, 0.65, 0.35, 0.2, 0x5a963c, seed + 1),
    blob(0.55, 1, -0.55, 0.3, -0.15, 0x467f32, seed + 2),
  ];
  // a few berries
  for (let k = 0; k < 6; k++) {
    const a = k * 1.1 + seed;
    parts.push(
      colorize(
        new THREE.IcosahedronGeometry(0.07, 0).translate(
          Math.cos(a) * 0.75,
          0.55 + Math.sin(k * 2.3) * 0.2,
          Math.sin(a) * 0.7,
        ),
        seed % 2 ? 0xd2392b : 0x5b6ee1,
      ),
    );
  }
  return mergeGeometries(parts);
}

function fernGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    // a frond: a thin arched leaf blade
    const g = new THREE.PlaneGeometry(0.22, 0.9, 1, 4);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.45; // 0..0.9 along the frond
      const x = p.getX(i) * (1 - y / 1.0);
      p.setXYZ(i, x, Math.sin(y * 1.9) * 0.45, y * 0.85);
    }
    g.rotateY((k / 7) * Math.PI * 2);
    parts.push(shadeY(colorize(g, 0x3f7f35), 0, 0.45, 0.6, 1.2));
  }
  return mergeGeometries(parts);
}

function rockGeometry(seed: number) {
  const g = new THREE.DodecahedronGeometry(1, 1);
  lumpy(g, 0.18, seed);
  colorize(g, 0x9a958d);
  const g2 = g.index ? g.toNonIndexed() : g;
  // moss on the upward-facing faces
  g2.computeVertexNormals();
  const n = g2.attributes.normal,
    c = g2.attributes.color as THREE.BufferAttribute,
    p = g2.attributes.position;
  for (let i = 0; i < n.count; i++) {
    const moss = Math.max(0, (n.getY(i) - 0.55) / 0.45);
    const k = 0.75 + 0.3 * (p.getY(i) * 0.5 + 0.5);
    c.setXYZ(i, (0.4 + (0.27 - 0.4) * moss) * k, (0.38 + (0.42 - 0.38) * moss) * k, (0.35 + (0.17 - 0.35) * moss) * k);
  }
  return g2;
}

function logGeometry() {
  const bark = colorize(new THREE.CylinderGeometry(0.32, 0.36, 4, 9).rotateZ(Math.PI / 2), 0x5e4330);
  const ends = [-2, 2].map((x) =>
    colorize(
      new THREE.CircleGeometry(0.31, 9).rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2).translate(x * 1.001, 0, 0),
      0xc9a27a,
    ),
  );
  const moss = shadeY(
    colorize(
      new THREE.SphereGeometry(0.36, 9, 4, 0, Math.PI * 2, 0, 0.9).scale(5, 0.6, 1).translate(0.3, 0.18, 0),
      0x56873a,
    ),
    0,
    0.4,
    0.8,
    1.1,
  );
  return mergeGeometries([bark, ...ends, moss]);
}

/**
 * Instanced meshes split into 40 m chunks, so frustum culling (camera and
 * shadow map) skips the parts of the forest that aren't around you.
 */
/** Distance limits for small props: hidden beyond `far`; with `lod`, a low-poly twin takes over past `lodAt`. */
interface FarCull {
  far: number;
  lod?: THREE.BufferGeometry;
  lodAt?: number;
}
function instanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  list: THREE.Matrix4[],
  tints?: THREE.Color[],
  shadows = true,
  depth?: THREE.Material,
  cull?: FarCull,
) {
  // dense lists get small chunks (good culling), sparse lists big ones (few draw calls)
  const CELL = list.length > 1500 ? 45 : list.length > 400 ? 80 : 400;
  const cells = new Map<string, number[]>();
  const v = new THREE.Vector3();
  list.forEach((m, i) => {
    v.setFromMatrixPosition(m);
    const key = `${Math.floor(v.x / CELL)},${Math.floor(v.z / CELL)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = []));
    c.push(i);
  });
  for (const idx of cells.values()) {
    const make = (g: THREE.BufferGeometry) => {
      const mesh = new THREE.InstancedMesh(g, mat, idx.length);
      idx.forEach((src, i) => {
        mesh.setMatrixAt(i, list[src]);
        if (tints) mesh.setColorAt(i, tints[src]);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = shadows;
      if (depth) mesh.customDepthMaterial = depth;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const mesh = make(geo);
    if (cull?.lod) {
      distanceCull(mesh, cull.lodAt!);
      distanceCull(make(cull.lod), cull.far, cull.lodAt!);
    } else if (cull) distanceCull(mesh, cull.far);
  }
}

/**
 * Small plants shrink away into the ground between `from` and `to` metres from the camera (per
 * instance), so the chunk that is culled past `to` (see FarCull) never pops.
 */
function farShrink<M extends THREE.Material>(m: M, from: number, to: number): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 io = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        transformed *= 1.0 - smoothstep(${from.toFixed(1)}, ${to.toFixed(1)}, distance(io, cameraPosition));
      }
      #endif`,
    );
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}far${from}-${to}`;
  return m;
}

/** Leaves sway gently: the higher above the trunk, the more they move. */
/** The player's chest in view space, updated every frame: trees between it and the camera dissolve. */
export const focusView = { value: new THREE.Vector3(0, 0, -6) };

/**
 * See-through cone: pixels of trees lying between the camera and the player (and anything right in
 * front of the lens) are discarded with an ordered 4x4 dither, so the hero is never swallowed by a canopy.
 */
function seeThrough(sh: THREE.WebGLProgramParametersWithUniforms) {
  sh.uniforms.uFocus = focusView;
  sh.fragmentShader = sh.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uFocus;
      float bayer4(vec2 p) {
        ivec2 q = ivec2(mod(p, 4.0));
        int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
        return (float(m[q.x + q.y * 4]) + 0.5) / 16.0;
      }`,
    )
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      {
        vec3 p = -vViewPosition;
        float camD = length(p);
        float t = dot(p, uFocus) / max(dot(uFocus, uFocus), 0.01);
        float d = length(p - uFocus * clamp(t, 0.0, 1.0));
        // cone: narrow at the lens, widest around the player; nothing behind the player is touched
        float r = mix(1.6, 3.0, clamp(t, 0.0, 1.0));
        float cone = (t > 0.0 && t < 0.97) ? 1.0 - smoothstep(r * 0.55, r, d) : 0.0;
        float lens = 1.0 - smoothstep(2.0, 5.0, camD);
        float fade = max(cone, lens);
        if (fade > 0.001 && fade > bayer4(gl_FragCoord.xy)) discard;
      }`,
    );
}

/**
 * Foliage swaying in the shared wind (see wind.ts): gust fronts roll through the canopies.
 * 'tree': rooted below 1.5 m (trunks stay still), the crown moves more the higher it is.
 * 'plant': rooted at the ground (bushes, ferns). 'stem'/'head': flowers, which also part around actors.
 */
type SwayKind = 'tree' | 'plant' | 'stem' | 'head';
const swayMask = (kind: SwayKind, amount: number) => {
  const a = amount.toFixed(3);
  return kind === 'tree' ? `max(0.0, position.y - 1.5) * ${a}` : kind === 'head' ? a : `max(0.0, position.y) * ${a}`;
};
function swayMaterial(flat: boolean, amount: number, kind: SwayKind = 'tree', see = true) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: flat, roughness: 0.85 });
  const bend = kind === 'stem' || kind === 'head';
  m.onBeforeCompile = (sh) => {
    addSway(sh, swayMask(kind, amount), bend);
    // dissolve foliage that gets between the camera and the player
    if (see) seeThrough(sh);
  };
  m.customProgramCacheKey = () => `wsway${flat}${amount}${kind}${see}`;
  return m;
}
/** Shadow-pass twin of a sway material, so the dappled canopy shadows move with the leaves. */
function swayDepth(amount: number, kind: SwayKind = 'tree') {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => addSway(sh, swayMask(kind, amount));
  m.customProgramCacheKey = () => `wswayDepth${amount}${kind}`;
  return m;
}

/** Per-vertex brightness noise: dappled light on leaves, uneven bark. */
function jitter(g: THREE.BufferGeometry, amt: number, seed = 0) {
  const p = g.attributes.position,
    c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const n =
      Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.7 + p.getZ(i) * 8.3 + seed) *
      Math.sin(p.getX(i) * 3.3 - p.getZ(i) * 4.1 + seed);
    const k = 1 + n * amt;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k * (1 + n * amt * 0.3), c.getZ(i) * k);
  }
  return g;
}

/** Bent branch from a to b. */
function branch(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, hex: number) {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), 6);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate(a.x, a.y, a.z);
  return colorize(g, hex);
}

function fruitTreeGeometry(seed: number, fruit: number) {
  const bark = 0x6e5038;
  const parts: THREE.BufferGeometry[] = [
    jitter(colorize(new THREE.CylinderGeometry(0.16, 0.3, 2.2, 8).translate(0, 1.1, 0), bark), 0.12, seed),
    branch(new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(-0.9, 2.9, 0.3), 0.13, 0.06, bark),
    branch(new THREE.Vector3(0, 2.0, 0), new THREE.Vector3(0.8, 3.0, -0.4), 0.12, 0.06, bark),
    branch(new THREE.Vector3(0, 2.1, 0), new THREE.Vector3(0.1, 3.2, 0.9), 0.11, 0.05, bark),
  ];
  const lobes: [number, number, number, number][] = [
    [0, 3.3, 0, 1.4],
    [-1.0, 3.0, 0.3, 1.0],
    [0.95, 3.0, -0.35, 1.05],
    [0.2, 2.9, 1.0, 0.95],
    [-0.3, 3.0, -0.95, 0.95],
    [0.1, 4.0, 0.1, 0.95],
  ];
  const greens = [0x5a9a3e, 0x66a845, 0x4f8f38];
  lobes.forEach(([x, y, z, r], k) =>
    parts.push(jitter(blob(r, 1, x, y, z, greens[(k + seed) % 3], seed * 10 + k), 0.12, k)),
  );
  // fruit dotted over the outside of the crown
  for (let k = 0; k < 22; k++) {
    const [lx, ly, lz, lr] = lobes[k % lobes.length];
    const a = k * 2.399 + seed,
      e = Math.sin(k * 1.7) * 0.6;
    const v = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) - 0.2, Math.sin(a) * Math.cos(e)).multiplyScalar(
      lr * 0.92,
    );
    parts.push(colorize(new THREE.SphereGeometry(0.11, 6, 5).translate(lx + v.x, ly + v.y * 0.85, lz + v.z), fruit));
  }
  return mergeGeometries(parts);
}

function deadTreeGeometry(seed: number) {
  const bark = 0x5a4a3e;
  const parts: THREE.BufferGeometry[] = [
    jitter(colorize(new THREE.CylinderGeometry(0.16, 0.36, 4.2, 7).translate(0, 2.1, 0), bark), 0.18, seed),
  ];
  const rnd = (k: number) => Math.sin(k * 12.9898 + seed * 78.233) * 0.5 + 0.5;
  for (let k = 0; k < 6; k++) {
    const y = 1.8 + k * 0.45,
      a = k * 2.2 + seed;
    const end = new THREE.Vector3(
      Math.cos(a) * (1.4 - k * 0.12),
      y + 0.8 + rnd(k) * 0.6,
      Math.sin(a) * (1.4 - k * 0.12),
    );
    parts.push(branch(new THREE.Vector3(0, y, 0), end, 0.1 - k * 0.01, 0.025, bark));
    parts.push(
      branch(
        end,
        end.clone().add(new THREE.Vector3(Math.cos(a + 1) * 0.5, 0.5, Math.sin(a + 1) * 0.5)),
        0.03,
        0.01,
        bark,
      ),
    );
  }
  return mergeGeometries(parts);
}

/** A huge, mossy old oak with buttress roots, for grove centres. */
function ancientOakGeometry() {
  const bark = 0x5e4430,
    moss = 0x55803a;
  const parts: THREE.BufferGeometry[] = [
    jitter(colorize(new THREE.CylinderGeometry(0.5, 0.9, 3.4, 10).translate(0, 1.7, 0), bark), 0.15, 2),
  ];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    parts.push(
      branch(
        new THREE.Vector3(Math.cos(a) * 0.4, 1.1, Math.sin(a) * 0.4),
        new THREE.Vector3(Math.cos(a) * 1.6, -0.1, Math.sin(a) * 1.6),
        0.32,
        0.08,
        bark,
      ),
    );
    parts.push(
      branch(
        new THREE.Vector3(0, 3.0, 0),
        new THREE.Vector3(Math.cos(a + 0.4) * 2.4, 4.6 + (k % 2) * 0.8, Math.sin(a + 0.4) * 2.4),
        0.25,
        0.1,
        bark,
      ),
    );
  }
  parts.push(
    shadeY(
      colorize(
        new THREE.SphereGeometry(0.95, 10, 5, 0, Math.PI * 2, 0, 1.0).scale(1.1, 0.5, 1.1).translate(0, 0.8, 0),
        moss,
      ),
      0.5,
      1.4,
      0.8,
      1.1,
    ),
  );
  const greens = [0x3f7a2e, 0x4a8636, 0x55923c, 0x427f30];
  for (let k = 0; k < 13; k++) {
    const a = k * 2.399,
      d = k === 0 ? 0 : 1.6 + (k % 3) * 0.6;
    parts.push(
      jitter(
        blob(
          k === 0 ? 2.4 : 1.5 + (k % 2) * 0.3,
          1,
          Math.cos(a) * d,
          5.6 + Math.sin(k * 1.3) * 0.6 + (k === 0 ? 0.6 : 0),
          Math.sin(a) * d,
          greens[k % 4],
          40 + k,
        ),
        0.12,
        k,
      ),
    );
  }
  return mergeGeometries(parts);
}

export function buildNature() {
  const leafMat = swayMaterial(true, 0.05);
  const leafDepth = swayDepth(0.05);
  const bushMat = swayMaterial(true, 0.12, 'plant');
  const plantMat = swayMaterial(false, 0.28, 'plant');
  plantMat.side = THREE.DoubleSide;
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  solidMat.onBeforeCompile = (sh) => seeThrough(sh);
  solidMat.customProgramCacheKey = () => 'treeSolid';
  const kinds = ['pine', 'oak0', 'oak1', 'oak2', 'birch', 'apple', 'pear', 'dead', 'ancient'] as const;
  type TreeKind = (typeof kinds)[number];
  const lists = Object.fromEntries(
    kinds.map((k) => [k, { m: [] as THREE.Matrix4[], t: [] as THREE.Color[] }]),
  ) as Record<TreeKind, { m: THREE.Matrix4[]; t: THREE.Color[] }>;
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  const fallen: THREE.Matrix4[] = [];

  // keep boss arenas, camps and shrines open
  for (const p of POIS) reserve(p.x, p.z, p.r);

  const placeTree = (x: number, z: number, kind: TreeKind, scale: number) => {
    const y = heightAt(x, z);
    q.setFromAxisAngle(up, rng() * Math.PI * 2);
    m.compose(new THREE.Vector3(x, y - 0.1, z), q, new THREE.Vector3(scale, scale * range(0.85, 1.25), scale));
    const v = range(0.85, 1.1);
    lists[kind].m.push(m.clone());
    if (kind !== 'pine' && kind !== 'dead')
      canopySpots.push({ x, z, r: (kind === 'ancient' ? 4.6 : kind === 'birch' ? 1.7 : 2.5) * scale });
    lists[kind].t.push(new THREE.Color(v * range(0.92, 1.08), v, v * range(0.85, 1.0)));
    const r =
      (kind === 'birch' ? 0.22 : kind === 'ancient' ? 0.85 : kind === 'apple' || kind === 'pear' ? 0.26 : 0.34) * scale;
    camIgnore.add(staticCylinder(x, y + 1.5, z, 1.5, r).handle);
    reserve(x, z, (kind === 'ancient' ? 3 : 1.4) * scale);
    // windfall under fruit trees
    if (kind === 'apple' || kind === 'pear')
      for (let k = 0; k < 4; k++) {
        const a = rng() * 6.28,
          d = range(0.6, 2.2) * scale;
        const fx = x + Math.cos(a) * d,
          fz = z + Math.sin(a) * d;
        m.compose(new THREE.Vector3(fx, heightAt(fx, fz) + 0.08, fz), q, new THREE.Vector3(1, 1, 1));
        fallen.push(m.clone());
      }
  };
  const pickBroad = (): TreeKind => (['oak0', 'oak1', 'oak2', 'birch', 'oak0', 'oak1'] as const)[Math.floor(rng() * 6)];

  // Forests grow in groves with open glades between them, not as an even carpet
  for (const [f, count, pineChance] of [
    [FOREST_W, 330, 0.55],
    [FOREST_E, 230, 0.8],
    [FOREST_S, 150, 0.25],
    [PINES_W, 210, 0.92],
  ] as const) {
    let placed = 0;
    for (let i = 0; i < count * 6 && placed < count; i++) {
      const a = rng() * Math.PI * 2,
        d = Math.sqrt(rng()) * f.r;
      const x = f.x + Math.cos(a) * d,
        z = f.z + Math.sin(a) * d;
      const grove = fbm(x * 0.035 + 7, z * 0.035 - 3, 3);
      if (grove < -0.05) continue; // glade
      if (!openGround(x, z) || !isFree(x, z, grove > 0.25 ? 1.7 : 2.6)) continue;
      const r = rng();
      const kind: TreeKind = r < 0.04 ? 'dead' : r < pineChance ? 'pine' : pickBroad();
      placeTree(x, z, kind, range(0.85, 1.55));
      placed++;
    }
    // a few ancient giants anchor the groves
    for (let i = 0, n = 0; i < 200 && n < (f === FOREST_W ? 6 : f === PINES_W ? 1 : 3); i++) {
      const a = rng() * Math.PI * 2,
        d = Math.sqrt(rng()) * f.r * 0.85;
      const x = f.x + Math.cos(a) * d,
        z = f.z + Math.sin(a) * d;
      if (!openGround(x, z) || !isFree(x, z, 4.5)) continue;
      placeTree(x, z, 'ancient', range(1.1, 1.4));
      n++;
    }
  }
  // Orchards near the farms, fruit trees along the forest edges
  for (const [ox, oz, r, n] of [
    [18, 118, 12, 9],
    [-62, 60, 10, 7],
    [60, 60, 9, 6],
    [-64, 18, 14, 8],
    [70, -40, 12, 6],
  ] as const) {
    for (let i = 0, k = 0; i < 80 && k < n; i++) {
      const x = ox + range(-r, r),
        z = oz + range(-r, r);
      if (!openGround(x, z) || !isFree(x, z, 2.2)) continue;
      placeTree(x, z, rng() < 0.7 ? 'apple' : 'pear', range(0.9, 1.15));
      k++;
    }
  }
  // Scattered trees across the fields and the town edge (the castle valley stays clear)
  for (let i = 0; i < 1100; i++) {
    const x = range(-300, 300),
      z = range(-300, 300);
    if (!openGround(x, z) || !isFree(x, z, 3) || distCastle(x, z) < CASTLE.half + 42) continue;
    placeTree(x, z, rng() < 0.3 ? 'pine' : rng() < 0.06 ? 'dead' : pickBroad(), range(0.9, 1.4));
  }
  instanced(pineGeometry(), leafMat, lists.pine.m, lists.pine.t, true, leafDepth);
  instanced(oakGeometry(0), leafMat, lists.oak0.m, lists.oak0.t, true, leafDepth);
  instanced(oakGeometry(1), leafMat, lists.oak1.m, lists.oak1.t, true, leafDepth);
  instanced(oakGeometry(2), leafMat, lists.oak2.m, lists.oak2.t, true, leafDepth);
  instanced(birchGeometry(), leafMat, lists.birch.m, lists.birch.t, true, leafDepth);
  instanced(fruitTreeGeometry(1, 0xd2392b), leafMat, lists.apple.m, lists.apple.t, true, leafDepth);
  instanced(fruitTreeGeometry(2, 0xe8b830), leafMat, lists.pear.m, lists.pear.t, true, leafDepth);
  instanced(deadTreeGeometry(3), solidMat, lists.dead.m, lists.dead.t);
  instanced(ancientOakGeometry(), leafMat, lists.ancient.m, lists.ancient.t, true, leafDepth);
  instanced(colorize(new THREE.SphereGeometry(0.1, 6, 5), 0xc8302a), solidMat, fallen, undefined, false);
  for (const k of kinds) for (const mm of lists[k].m) treeSpots.push(new THREE.Vector3().setFromMatrixPosition(mm));

  // Rocks with moss, in three shapes
  const rocks: THREE.Matrix4[][] = [[], [], []],
    rockTint: THREE.Color[][] = [[], [], []];
  for (let i = 0; i < 760; i++) {
    const x = range(-320, 320),
      z = range(-320, 320);
    if (!openGround(x, z) && Math.hypot(x, z) < edgeRadius(x, z) - 44) continue;
    if (
      KEEP_CLEAR().some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 4) ||
      Math.hypot(x - MARSH.x, z - MARSH.z) < MARSH.r * 0.8
    )
      continue;
    if (!isFree(x, z, 1.5) || distCastle(x, z) < CASTLE.half + 8 || heightAt(x, z) > 18) continue;
    const s = range(0.5, 2.2);
    const y = heightAt(x, z);
    m.compose(
      new THREE.Vector3(x, y + s * 0.15, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(range(-0.3, 0.3), rng() * 6, range(-0.3, 0.3))),
      new THREE.Vector3(s * range(0.9, 1.4), s * range(0.55, 0.9), s),
    );
    rocks[i % 3].push(m.clone());
    rockTint[i % 3].push(new THREE.Color().setScalar(range(0.8, 1.1)));
    if (s > 0.6) staticBall(x, y + s * 0.2, z, s * 0.8);
    reserve(x, z, s);
    // pebbles around big rocks
    if (s > 1.2)
      for (let k = 0; k < 3; k++) {
        const a = rng() * 6.28,
          d = s * range(1.1, 1.6),
          ps = range(0.15, 0.3);
        const px = x + Math.cos(a) * d,
          pz = z + Math.sin(a) * d;
        m.compose(
          new THREE.Vector3(px, heightAt(px, pz), pz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rng(), rng() * 6, rng())),
          new THREE.Vector3(ps, ps * 0.6, ps),
        );
        rocks[k % 3].push(m.clone());
        rockTint[k % 3].push(new THREE.Color().setScalar(range(0.8, 1.05)));
      }
  }
  rocks.forEach((list, k) => instanced(rockGeometry(k * 7 + 1), solidMat, list, rockTint[k]));

  // Undergrowth: bushes, ferns, fallen logs, stumps. Solid things get colliders (the camera ignores them).
  const bushes: THREE.Matrix4[][] = [[], []],
    ferns: THREE.Matrix4[] = [],
    logs: THREE.Matrix4[] = [],
    stumps: THREE.Matrix4[] = [];
  const scatter = (x: number, z: number, list: THREE.Matrix4[], s: number, yOff = 0) => {
    const rot = rng() * 6.28;
    m.compose(
      new THREE.Vector3(x, heightAt(x, z) + yOff, z),
      new THREE.Quaternion().setFromAxisAngle(up, rot),
      new THREE.Vector3(s, s * range(0.8, 1.2), s),
    );
    list.push(m.clone());
    return rot;
  };
  const solid = (c: { handle: number }) => camIgnore.add(c.handle);
  for (const f of [FOREST_W, FOREST_E, FOREST_S, PINES_W]) {
    for (let i = 0; i < (f === FOREST_W || f === FOREST_E ? 700 : 420); i++) {
      const a = rng() * Math.PI * 2,
        d = Math.sqrt(rng()) * (f.r + 8);
      const x = f.x + Math.cos(a) * d,
        z = f.z + Math.sin(a) * d;
      if (!openGround(x, z) || !isFree(x, z, 0.6)) continue;
      const r = rng(),
        y = heightAt(x, z);
      if (r < 0.55) scatter(x, z, ferns, range(0.8, 1.5));
      else if (r < 0.85) {
        const s = range(0.7, 1.3);
        scatter(x, z, bushes[i % 2], s);
        solid(staticCylinder(x, y + 0.5, z, 0.5, 0.6 * s));
        reserve(x, z, 0.9 * s);
      } else if (r < 0.93) {
        const s = range(0.7, 1.1);
        const rot = scatter(x, z, logs, s, 0.2);
        solid(staticBox(x, y + 0.25, z, 2 * s, 0.32 * s, 0.34 * s, new THREE.Quaternion().setFromAxisAngle(up, rot)));
        reserve(x, z, 2);
      } else {
        const s = range(0.8, 1.2);
        scatter(x, z, stumps, s);
        solid(staticCylinder(x, y + 0.3, z, 0.3, 0.45 * s));
        reserve(x, z, 0.6);
      }
    }
  }
  for (let i = 0; i < 1400; i++) {
    const x = range(-290, 290),
      z = range(-290, 290);
    if (!openGround(x, z) || !isFree(x, z, 1.2)) continue;
    const s = range(0.6, 1.2);
    scatter(x, z, bushes[i % 2], s);
    solid(staticCylinder(x, heightAt(x, z) + 0.5, z, 0.5, 0.6 * s));
    reserve(x, z, 0.8);
  }
  instanced(bushGeometry(1), bushMat, bushes[0], undefined, false);
  instanced(bushGeometry(2), bushMat, bushes[1], undefined, false);
  instanced(fernGeometry(), plantMat, ferns, undefined, false);
  instanced(logGeometry(), solidMat, logs);
  const stump = mergeGeometries([
    shadeY(colorize(new THREE.CylinderGeometry(0.38, 0.5, 0.6, 9).translate(0, 0.3, 0), 0x5e4330), 0, 0.6, 0.7, 1.05),
    colorize(new THREE.CircleGeometry(0.38, 9).rotateX(-Math.PI / 2).translate(0, 0.601, 0), 0xc9a27a),
    colorize(new THREE.TorusGeometry(0.22, 0.012, 3, 12).rotateX(-Math.PI / 2).translate(0, 0.605, 0), 0x9a7a5a),
    colorize(new THREE.TorusGeometry(0.12, 0.01, 3, 10).rotateX(-Math.PI / 2).translate(0, 0.605, 0), 0x9a7a5a),
    colorize(
      new THREE.SphereGeometry(0.12, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).translate(0.3, 0.35, 0.1),
      0xc8a070,
    ),
  ]);
  instanced(stump, solidMat, stumps);

  buildMushroomsAndFireflies();
  buildFlowers();
  // the old CPU falling leaves drew 3000 numbers from the seeded rng here: keep the sequence, so every
  // later placement (grass, critters, enemy camps) stays exactly where it was
  for (let i = 0; i < 3000; i++) rng();
}

/** Leafy crowns (broadleaf trees): where leaves fall from. */
export const canopySpots: { x: number; z: number; r: number }[] = [];

/** Tree trunk positions (for critters that scurry up to them). */
export const treeSpots: THREE.Vector3[] = [];

// Falling leaves: GPU-animated in life.ts (they fall wherever canopySpots says there are leafy crowns).

/** Glowing mushrooms and fireflies make the forests feel magical. */
function buildMushroomsAndFireflies() {
  const stem = colorize(new THREE.CylinderGeometry(0.06, 0.09, 0.35, 5).translate(0, 0.17, 0), 0xe8e0d0);
  const stems: THREE.Matrix4[] = [],
    caps: THREE.Matrix4[] = [],
    capTint: THREE.Color[] = [];
  const glowColors = [0x40e0ff, 0xb05cff, 0x5cffb0];
  const m = new THREE.Matrix4();
  const flyPos: number[] = [];
  for (const f of [FOREST_W, FOREST_E]) {
    for (let i = 0; i < 320; i++) {
      const a = rng() * Math.PI * 2,
        d = Math.sqrt(rng()) * f.r;
      const x = f.x + Math.cos(a) * d,
        z = f.z + Math.sin(a) * d;
      if (!openGround(x, z)) continue;
      const y = heightAt(x, z);
      if (i % 2 === 0 && isFree(x, z, 0.3)) {
        const s = range(0.7, 1.8);
        m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
        stems.push(m.clone());
        m.compose(new THREE.Vector3(x, y + 0.36 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.55, s));
        caps.push(m.clone());
        capTint.push(new THREE.Color(glowColors[i % 3]).multiplyScalar(1.3));
      }
      flyPos.push(x, y + range(0.6, 3.5), z);
    }
  }
  instanced(stem, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), stems, undefined, false);
  const capMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    caps.length,
  );
  caps.forEach((mm, i) => {
    capMesh.setMatrixAt(i, mm);
    capMesh.setColorAt(i, capTint[i]);
  });
  scene.add(capMesh);

  fireflyMat = glowPointsMaterial(fireflyColor.clone(), 0.35, 22);
  fireflies = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(flyPos, 3)),
    fireflyMat,
  );
  fireflyBase = Float32Array.from(flyPos);
  scene.add(fireflies);
}

function flowerHead(ws: number, hs: number) {
  // five petals around a golden centre; the head is tinted per flower
  const petals: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    petals.push(
      colorize(new THREE.SphereGeometry(0.06, ws, hs).scale(1, 0.25, 0.55).translate(0.065, 0, 0).rotateY(a), 0xffffff),
    );
  }
  petals.push(colorize(new THREE.SphereGeometry(0.035, ws, hs).scale(1, 0.6, 1).translate(0, 0.01, 0), 0xffc23a));
  return mergeGeometries(petals);
}

/** Flowers are a pixel or two past this (and deep in the haze): they shrink away and are not drawn. */
const FLOWER_FAR = 110;

function buildFlowers() {
  // the stem is shared green; past ~45 m a low-poly head and stem (a few pixels tall by then) take over
  const head = flowerHead(6, 4),
    headLo = flowerHead(4, 2);
  const stem = mergeGeometries([
    colorize(new THREE.CylinderGeometry(0.008, 0.012, 1, 4).translate(0, 0.5, 0), 0x4f8a37),
    colorize(new THREE.SphereGeometry(0.06, 5, 3).scale(1, 0.2, 0.4).translate(0.05, 0.35, 0), 0x5a963c),
  ]);
  const stemLo = colorize(new THREE.CylinderGeometry(0.008, 0.012, 1, 3, 1, true).translate(0, 0.5, 0), 0x4f8a37);
  const colors = [0xff6b8a, 0xffd166, 0xf8f8ff, 0xb388ff, 0xff9f43, 0x6ec6ff];
  const heads: THREE.Matrix4[] = [],
    stems: THREE.Matrix4[] = [],
    tint: THREE.Color[] = [];
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion();
  for (let i = 0; i < 2200; i++) {
    const cx = range(-140, 140),
      cz = range(-140, 140);
    if (!openGround(cx, cz) && distCity(cx, cz) > CITY.r + 4) continue;
    if (distCity(cx, cz) < 18 || roadDistance(cx, cz) < 4) continue;
    const col = colors[Math.floor(rng() * colors.length)];
    for (let k = 0; k < 6; k++) {
      const x = cx + range(-1.6, 1.6),
        z = cz + range(-1.6, 1.6);
      if (roadDistance(x, z) < 3 || distCity(x, z) < CITY.r - 3) continue;
      const h = range(0.35, 0.6),
        y = heightAt(x, z);
      q.setFromEuler(new THREE.Euler(range(-0.2, 0.2), rng() * 6.28, range(-0.2, 0.2)));
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, h, 1));
      stems.push(m.clone());
      m.compose(new THREE.Vector3(x, y + h, z), q, new THREE.Vector3(1, 1, 1).multiplyScalar(range(0.8, 1.3)));
      heads.push(m.clone());
      tint.push(new THREE.Color(col).multiplyScalar(range(0.85, 1.1)));
    }
  }
  // stems bend from the root, heads ride on the stem tips; both part around the player's legs
  const stemMat = farShrink(swayMaterial(false, 0.2, 'stem', false), FLOWER_FAR - 22, FLOWER_FAR - 2);
  const headMat = farShrink(swayMaterial(false, 0.2, 'head', false), FLOWER_FAR - 22, FLOWER_FAR - 2);
  stemMat.roughness = headMat.roughness = 0.6;
  instanced(stem, stemMat, stems, undefined, false, undefined, { far: FLOWER_FAR, lod: stemLo, lodAt: 45 });
  instanced(head, headMat, heads, tint, false, undefined, { far: FLOWER_FAR, lod: headLo, lodAt: 45 });
}

let fireflies: THREE.Points | null = null;
let fireflyMat: THREE.ShaderMaterial | null = null;
const fireflyColor = new THREE.Color(0xd8ff7a).multiplyScalar(3);
let fireflyBase = new Float32Array();
export function updateNature(t: number, _center?: THREE.Vector3) {
  if (!fireflies || !fireflyMat) return;
  // they come out as the light goes: gone in daylight, faint in the forest gloom of late afternoon, full at dusk
  const amt = Math.max(daylight.night, 1 - smoothstep(0.12, 0.45, daylight.light));
  (fireflyMat.uniforms.uColor.value as THREE.Color).copy(fireflyColor).multiplyScalar(amt);
  fireflies.visible = amt > 0.01;
  if (!fireflies.visible) return;
  const p = fireflies.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const bx = fireflyBase[i * 3],
      by = fireflyBase[i * 3 + 1],
      bz = fireflyBase[i * 3 + 2];
    p.setXYZ(
      i,
      bx + Math.sin(t * 0.5 + i) * 0.8,
      by + Math.sin(t * 0.9 + i * 1.7) * 0.4,
      bz + Math.cos(t * 0.4 + i * 0.7) * 0.8,
    );
  }
  p.needsUpdate = true;
}
