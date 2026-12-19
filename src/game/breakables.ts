import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../core/engine';
import { RAPIER, world, staticBody, isScenery } from '../core/physics';
import { sfx3d } from '../core/audio';
import { mulberry32 } from '../core/math';
import { fx } from './fx';
import { game, type Hittable, type HitInfo } from './state';
import { heightAt, inCrypt, MARSH_WATER, BANDITS, RUINS, CASTLE, HAMLET } from '../world/layout';
import { WAYSIDE } from '../world/wayside';
import { dropGold, dropOrb } from './combat';

/**
 * Things you can smash: wooden crates, banded barrels and clay pots.
 *
 * - All props of one kind are a single InstancedMesh (3 draw calls for every prop in the world).
 * - A blow (sword, ability, horse slash, ember bolt) bursts the prop into real pieces: planks, staves,
 *   hoops, potsherds. They fly out along the blow, tumble, bounce, come to rest lying flat and sink away.
 *   The pieces share one pooled InstancedMesh (also used for grass clippings).
 * - Some hold coins, a heal orb or (rarely) a potion.
 * - A smashed prop comes back after a long while, once you are far away and cannot see it happen.
 * - Clusters are placed at runtime around a few anchors (Redcap Hollow, the Old Watch, the wayside camps,
 *   the castle courtyard, Millbrook): every spot is checked against the static colliders so nothing ends up
 *   inside a tent, a wall or a tree.
 */

export type PropKind = 'crate' | 'barrel' | 'pot';
const KINDS: PropKind[] = ['crate', 'barrel', 'pot'];
const RESPAWN_AFTER = 300; // s
const RESPAWN_DIST = 55; // m: only respawn when the player is at least this far away
const prand = mulberry32(90210); // build-time placement: never touches the world's shared seeded rng
const R = Math.random;
const rr = (a: number, b: number) => a + R() * (b - a);

// ---------- prop meshes ----------
function part(g: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  n.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  const c = new THREE.Color(hex),
    col = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) {
    col[i] = c.r;
    col[i + 1] = c.g;
    col[i + 2] = c.b;
  }
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return n;
}
function crateGeo() {
  const S = 0.8,
    h = S / 2,
    P = 0x6a4729,
    B = 0xa57a48;
  const parts = [part(new THREE.BoxGeometry(S - 0.04, S - 0.04, S - 0.04), B, 0, h, 0)];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      parts.push(part(new THREE.BoxGeometry(0.1, S, 0.1), P, sx * (h - 0.04), h, sz * (h - 0.04)));
  for (const y of [0.05, S - 0.05])
    for (const s of [-1, 1]) {
      parts.push(part(new THREE.BoxGeometry(S, 0.09, 0.07), P, 0, y, s * (h - 0.025)));
      parts.push(part(new THREE.BoxGeometry(0.07, 0.09, S), P, s * (h - 0.025), y, 0));
    }
  // diagonal braces on each side
  const L = Math.SQRT2 * (S - 0.16);
  for (const s of [-1, 1]) {
    parts.push(part(new THREE.BoxGeometry(L, 0.08, 0.04), P, 0, h, s * (h - 0.01), 0, 0, (Math.PI / 4) * s));
    parts.push(part(new THREE.BoxGeometry(0.04, 0.08, L), P, s * (h - 0.01), h, 0, (Math.PI / 4) * s, 0, 0));
  }
  return mergeGeometries(parts)!;
}
function lathe(profile: [number, number][], seg: number, hex: number, y = 0) {
  return part(
    new THREE.LatheGeometry(
      profile.map(([r, h]) => new THREE.Vector2(r, h)),
      seg,
    ),
    hex,
    0,
    y,
  );
}
function barrelGeo() {
  const W = 0x87552b,
    HOOP = 0x34343a,
    LID = 0x6e4524;
  const prof: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    prof.push([0.36 + Math.sin(t * Math.PI) * 0.07, t * 0.98]);
  }
  const parts = [lathe(prof, 12, W)];
  for (const t of [0.12, 0.88]) {
    const r = 0.36 + Math.sin(t * Math.PI) * 0.07 + 0.012;
    parts.push(part(new THREE.CylinderGeometry(r, r, 0.07, 12, 1, true), HOOP, 0, t * 0.98));
  }
  parts.push(part(new THREE.CylinderGeometry(0.35, 0.35, 0.02, 12), LID, 0, 0.95));
  return mergeGeometries(parts)!;
}
function potGeo() {
  const CLAY = 0xb0603a,
    RIM = 0x8a4428,
    BAND = 0xd9a46a;
  const body: [number, number][] = [
    [0.0, 0],
    [0.16, 0.0],
    [0.26, 0.1],
    [0.31, 0.26],
    [0.29, 0.42],
    [0.2, 0.56],
    [0.13, 0.62],
  ];
  const parts = [lathe(body, 12, CLAY)];
  parts.push(
    lathe(
      [
        [0.13, 0.61],
        [0.17, 0.66],
        [0.17, 0.7],
        [0.12, 0.7],
      ],
      12,
      RIM,
    ),
  );
  parts.push(part(new THREE.CylinderGeometry(0.312, 0.31, 0.05, 12, 1, true), BAND, 0, 0.3));
  return mergeGeometries(parts)!;
}

