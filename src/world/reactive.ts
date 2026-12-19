import * as THREE from 'three';
import { scene, timeUniform } from '../core/engine';
import { sfx3d, bowWave } from '../core/audio';
import { fx } from '../game/fx';
import { game } from '../game/state';
import { dropOrb } from '../game/combat';
import { shard, rustle, updateBreakables } from '../game/breakables';
import { horse, isMounted } from '../actors/horse';
import { cutGrass, grassCutAt, grassDensity } from './terrain';
import {
  heightAt,
  inCrypt,
  roadDistance,
  distLake,
  distCity,
  distCastle,
  LAKE,
  MARSH,
  MARSH_WATER,
  HAMLET,
  BANDITS,
  CITY,
  CASTLE,
  GRAVEYARD,
  WORLD_SIZE,
} from './layout';

/**
 * The world answering back, in small ways:
 * - cut grass: a sword swing mows the grass it passes through, clippings flutter off, and now and then
 *   a coin or a heal orb was hiding in it. It grows back after about a minute (the mask lives in terrain.ts).
 * - wading: in the lake shallows and the fen pools, feet kick up droplets, every step leaves a ring that
 *   spreads behind you, and pushing through deeper water raises a bow wave.
 * - footprints: boots and hooves press prints into mud, sand, snow and dirt paths; they fade over ~20 s.
 * Rings and prints are pooled instanced quads whose fade runs in the shader from a birth time: no per-frame
 * CPU work for them at all, one draw call each.
 */

const WATER_Y = MARSH_WATER; // the lake surface sits at the same level as the fen pools
const R = Math.random;
const rr = (a: number, b: number) => a + R() * (b - a);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------------------------------------------------------------------------------------------
// Cut grass
// ---------------------------------------------------------------------------------------------
const GREEN = [
  new THREE.Color(0x5f8a2c),
  new THREE.Color(0x86a83c),
  new THREE.Color(0x3f6a22),
  new THREE.Color(0xa6a848),
];
const _c = new THREE.Color(),
  _v = new THREE.Vector3();

/**
 * A blow sweeps through the grass. Arcs of PI or more (spins, novas) mow a circle around the striker,
 * narrower swings mow a disc in front.
 */
export function strikeGrass(origin: THREE.Vector3, facing: number, reach: number, arc: number) {
  if (inCrypt(origin.x, origin.z)) return;
  const gy = heightAt(origin.x, origin.z);
  if (origin.y - gy > 1.3) return; // on a roof, a ledge or a bridge
  const fx_ = Math.sin(facing),
    fz = Math.cos(facing);
  const wide = arc >= 2.5;
  const r = wide ? Math.min(reach * 0.95, 7) : reach * 0.62;
  const cx = origin.x + (wide ? 0 : fx_ * reach * 0.5),
    cz = origin.z + (wide ? 0 : fz * reach * 0.5);
  // how much standing grass is in the swath?
  let live = 0;
  const N = 10;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283,
      d = i === 0 ? 0 : r * (i % 2 ? 0.45 : 0.85);
    const x = cx + Math.cos(a) * d,
      z = cz + Math.sin(a) * d;
    if (grassDensity(x, z) > 0.3 && !grassCutAt(x, z)) live++;
  }
  if (!live) return;
  cutGrass(cx, cz, r);
  // clippings: blade tips flung off along the swing, see-sawing down
  const n = Math.min(40, live * (wide ? 5 : 4));
  const side = R() < 0.5 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283,
      d = Math.sqrt(R()) * r;
    const x = cx + Math.cos(a) * d,
      z = cz + Math.sin(a) * d;
    if (grassDensity(x, z) < 0.3) continue;
    const y = heightAt(x, z) + rr(0.15, 0.45);
    let vx: number, vz: number;
    if (wide) {
      vx = Math.cos(a) * rr(1.5, 3.5);
      vz = Math.sin(a) * rr(1.5, 3.5);
    } // flung outwards
    else {
      const s = side * rr(1.5, 3.5);
      vx = fz * s + fx_ * rr(0.5, 2);
      vz = -fx_ * s + fz * rr(0.5, 2);
    } // across the cut
    _c.copy(GREEN[i % GREEN.length]).multiplyScalar(rr(0.85, 1.15));
    shard(x, y, z, vx, rr(2, 4.5), vz, rr(0.03, 0.045), rr(0.16, 0.3), 0.008, _c, rr(2, 3.2), 4.5, 2.2, rr(0.8, 1.6));
  }
  rustle(_v.set(cx, gy, cz), live / N);
  // something was hiding in there
  if (live >= 4) {
    const roll = R();
    if (roll < 0.05) dropOrb(_v.set(cx, heightAt(cx, cz) - 0.6, cz), 'gold', 1 + Math.floor(R() * 3));
    else if (roll < 0.075) dropOrb(_v.set(cx, heightAt(cx, cz) - 0.6, cz), 'heal', 10);
  }
}