interface Prop extends Hittable {
  prop: true;
  kind: PropKind;
  idx: number; // instance index in its kind's mesh
  x: number;
  z: number;
  y: number;
  yaw: number;
  s: number;
  broken: boolean;
  brokenT: number;
  collider: RAPIER.Collider | null;
}
const props: Prop[] = [];
const meshes = {} as Record<PropKind, THREE.InstancedMesh>;
const CAP: Record<PropKind, number> = { crate: 90, barrel: 90, pot: 90 };
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function ensureMeshes() {
  if (meshes.crate) return;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  const geos: Record<PropKind, THREE.BufferGeometry> = { crate: crateGeo(), barrel: barrelGeo(), pot: potGeo() };
  for (const k of KINDS) {
    const m = new THREE.InstancedMesh(geos[k], mat, CAP[k]);
    m.count = 0;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false; // spread over the whole map; the instance count is tiny
    scene.add(m);
    meshes[k] = m;
  }
}
const SIZE: Record<PropKind, { r: number; h: number }> = {
  crate: { r: 0.5, h: 0.8 },
  barrel: { r: 0.44, h: 1 },
  pot: { r: 0.32, h: 0.7 },
};

function place(p: Prop, on: boolean) {
  const mesh = meshes[p.kind];
  if (on) {
    _q.setFromAxisAngle(_p.set(0, 1, 0), p.yaw);
    mesh.setMatrixAt(p.idx, _m.compose(_p.set(p.x, p.y, p.z), _q, _s.setScalar(p.s)));
  } else mesh.setMatrixAt(p.idx, ZERO);
  mesh.instanceMatrix.needsUpdate = true;
  if (on && !p.collider) {
    const sz = SIZE[p.kind];
    p.collider = world.createCollider(
      RAPIER.ColliderDesc.cylinder((sz.h * p.s) / 2, sz.r * p.s).setTranslation(p.x, p.y + (sz.h * p.s) / 2, p.z),
      staticBody,
    );
  } else if (!on && p.collider) {
    world.removeCollider(p.collider, false);
    p.collider = null;
  }
}

/** Place one breakable prop at (x, z). Returns false when the kind is full. */
export function spawnProp(x: number, z: number, kind: PropKind, yaw = prand() * 6.28, scale = 1) {
  ensureMeshes();
  const mesh = meshes[kind];
  if (mesh.count >= CAP[kind]) return false;
  const y = heightAt(x, z);
  const sz = SIZE[kind];
  const p: Prop = {
    prop: true,
    kind,
    idx: mesh.count++,
    x,
    z,
    y,
    yaw,
    s: scale,
    broken: false,
    brokenT: 0,
    collider: null,
    position: new THREE.Vector3(x, y, z),
    radius: sz.r * scale,
    height: sz.h * scale,
    canBeHit: () => !p.broken,
    onHit: (info: HitInfo) => smash(p, info),
  };
  props.push(p);
  game.targets.push(p);
  place(p, true);
  return true;
}

// ---------- pieces: pooled tumbling shards (also grass clippings) ----------
const MAX_SHARDS = 360;
interface Shard {
  on: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  wx: number;
  wy: number;
  wz: number;
  sx: number;
  sy: number;
  sz: number;
  life: number;
  max: number;
  grav: number;
  drag: number;
  flutter: number;
  rest: boolean;
  ph: number;
  tick: number; // tick: landing sound, 0 none, 1 wood, 2 clay
}
const shards: Shard[] = Array.from({ length: MAX_SHARDS }, () => ({
  on: false,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  wx: 0,
  wy: 0,
  wz: 0,
  sx: 1,
  sy: 1,
  sz: 1,
  life: 0,
  max: 1,
  grav: 20,
  drag: 0.3,
  flutter: 0,
  rest: false,
  ph: 0,
  tick: 0,
}));
let shardMesh: THREE.InstancedMesh | null = null,
  nextShard = 0,
  liveShards = 0;
/** What the next shards sound like when they land (set around a smash). */
let shardTick = 0;
const _c = new THREE.Color();

function ensureShards() {
  if (shardMesh) return shardMesh;
  shardMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85, side: THREE.DoubleSide }),
    MAX_SHARDS,
  );
  shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < MAX_SHARDS; i++) {
    shardMesh.setMatrixAt(i, ZERO);
    shardMesh.setColorAt(i, _c.setRGB(1, 1, 1));
  }
  shardMesh.frustumCulled = false;
  shardMesh.castShadow = true;
  scene.add(shardMesh);
  return shardMesh;
}

/**
 * Throw one piece. Size (sx, sy, sz): keep the thinnest side in sz, so it comes to rest lying flat.
 * flutter > 0: light things (grass) that drift and see-saw instead of tumbling.
 */
export function shard(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  sx: number,
  sy: number,
  sz: number,
  color: THREE.Color,
  life = 5,
  grav = 20,
  drag = 0.3,
  flutter = 0,
) {
  const mesh = ensureShards();
  const i = nextShard;
  nextShard = (nextShard + 1) % MAX_SHARDS;
  const s = shards[i];
  if (!s.on) liveShards++;
  Object.assign(s, {
    on: true,
    x,
    y,
    z,
    vx,
    vy,
    vz,
    sx,
    sy,
    sz,
    life,
    max: life,
    grav,
    drag,
    flutter,
    rest: false,
    ph: R() * 6.28,
    tick: flutter > 0 ? 0 : shardTick,
  });
  s.rx = R() * 6.28;
  s.ry = R() * 6.28;
  s.rz = R() * 6.28;
  const spin = flutter > 0 ? 4 : 14;
  s.wx = rr(-spin, spin);
  s.wy = rr(-spin, spin);
  s.wz = rr(-spin, spin);
  mesh.setColorAt(i, color);
  mesh.instanceColor!.needsUpdate = true;
}

const nearestQuarter = (a: number, odd: boolean) => {
  // nearest angle of the form k*PI (odd=false) or PI/2 + k*PI (odd=true)
  const off = odd ? Math.PI / 2 : 0;
  return Math.round((a - off) / Math.PI) * Math.PI + off;
};