// ---------------------------------------------------------------------------------------------
// Ground height of the actual terrain triangles (the render mesh is a 2 m grid: heightAt between
// vertices is the noise, not the flat triangle you see). Used to lay prints flush on the ground.
// ---------------------------------------------------------------------------------------------
const SEG = 360,
  CELL = WORLD_SIZE / SEG,
  HALF = WORLD_SIZE / 2;
const _n = new THREE.Vector3();
function meshGround(x: number, z: number, normal: THREE.Vector3) {
  const gx = (x + HALF) / CELL,
    gz = (z + HALF) / CELL;
  const ix = Math.floor(gx),
    iz = Math.floor(gz);
  const u = gx - ix,
    v = gz - iz;
  const x0 = ix * CELL - HALF,
    z0 = iz * CELL - HALF;
  const ha = heightAt(x0, z0),
    hb = heightAt(x0, z0 + CELL),
    hd = heightAt(x0 + CELL, z0);
  // the plane's diagonal runs from (x0, z0+CELL) to (x0+CELL, z0)
  if (u + v <= 1) {
    normal.set(-(hd - ha) / CELL, 1, -(hb - ha) / CELL).normalize();
    return ha + (hd - ha) * u + (hb - ha) * v;
  }
  const hc = heightAt(x0 + CELL, z0 + CELL);
  normal.set(-(hc - hb) / CELL, 1, -(hc - hd) / CELL).normalize();
  return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}

// ---------------------------------------------------------------------------------------------
// Pooled decals: one instanced quad mesh, per-instance data in a vec4 attribute
// ---------------------------------------------------------------------------------------------
function decalPool(max: number, vert: string, frag: string, order: number) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI); // flat, uv.y runs towards +z
  const data = new Float32Array(max * 4);
  for (let i = 0; i < max; i++) data[i * 4] = -1e4; // birth time: never
  const attr = new THREE.InstancedBufferAttribute(data, 4);
  attr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aD', attr);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    vertexShader: `
      attribute vec4 aD;
      uniform float uTime;
      varying vec2 vUv;
      varying vec4 vD;
      varying float vAge;
      ${vert}`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec4 vD;
      varying float vAge;
      ${frag}`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.InstancedMesh(g, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < max; i++) mesh.setMatrixAt(i, zero);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  scene.add(mesh);
  let next = 0,
    lo = max,
    hi = -1;
  return {
    mesh,
    /** Claim the next slot: write its matrix and data. Uploads only the touched range. */
    add(m: THREE.Matrix4, a: number, b: number, c: number, d: number) {
      const i = next;
      next = (next + 1) % max;
      mesh.setMatrixAt(i, m);
      data[i * 4] = a;
      data[i * 4 + 1] = b;
      data[i * 4 + 2] = c;
      data[i * 4 + 3] = d;
      lo = Math.min(lo, i);
      hi = Math.max(hi, i);
    },
    flush() {
      if (hi < 0) return;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(lo * 16, (hi - lo + 1) * 16);
      mesh.instanceMatrix.needsUpdate = true;
      attr.clearUpdateRanges();
      attr.addUpdateRange(lo * 4, (hi - lo + 1) * 4);
      attr.needsUpdate = true;
      lo = max;
      hi = -1;
    },
  };
}

// Water rings. aD = (birth, life, r0, r1). The quad grows from r0 to r1 with an ease-out.
const RINGS = 120;
let rings: ReturnType<typeof decalPool> | null = null;
// Footprints. aD = (birth, kind 0 boot / 1 hoof, mirror +-1, strength)
const PRINTS = 260;
const PRINT_LIFE = 20;
let prints: ReturnType<typeof decalPool> | null = null;