function updateShards(dt: number) {
  if (!shardMesh || liveShards === 0) return;
  const mesh = shardMesh;
  for (let i = 0; i < MAX_SHARDS; i++) {
    const s = shards[i];
    if (!s.on) continue;
    s.life -= dt;
    if (s.life <= 0) {
      s.on = false;
      liveShards--;
      mesh.setMatrixAt(i, ZERO);
      continue;
    }
    const g = heightAt(s.x, s.z);
    if (!s.rest) {
      s.vy -= s.grav * dt;
      const k = Math.max(0, 1 - s.drag * dt);
      s.vx *= k;
      s.vy *= s.flutter > 0 ? k : 1;
      s.vz *= k;
      if (s.flutter > 0) {
        // see-saw down like a leaf
        s.ph += dt * 7;
        s.vx += Math.cos(s.ph) * s.flutter * dt * 6;
        s.vz += Math.sin(s.ph * 0.7) * s.flutter * dt * 6;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.wx * dt;
      s.ry += s.wy * dt;
      s.rz += s.wz * dt;
      const floor = g + s.sz * 0.5;
      if (s.y < floor) {
        s.y = floor;
        if (s.vy < -2.2 && s.flutter === 0) {
          // now and then a piece is heard landing: rare, quiet, only the first hard bounce
          if (s.tick && s.vy < -4 && R() < 0.08) {
            _at.set(s.x, s.y, s.z);
            sfx3d('debris', _at, s.tick === 2);
          }
          s.tick = 0;
          s.vy *= -0.32;
          s.vx *= 0.55;
          s.vz *= 0.55;
          s.wx *= 0.5;
          s.wy *= 0.5;
          s.wz *= 0.5;
        } else {
          s.rest = true;
          s.vx = s.vy = s.vz = 0;
        }
      }
    } else {
      // settle flat: the thin local z axis turns to point up (Euler XYZ: rx = +-PI/2, ry = 0 or PI)
      const k = Math.min(1, dt * 10);
      s.rx += (nearestQuarter(s.rx, true) - s.rx) * k;
      s.ry += (nearestQuarter(s.ry, false) - s.ry) * k;
      s.y += (g + s.sz * 0.5 - s.y) * k;
    }
    // the last second: sink into the ground and shrink
    const fade = Math.min(1, s.life / Math.min(1.2, s.max * 0.4));
    const sink = s.rest ? (1 - fade) * 0.12 : 0;
    _e.set(s.rx, s.ry, s.rz);
    _q.setFromEuler(_e);
    const sc = s.flutter > 0 ? fade : 0.35 + 0.65 * fade;
    mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y - sink, s.z), _q, _s.set(s.sx * sc, s.sy * sc, s.sz * sc)));
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// ---------- smashing ----------
const WOOD = new THREE.Color(0xa57a48),
  WOOD_D = new THREE.Color(0x6a4729),
  STAVE = new THREE.Color(0x87552b),
  HOOP = new THREE.Color(0x34343a),
  CLAY = new THREE.Color(0xb0603a),
  CLAY_IN = new THREE.Color(0x5a3020),
  BAND = new THREE.Color(0xd9a46a);
const DUST = new THREE.Color(0.62, 0.52, 0.4),
  CLAY_DUST = new THREE.Color(0.72, 0.5, 0.36);
const _dir = new THREE.Vector3(),
  _at = new THREE.Vector3();

function burst(
  p: Prop,
  n: number,
  push: number,
  sx: [number, number],
  sy: [number, number],
  sz: [number, number],
  cols: THREE.Color[],
  hMax: number,
) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28,
      r = rr(0.05, p.radius * 0.8);
    const ox = Math.cos(a) * r,
      oz = Math.sin(a) * r;
    const out = rr(1.5, 4);
    _c.copy(cols[i % cols.length]).multiplyScalar(rr(0.8, 1.15));
    shard(
      p.x + ox,
      p.y + rr(0.1, hMax) * p.s,
      p.z + oz,
      Math.cos(a) * out + _dir.x * push * rr(0.4, 1),
      rr(3, 7),
      Math.sin(a) * out + _dir.z * push * rr(0.4, 1),
      rr(sx[0], sx[1]) * p.s,
      rr(sy[0], sy[1]) * p.s,
      rr(sz[0], sz[1]) * p.s,
      _c,
      rr(4.5, 7),
    );
  }
}

function smash(p: Prop, info: HitInfo) {
  if (p.broken) return;
  p.broken = true;
  p.brokenT = 0;
  place(p, false);
  _dir.copy(info.dir).setY(0);
  if (_dir.lengthSq() < 1e-4) _dir.set(0, 0, 1);
  _dir.normalize();
  const push = 2.5 + info.knock * 0.35;
  _at.set(p.x, p.y + p.height * 0.5, p.z);
  shardTick = p.kind === 'pot' ? 2 : 1;
  if (p.kind === 'crate') {
    burst(p, 8, push, [0.55, 0.8], [0.1, 0.15], [0.025, 0.04], [WOOD, WOOD, WOOD_D], 0.75);
    burst(p, 4, push, [0.07, 0.1], [0.5, 0.8], [0.06, 0.08], [WOOD_D], 0.6);
    burst(p, 8, push * 1.3, [0.04, 0.12], [0.08, 0.22], [0.02, 0.03], [WOOD, WOOD_D], 0.7);
    fx.dust(_at.setY(p.y + 0.2), 8, DUST);
    sfx3d('splinter', _at, false);
  } else if (p.kind === 'barrel') {
    burst(p, 10, push, [0.13, 0.17], [0.7, 0.95], [0.035, 0.05], [STAVE, STAVE, WOOD_D], 0.6);
    burst(p, 3, push * 0.7, [0.4, 0.55], [0.06, 0.08], [0.025, 0.035], [HOOP], 0.9);
    burst(p, 6, push * 1.3, [0.04, 0.12], [0.08, 0.2], [0.02, 0.03], [STAVE], 0.7);
    fx.dust(_at.setY(p.y + 0.2), 8, DUST);
    sfx3d('splinter', _at, true);
  } else {
    burst(p, 14, push * 0.9, [0.1, 0.2], [0.1, 0.2], [0.02, 0.03], [CLAY, CLAY, CLAY_IN, BAND], 0.6);
    burst(p, 8, push * 1.4, [0.03, 0.07], [0.03, 0.07], [0.02, 0.03], [CLAY, CLAY_IN], 0.5);
    fx.dust(_at.setY(p.y + 0.15), 6, CLAY_DUST);
    sfx3d('shatter', _at);
  }
  shardTick = 0;
  // what was inside
  const roll = R();
  _at.set(p.x, p.y, p.z);
  if (roll < 0.3) dropGold(_at, 2 + Math.floor(R() * (p.kind === 'pot' ? 6 : 10)));
  else if (roll < 0.45) dropOrb(_at, 'heal', 15);
  else if (roll < (p.kind === 'pot' ? 0.52 : 0.48)) dropOrb(_at, 'potion', 1);
}

// ---------- placement ----------
const _shape = new RAPIER.Cylinder(0.4, 0.55);
const IDQ = { x: 0, y: 0, z: 0, w: 1 };
function spotFree(x: number, z: number) {
  if (inCrypt(x, z)) return false;
  const y = heightAt(x, z);
  if (y < MARSH_WATER + 0.15) return false; // not in the water
  // flat enough
  for (const [dx, dz] of [
    [0.6, 0],
    [-0.6, 0],
    [0, 0.6],
    [0, -0.6],
  ])
    if (Math.abs(heightAt(x + dx, z + dz) - y) > 0.3) return false;
  for (const p of props) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 0.85 ** 2) return false;
  let blocked = false;
  world.intersectionsWithShape(
    { x, y: y + 0.75, z },
    IDQ,
    _shape,
    () => {
      blocked = true;
      return false;
    },
    undefined,
    undefined,
    undefined,
    undefined,
    (c) => isScenery(c),
  );
  return !blocked;
}

interface Cluster {
  x: number;
  z: number;
  r0: number;
  r1: number;
  groups: number;
  mix: PropKind[];
}
const pending: Cluster[] = [];

/** Queue a few little groups of props in a ring r0..r1 around (x, z). Placed on the first update (colliders exist then). */
export function propCluster(x: number, z: number, r0: number, r1: number, groups: number, mix: PropKind[]) {
  pending.push({ x, z, r0, r1, groups, mix });
}