function ensurePools() {
  if (rings) return;
  rings = decalPool(
    RINGS,
    /* glsl */ `
    void main() {
      vD = aD;
      vAge = clamp((uTime - aD.x) / aD.y, 0.0, 1.0);
      float e = 1.0 - (1.0 - vAge) * (1.0 - vAge);
      float r = mix(aD.z, aD.w, e) * 2.0;
      vUv = uv;
      vec3 p = position * vec3(r, 1.0, r);
      if (uTime - aD.x > aD.y || uTime < aD.x) p = vec3(0.0);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }`,
    /* glsl */ `
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      if (d > 1.0) discard;
      // a bright crest at the rim and a fainter one inside it, fading as it spreads
      float crest = smoothstep(0.74, 0.9, d) * (1.0 - smoothstep(0.92, 1.0, d));
      float inner = smoothstep(0.45, 0.58, d) * (1.0 - smoothstep(0.6, 0.72, d)) * 0.45;
      float fade = (1.0 - vAge) * (1.0 - vAge) * smoothstep(0.0, 0.06, vAge);
      float a = (crest + inner) * fade * 0.55;
      if (a < 0.004) discard;
      gl_FragColor = vec4(vec3(0.86, 0.94, 0.98), a);
    }`,
    3,
  );
  prints = decalPool(
    PRINTS,
    /* glsl */ `
    void main() {
      vD = aD;
      vAge = uTime - aD.x;
      vUv = vec2(aD.z < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
      vec3 p = position;
      if (vAge > ${PRINT_LIFE}.0 || vAge < 0.0) p = vec3(0.0);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }`,
    /* glsl */ `
    float ell(vec2 p, vec2 c, vec2 r) { return length((p - c) / r); }
    void main() {
      vec2 p = vUv;
      float d;
      if (vD.y < 0.5) {
        // a boot: ball of the foot (turned out a touch) and a separate heel
        float sole = ell(p, vec2(0.53, 0.66), vec2(0.36, 0.3));
        float heel = ell(p, vec2(0.47, 0.2), vec2(0.28, 0.17));
        d = min(sole, heel);
      } else {
        // a hoof: a rounded U, open at the back
        d = ell(p, vec2(0.5, 0.52), vec2(0.44, 0.44));
        if (ell(p, vec2(0.5, 0.12), vec2(0.14, 0.36)) < 1.0) discard;
      }
      if (d > 1.0) discard;
      float fade = 1.0 - smoothstep(${PRINT_LIFE - 7}.0, ${PRINT_LIFE}.0, vAge);
      fade *= smoothstep(0.0, 0.15, vAge);
      // pressed-in centre, a soft darker rim where the edge is pushed up
      float body = 0.55 + 0.45 * smoothstep(0.55, 0.95, d);
      float a = body * (1.0 - smoothstep(0.82, 1.0, d)) * fade * vD.w;
      gl_FragColor = vec4(vec3(0.1, 0.07, 0.045), a * 0.78);
    }`,
    1,
  );
}

const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** A ring spreading on the water at (x, z). stretch < 1 flattens it along `yaw` (a bow wave). */
export function waterRing(x: number, z: number, r0: number, r1: number, life: number, yaw = 0, stretch = 1) {
  ensurePools();
  _q.setFromAxisAngle(UP, yaw);
  rings!.add(_m.compose(_p.set(x, WATER_Y + 0.015, z), _q, _s.set(1, 1, stretch)), timeUniform.value, life, r0, r1);
}

function footprint(x: number, z: number, yaw: number, hoof: boolean, mirror: number, strength: number) {
  ensurePools();
  const y = meshGround(x, z, _n);
  _q.setFromAxisAngle(UP, yaw);
  _q2.setFromUnitVectors(UP, _n);
  _q.premultiply(_q2);
  const w = hoof ? 0.22 : 0.17,
    l = hoof ? 0.24 : 0.33;
  prints!.add(
    _m.compose(_p.set(x, y + 0.012, z), _q, _s.set(w, 1, l)),
    timeUniform.value,
    hoof ? 1 : 0,
    mirror,
    strength,
  );
}

/** How well the ground at (x, z) takes a print: 0 (grass, stone, water) .. 1 (fen mud). */
function softness(x: number, z: number, h: number) {
  if (inCrypt(x, z)) return 0;
  if (h < WATER_Y + 0.03) return 0; // under water: ripples instead
  const near = (p: { x: number; z: number; r: number }, k: number) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.r * k) ** 2;
  if (near(MARSH, 1.15) && !near(GRAVEYARD, 1) && h < WATER_Y + 0.9) return 1;
  if (distLake(x, z) < LAKE.r + 2.5) return 0.85;
  if (h > 30) return 0.9; // snow on the high slopes
  if (distCity(x, z) < CITY.r + 2 || distCastle(x, z) < CASTLE.half + 2) return 0; // paved
  if (roadDistance(x, z) < 2.3) return 0.5;
  if (near(HAMLET, 0.7) || near(BANDITS, 0.75)) return 0.45;
  return 0;
}