function resolveClusters() {
  for (const c of pending) {
    let made = 0;
    for (let tries = 0; tries < 80 && made < c.groups; tries++) {
      const a = prand() * 6.28,
        d = c.r0 + prand() * (c.r1 - c.r0);
      const gx = c.x + Math.cos(a) * d,
        gz = c.z + Math.sin(a) * d;
      if (!spotFree(gx, gz)) continue;
      made++;
      // a little group: 2-4 props shoulder to shoulder, the odd one a step apart
      const n = 2 + Math.floor(prand() * 3);
      const k0 = c.mix[Math.floor(prand() * c.mix.length)];
      spawnProp(gx, gz, k0, prand() * 6.28, 0.9 + prand() * 0.2);
      for (let i = 1, t = 0; i < n && t < 12; t++) {
        const b = prand() * 6.28,
          kind = prand() < 0.6 ? k0 : c.mix[Math.floor(prand() * c.mix.length)];
        const sp = kind === 'pot' ? 0.7 : 0.95;
        const px = gx + Math.cos(b) * sp * (1 + (i - 1) * 0.6),
          pz = gz + Math.sin(b) * sp * (1 + (i - 1) * 0.6);
        if (!spotFree(px, pz)) continue;
        spawnProp(px, pz, kind, prand() * 6.28, kind === 'pot' ? 0.75 + prand() * 0.4 : 0.85 + prand() * 0.25);
        i++;
      }
    }
  }
  pending.length = 0;
}

// ---------- per frame ----------
let started = 0,
  checkT = 0;
export function updateBreakables(dt: number) {
  // wait two frames so the physics broad phase knows every static collider before placing clusters
  if (pending.length && ++started > 2) resolveClusters();
  updateShards(dt);
  checkT -= dt;
  if (checkT > 0) return;
  checkT = 2;
  const pl = game.player.position;
  for (const p of props) {
    if (!p.broken) continue;
    p.brokenT += 2;
    if (p.brokenT > RESPAWN_AFTER && (p.x - pl.x) ** 2 + (p.z - pl.z) ** 2 > RESPAWN_DIST ** 2) {
      p.broken = false;
      place(p, true);
    }
  }
}

/** The swish of a blade through grass. k 0..1: how much was cut. */
export function rustle(pos: THREE.Vector3, k = 1) {
  sfx3d('grassCut', pos, k);
}

/** Testing: every prop, and smash the nearest one. */
export const propsDebug = {
  get list() {
    return props.map((p) => [p.kind, +p.x.toFixed(1), +p.z.toFixed(1), p.broken]);
  },
  nearest(x: number, z: number) {
    let best: Prop | null = null,
      bd = Infinity;
    for (const p of props) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (!p.broken && d < bd) {
        bd = d;
        best = p;
      }
    }
    return best ? { kind: best.kind, x: best.x, z: best.z, d: Math.sqrt(bd) } : null;
  },
  respawnAll() {
    for (const p of props)
      if (p.broken) {
        p.broken = false;
        place(p, true);
      }
  },
};

/** The world's clusters of breakables. Call once after the world (and its colliders) is built. */
export function buildBreakables() {
  // Redcap Hollow: the bandits' stores between the tents, and by the gate
  propCluster(BANDITS.x, BANDITS.z, 5, 13, 4, ['crate', 'barrel', 'barrel', 'crate']);
  propCluster(BANDITS.x, BANDITS.z, 13, 22, 3, ['crate', 'barrel', 'pot']);
  // the Old Watch: the dead garrison's old stores, mostly pots and crates
  propCluster(RUINS.x, RUINS.z, 4, 17, 4, ['pot', 'pot', 'crate', 'barrel']);
  // the wayside camps
  propCluster(WAYSIDE.cart.x, WAYSIDE.cart.z, 4, 7, 1, ['pot', 'crate']);
  propCluster(WAYSIDE.woodcut.x, WAYSIDE.woodcut.z, 5, 9, 2, ['barrel', 'crate', 'pot']);
  propCluster(WAYSIDE.waystation.x, WAYSIDE.waystation.z, 5, 9, 1, ['pot', 'pot', 'barrel']);
  propCluster(WAYSIDE.hermit.x, WAYSIDE.hermit.z, 3, 6, 1, ['pot']);
  // Ravenhold's courtyard: a garrison's supplies, long abandoned
  propCluster(CASTLE.x, CASTLE.z, 8, 27, 5, ['barrel', 'crate', 'crate', 'pot']);
  // Millbrook: pots and barrels by the cottages
  propCluster(HAMLET.x, HAMLET.z, 8, 20, 3, ['pot', 'barrel', 'pot', 'crate']);
}