// ---------------------------------------------------------------------------------------------
// Movers: who leaves prints and wakes
// ---------------------------------------------------------------------------------------------
interface Track {
  x: number;
  z: number;
  acc: number;
  foot: number;
  idle: number;
  bow: number;
  seen: number;
  sound: number;
}
const tracks = new Map<object, Track>();
let frameNo = 0;
const HOOVES_A = [
    [0.22, 0.7],
    [-0.22, -0.75],
  ],
  HOOVES_B = [
    [-0.22, 0.7],
    [0.22, -0.75],
  ];

function inWater(x: number, z: number) {
  if (inCrypt(x, z)) return false;
  return distLake(x, z) < LAKE.r + 3 || (x - MARSH.x) ** 2 + (z - MARSH.z) ** 2 < (MARSH.r * 1.2) ** 2;
}

/** The bow wave's loudness this frame (player or ridden horse wading deep and fast), 0..1. */
let bowK = 0;
const swimLast = { x: 0, z: 0 };

/**
 * kind: 0 player, 1 horse, 2 other walker. pos = feet. steps: play a wading sound per stride (only for walkers
 * without foot-plant events; the player, horse and NPCs get theirs from stepSound in core/audio.ts).
 */
function track(key: object, pos: THREE.Vector3, kind: 0 | 1 | 2, dt: number, yawHint?: number, steps = false) {
  let t = tracks.get(key);
  if (!t) {
    t = { x: pos.x, z: pos.z, acc: 0, foot: 0, idle: R() * 2, bow: 0, seen: 0, sound: 0 };
    tracks.set(key, t);
  }
  t.seen = frameNo;
  const dx = pos.x - t.x,
    dz = pos.z - t.z;
  const step = Math.hypot(dx, dz);
  t.x = pos.x;
  t.z = pos.z;
  if (step > 3) {
    t.acc = 0;
    return;
  } // teleported
  t.sound -= dt;
  const h = heightAt(pos.x, pos.z);
  if (pos.y - h > 0.3) {
    t.acc = 0;
    return;
  } // airborne, on a deck or a bridge, or riding
  t.acc += step;
  const speed = dt > 0 ? step / dt : 0;
  const yaw = step > 1e-4 ? Math.atan2(dx, dz) : (yawHint ?? 0);
  const stride = kind === 1 ? (speed > 9 ? 1.1 : 0.8) : 0.72;
  const depth = WATER_Y - h;
  if (depth > 0.02 && inWater(pos.x, pos.z)) {
    if (depth > (kind === 1 ? 1.9 : 1.4)) {
      t.acc = 0;
      return;
    } // in over the head: nothing breaks the surface
    // ---- wading ----
    const deep = Math.min(1, depth / 0.8);
    if (t.acc >= stride) {
      t.acc = 0;
      t.foot ^= 1;
      const side = (t.foot ? 1 : -1) * (kind === 1 ? 0.3 : 0.14);
      const fxp = pos.x + Math.cos(yaw) * side,
        fzp = pos.z - Math.sin(yaw) * side;
      _v.set(fxp, WATER_Y + 0.02, fzp);
      const n = 3 + Math.round(deep * 3 + Math.min(4, speed * 0.5)) + (kind === 1 ? 3 : 0);
      for (let i = 0; i < n; i++) fx.splash(_v);
      if (speed > 4) for (let i = 0; i < 2 + kind; i++) fx.water(_v);
      waterRing(fxp, fzp, 0.12, kind === 1 ? 1.5 : 1.05 + deep * 0.3, 1.3 + deep * 0.4);
      if (steps && t.sound <= 0 && pos.distanceToSquared(game.player.position) < 200) {
        t.sound = 0.22;
        sfx3d('wade', pos, depth, 0.45 + Math.min(0.5, speed * 0.07));
      }
    }
    // a bow wave pushing ahead when wading deep and fast
    t.bow -= dt;
    // ...and its sound, for you (on foot or riding)
    if (kind !== 2 && (kind === 0) !== isMounted())
      bowK = Math.max(bowK, clamp01((depth - 0.22) / 0.4) * clamp01((speed - 1.6) / (kind === 1 ? 6 : 3.5)));
    if (depth > 0.28 && speed > 2.2 && t.bow <= 0) {
      t.bow = 0.1;
      const ahead = kind === 1 ? 1.1 : 0.42;
      const bx = pos.x + Math.sin(yaw) * ahead,
        bz = pos.z + Math.cos(yaw) * ahead;
      waterRing(bx, bz, 0.25, (kind === 1 ? 1.4 : 0.9) + speed * 0.05, 0.7, yaw, 0.45);
      _v.set(bx, WATER_Y + 0.04, bz);
      for (let i = 0; i < 2; i++) fx.splash(_v);
    }
    // standing still: the water lapping round the legs now and then
    if (speed < 0.3) {
      t.idle -= dt;
      if (t.idle <= 0) {
        t.idle = rr(1.2, 2.2);
        waterRing(pos.x, pos.z, kind === 1 ? 0.5 : 0.3, kind === 1 ? 1.8 : 1.2, 2.2);
      }
    }
    return;
  }
  // ---- footprints on soft ground (player and horse) ----
  if (kind === 2 || t.acc < stride) return;
  t.acc = 0;
  const soft = softness(pos.x, pos.z, h);
  if (soft <= 0) return;
  t.foot = (t.foot + 1) % 4;
  if (kind === 0) {
    const side = (t.foot & 1 ? 1 : -1) * 0.12;
    footprint(
      pos.x + Math.cos(yaw) * side,
      pos.z - Math.sin(yaw) * side,
      yaw + (t.foot & 1 ? 0.08 : -0.08),
      false,
      t.foot & 1 ? 1 : -1,
      soft,
    );
  } else {
    // a front hoof and the diagonal hind hoof land close together
    for (const [lat, along] of t.foot & 1 ? HOOVES_A : HOOVES_B) {
      const x = pos.x + Math.cos(yaw) * lat + Math.sin(yaw) * along,
        z = pos.z - Math.sin(yaw) * lat + Math.cos(yaw) * along;
      footprint(x, z, yaw, true, 1, soft);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// per frame
// ---------------------------------------------------------------------------------------------
let tidyT = 0;
/** Call once per frame while playing (also runs the breakables). */
export function updateReactive(dt: number) {
  frameNo++;
  updateBreakables(dt);
  bowK = 0;
  const p = game.player;
  const pp = p.position;
  if (!isMounted()) track(p, pp, 0, dt, p.yaw);
  if (horse && (horse.pos.x - pp.x) ** 2 + (horse.pos.z - pp.z) ** 2 < 60 * 60)
    track(horse, horse.pos, 1, dt, horse.yaw);
  // everyone else only splashes, and only near you
  const nearWet =
    inWater(pp.x, pp.z) ||
    distLake(pp.x, pp.z) < LAKE.r + 40 ||
    (pp.x - MARSH.x) ** 2 + (pp.z - MARSH.z) ** 2 < (MARSH.r + 40) ** 2;
  if (nearWet) {
    for (const n of game.npcs) if (n.position.distanceToSquared(pp) < 900) track(n, n.position, 2, dt);
    for (const e of game.enemies)
      if (e.alive && e.position.distanceToSquared(pp) < 900) track(e, e.position, 2, dt, undefined, true);
  }
  // a swimmer pushes a bow wave too (the wading track bows out once the water is over the head)
  if (p.swimming) {
    const sp = dt > 0 ? Math.hypot(pp.x - swimLast.x, pp.z - swimLast.z) / dt : 0;
    bowK = Math.max(bowK, clamp01((sp - 0.6) / 3.4) * 0.6);
  }
  swimLast.x = pp.x;
  swimLast.z = pp.z;
  bowWave(bowK);
  rings?.flush();
  prints?.flush();
  // forget walkers not seen for a while (dead, far away)
  if ((tidyT -= dt) <= 0) {
    tidyT = 5;
    for (const [k, t] of tracks) if (frameNo - t.seen > 120) tracks.delete(k);
  }
}

/** Testing. */
export const reactiveDebug = {
  ring: (x: number, z: number) => waterRing(x, z, 0.2, 1.5, 1.5),
  print: (x: number, z: number, yaw = 0, hoof = false) => footprint(x, z, yaw, hoof, 1, 1),
  get tracks() {
    return tracks.size;
  },
  grass: (x: number, z: number) => [grassDensity(x, z), grassCutAt(x, z)],
};
