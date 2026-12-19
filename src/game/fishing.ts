import * as THREE from 'three';
import { scene } from '../core/engine';
import { Batcher } from '../core/batch';
import { staticBox, staticCylinder } from '../core/physics';
import { input } from '../core/input';
import { sfx } from '../core/audio';
import { clamp, damp, lerp, angleDelta } from '../core/math';
import { LAKE, MARSH_WATER, heightAt } from '../world/layout';
import { interactables, type Interactable } from './interact';
import { addGold, gainXp } from './progress';
import { damageNumber, fx } from './fx';
import { cam } from './camera';
import { game } from './state';
import { ui } from './ui';

/**
 * Fishing: wooden jetties on Mirrormere, a flat rock on its north bank and a rickety jetty in Gloamfen.
 * E at a spot: the knight stows sword and shield, takes out a rod and casts. The bobber bobs and nibbles;
 * when it plunges, strike (click / E) within a moment, then reel: hold the mouse to pull the fish in,
 * easing off whenever the line's tension runs into the red. Fish sell at the merchant (sellCatch).
 */

const W = MARSH_WATER; // the lake and the fen sit at the same water level
type Water = 'lake' | 'marsh';
type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Legendary';

interface Fish {
  name: string;
  rarity: Rarity;
  waters: Water[];
  weight: number;
  size: [number, number]; // cm
  value: number; // gold for an average-sized fish
  color: number;
  strength: number; // 0..1: how hard it fights
}

export const FISH: Fish[] = [
  {
    name: 'Mirror Perch',
    rarity: 'Common',
    waters: ['lake'],
    weight: 36,
    size: [16, 32],
    value: 4,
    color: 0x8f9a52,
    strength: 0.25,
  },
  {
    name: 'Silver Roach',
    rarity: 'Common',
    waters: ['lake', 'marsh'],
    weight: 30,
    size: [14, 28],
    value: 3,
    color: 0xb9c5cc,
    strength: 0.2,
  },
  {
    name: 'Brook Trout',
    rarity: 'Uncommon',
    waters: ['lake'],
    weight: 15,
    size: [28, 55],
    value: 10,
    color: 0x8a8460,
    strength: 0.5,
  },
  {
    name: 'Golden Carp',
    rarity: 'Uncommon',
    waters: ['lake'],
    weight: 12,
    size: [35, 70],
    value: 13,
    color: 0xd9a23a,
    strength: 0.45,
  },
  {
    name: 'Fen Eel',
    rarity: 'Uncommon',
    waters: ['marsh'],
    weight: 26,
    size: [50, 110],
    value: 14,
    color: 0x4a4a32,
    strength: 0.55,
  },
  {
    name: 'Murkwhisker Catfish',
    rarity: 'Rare',
    waters: ['marsh'],
    weight: 9,
    size: [60, 120],
    value: 30,
    color: 0x5a5546,
    strength: 0.75,
  },
  {
    name: 'Mirrormere Pike',
    rarity: 'Legendary',
    waters: ['lake'],
    weight: 2.2,
    size: [110, 150],
    value: 120,
    color: 0x6e8452,
    strength: 1,
  },
];
const RARITY_XP: Record<Rarity, number> = { Common: 12, Uncommon: 30, Rare: 60, Legendary: 160 };

/** What the knight has caught: per species, the unsold basket, and the best size of each. */
export const fishing = {
  caught: {} as Record<string, number>,
  catch: { count: 0, value: 0 },
  best: {} as Record<string, number>,
};

/** Sell every fish in the basket. Returns the gold paid. */
export function sellCatch() {
  const g = fishing.catch.value;
  if (!g) return 0;
  addGold(g);
  fishing.catch.count = 0;
  fishing.catch.value = 0;
  sfx.coin();
  return g;
}

export const fishingSave = () => ({
  caught: { ...fishing.caught },
  catch: { ...fishing.catch },
  best: { ...fishing.best },
});
export function fishingLoad(d: Partial<ReturnType<typeof fishingSave>> | undefined) {
  if (!d) return;
  fishing.caught = { ...(d.caught ?? {}) };
  fishing.best = { ...(d.best ?? {}) };
  fishing.catch = { count: d.catch?.count ?? 0, value: d.catch?.value ?? 0 };
}

// ---------------------------------------------------------------------------
// Spots
// ---------------------------------------------------------------------------
interface Spot {
  water: Water;
  stand: THREE.Vector3;
  dir: THREE.Vector3;
  reach: number;
  it: Interactable;
}
const spots: Spot[] = [];
let dock = new Batcher(); // one merged mesh per water, so each can be frustum-culled on its own

const PLANK = [0x7a5a3a, 0x6e5034, 0x86643f, 0x5f4630, 0x735536];
const PLANK_FEN = [0x5e5040, 0x564a3c, 0x665846, 0x4e4236, 0x6b5a48];
const POST = 0x4a3826,
  POST_FEN = 0x3e342a,
  ROPE = 0x9a8460,
  IRON = 0x2a2a2e;
let seed = 0x51f15e;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const rr = (a: number, b: number) => a + rnd() * (b - a);
const pickC = (a: number[]) => a[Math.floor(rnd() * a.length)];

/** Shore distance from the lake centre along angle a: where the ground first rises out of the water. */
function lakeShore(a: number) {
  for (let d = 12; d <= 30; d += 0.1)
    if (heightAt(LAKE.x + Math.cos(a) * d, LAKE.z + Math.sin(a) * d) > W + 0.25) return d;
  return LAKE.r;
}

/** A bucket, a coil of rope and a little sign with a carved fish: the props every spot gets. */
function props(x: number, y: number, z: number, yaw: number, fen: boolean) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  // local (lx along the jetty's right, lz along it) -> world
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  // bucket: a tapered stave tub with two iron hoops and a rope handle
  const [bx, bz] = at(0.55, -0.4);
  dock.cyl(0.19, 0.15, 0.32, 10, fen ? 0x5a4a36 : 0x7a5a38, bx, y + 0.16, bz);
  dock.cyl(0.165, 0.165, 0.02, 10, 0x2e3a40, bx, y + 0.29, bz); // water inside
  for (const h of [0.06, 0.25])
    dock.add(new THREE.TorusGeometry(0.17 + (h - 0.06) * 0.1, 0.012, 4, 14).rotateX(Math.PI / 2), IRON, {
      x: bx,
      y: y + h,
      z: bz,
    });
  dock.add(new THREE.TorusGeometry(0.17, 0.01, 4, 12, Math.PI), ROPE, { x: bx, y: y + 0.32, z: bz }, [0, yaw + 0.3, 0]);
  // a silver tail sticking out of the bucket
  dock.add(new THREE.ConeGeometry(0.05, 0.1, 4).scale(1, 1, 0.3), 0xa8b4b8, { x: bx + 0.03, y: y + 0.36, z: bz }, [
    0.2,
    yaw,
    0.3,
  ]);
  // coil of rope
  const [rx, rz] = at(-0.5, -0.1);
  for (let i = 0; i < 3; i++)
    dock.add(new THREE.TorusGeometry(0.16 - i * 0.03, 0.022, 5, 14).rotateX(Math.PI / 2), ROPE, {
      x: rx,
      y: y + 0.025 + i * 0.03,
      z: rz,
    });
  // wicker creel (basket) with a lid
  const [kx, kz] = at(-0.45, 0.55);
  dock.add(new THREE.BoxGeometry(0.42, 0.26, 0.28), 0xa07a44, { x: kx, y: y + 0.13, z: kz }, [0, yaw + 0.2, 0]);
  dock.add(new THREE.BoxGeometry(0.44, 0.04, 0.3), 0x8a6434, { x: kx, y: y + 0.28, z: kz }, [0.08, yaw + 0.2, 0]);
  for (const o of [-0.13, 0, 0.13])
    dock.add(
      new THREE.BoxGeometry(0.015, 0.27, 0.29),
      0x7a5a30,
      { x: kx + o * Math.cos(yaw + 0.2), y: y + 0.135, z: kz - o * Math.sin(yaw + 0.2) },
      [0, yaw + 0.2, 0],
    );
}

/** Signpost at the landward end: a post with a hanging board and a carved fish. */
function sign(x: number, gy: number, z: number, yaw: number, fen: boolean) {
  dock.cyl(0.06, 0.075, 1.9, 7, fen ? POST_FEN : POST, x, gy + 0.95, z);
  // arm, chains, board
  const ax = Math.cos(yaw),
    az = -Math.sin(yaw);
  dock.add(new THREE.BoxGeometry(0.7, 0.07, 0.07), POST, { x: x + ax * 0.3, y: gy + 1.78, z: z + az * 0.3 }, [
    0,
    yaw,
    0,
  ]);
  const bx = x + ax * 0.42,
    bz = z + az * 0.42;
  for (const o of [-0.2, 0.2]) dock.box(0.012, 0.16, 0.012, IRON, bx + ax * o, gy + 1.68, bz + az * o);
  dock.add(new THREE.BoxGeometry(0.62, 0.34, 0.05), fen ? 0x5e4c38 : 0x8a6840, { x: bx, y: gy + 1.44, z: bz }, [
    0,
    yaw,
    0.03,
  ]);
  dock.add(new THREE.BoxGeometry(0.66, 0.04, 0.06), 0x4a3424, { x: bx, y: gy + 1.62, z: bz }, [0, yaw, 0.03]);
  // the fish: body, tail and eye, painted pale on both faces
  for (const side of [-1, 1]) {
    const nx = Math.sin(yaw) * side * 0.03,
      nz = Math.cos(yaw) * side * 0.03;
    dock.add(
      new THREE.SphereGeometry(1, 10, 6).scale(0.17, 0.065, 0.01),
      0xe8dcb8,
      { x: bx + nx + ax * 0.03, y: gy + 1.44, z: bz + nz + az * 0.03 },
      [0, yaw, 0],
    );
    dock.add(
      new THREE.ConeGeometry(0.07, 0.11, 3).scale(1, 1, 0.12).rotateZ(Math.PI / 2),
      0xe8dcb8,
      { x: bx + nx - ax * 0.19, y: gy + 1.44, z: bz + nz - az * 0.19 },
      [0, yaw, 0],
    );
    dock.add(new THREE.SphereGeometry(0.014, 5, 4), 0x2a1a10, {
      x: bx + nx * 1.4 + ax * 0.13,
      y: gy + 1.455,
      z: bz + nz * 1.4 + az * 0.13,
    });
  }
}

/** A plank jetty from (x0,z0) on the bank, running `len` metres along yaw (+Z local) out over the water. */
function jetty(x0: number, z0: number, yaw: number, len: number, fen: boolean) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const fwd = { x: s, z: c },
    right = { x: c, z: -s };
  const WID = 1.7;
  const deckY = Math.max(heightAt(x0, z0) + 0.06, W + 0.5);
  const sagAt = (u: number) => (fen ? Math.max(0, u - 0.6) * 0.22 : 0); // the fen jetty dips at its far end
  const P = (lx: number, lz: number) => ({ x: x0 + right.x * lx + fwd.x * lz, z: z0 + right.z * lx + fwd.z * lz });
  // planks across the jetty
  for (let lz = 0.16; lz < len; lz += 0.31) {
    if (fen && lz > len * 0.4 && rnd() < 0.06) continue; // a missing board
    const p = P(rr(-0.03, 0.03), lz);
    const y = deckY - sagAt(lz / len) + rr(-0.006, 0.006);
    dock.add(
      new THREE.BoxGeometry(WID + rr(-0.08, 0.06), 0.055, rr(0.25, 0.29)),
      pickC(fen ? PLANK_FEN : PLANK),
      { x: p.x, y, z: p.z },
      [rr(-0.01, 0.01), yaw + rr(-0.03, 0.03), sagAt(lz / len) ? rr(-0.04, 0.04) : rr(-0.008, 0.008)],
    );
    if (rnd() < 0.5)
      for (const side of [-0.62, 0.62]) {
        const q = P(side, lz);
        dock.box(0.03, 0.012, 0.03, IRON, q.x, y + 0.03, q.z);
      }
  }
  // stringers under the planks
  for (const side of [-0.62, 0.62]) {
    const a = P(side, 0),
      b = P(side, len);
    dock.add(
      new THREE.BoxGeometry(0.1, 0.14, len),
      fen ? POST_FEN : POST,
      { x: (a.x + b.x) / 2, y: deckY - 0.1 - sagAt(0.8) * 0.5, z: (a.z + b.z) / 2 },
      [-(sagAt(1) / len) * 0.6, yaw, 0],
    );
  }
  // post pairs with cross beams, a taller mooring post at each corner of the end
  const bays = Math.max(2, Math.round(len / 1.8));
  for (let i = 0; i <= bays; i++) {
    const lz = (i / bays) * (len - 0.15) + 0.08;
    const y = deckY - sagAt(lz / len);
    const end = i === bays;
    for (const side of [-0.86, 0.86]) {
      const q = P(side, lz);
      const bot = heightAt(q.x, q.z) - 0.4,
        top = y + (end ? 0.55 : -0.04);
      if (top - bot < 0.2) continue;
      dock.add(
        new THREE.CylinderGeometry(0.085, 0.1, top - bot, 7),
        fen ? POST_FEN : POST,
        { x: q.x, y: (top + bot) / 2, z: q.z },
        [rr(-0.03, 0.03), 0, rr(-0.03, 0.03) + (fen && end && side > 0 ? 0.12 : 0)],
      );
      if (end) {
        dock.add(new THREE.CylinderGeometry(0.1, 0.09, 0.04, 7), fen ? POST_FEN : POST, {
          x: q.x,
          y: top + 0.02,
          z: q.z,
        });
        dock.add(new THREE.TorusGeometry(0.1, 0.022, 5, 12).rotateX(Math.PI / 2), ROPE, {
          x: q.x,
          y: top - 0.18,
          z: q.z,
        });
        dock.add(new THREE.TorusGeometry(0.1, 0.022, 5, 12).rotateX(Math.PI / 2), ROPE, {
          x: q.x,
          y: top - 0.24,
          z: q.z,
        });
      }
      // a band of green slime at the waterline
      if (bot < W)
        dock.add(new THREE.CylinderGeometry(0.105, 0.105, 0.18, 7), fen ? 0x3e4a2e : 0x4c5a3a, {
          x: q.x,
          y: W + 0.02,
          z: q.z,
        });
    }
    const m = P(0, lz);
    dock.add(new THREE.BoxGeometry(1.95, 0.12, 0.12), fen ? POST_FEN : POST, { x: m.x, y: y - 0.2, z: m.z }, [
      0,
      yaw,
      0,
    ]);
  }
  // a lantern on the right-hand end post: a soft warm glow at dusk
  const lp = P(0.86, len - 0.07);
  const ly = deckY - sagAt(1) + 0.55;
  dock.add(
    new THREE.BoxGeometry(0.06, 0.06, 0.32),
    IRON,
    { x: lp.x - fwd.x * 0.14, y: ly + 0.06, z: lp.z - fwd.z * 0.14 },
    [0, yaw, 0],
  );
  const hx = lp.x - fwd.x * 0.28,
    hz = lp.z - fwd.z * 0.28;
  dock.box(0.14, 0.03, 0.14, IRON, hx, ly - 0.08, hz, yaw);
  dock.box(0.1, 0.13, 0.1, fen ? 0x9bd8a0 : 0xffc070, hx, ly - 0.17, hz, yaw, true);
  dock.box(0.15, 0.02, 0.15, IRON, hx, ly - 0.245, hz, yaw);
  dock.cone(0.1, 0.08, 4, IRON, hx, ly - 0.03, hz);
  // walk on it
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const mid = P(0, len / 2);
  staticBox(mid.x, deckY - 0.12 - sagAt(0.8) * 0.4, mid.z, WID / 2, 0.1, len / 2, q);
  return { deckY, end: P(0, len), P };
}

function addSpot(water: Water, stand: THREE.Vector3, dir: THREE.Vector3, reach: number, at: THREE.Vector3) {
  const spot: Spot = {
    water,
    stand,
    dir,
    reach,
    it: { pos: at, radius: 2.3, label: 'Fish', enabled: true, use: () => begin(spot) },
  };
  spots.push(spot);
  interactables.push(spot.it);
}

function lakeJetty(deg: number) {
  const a = (deg * Math.PI) / 180;
  const ds = lakeShore(a);
  const out = { x: Math.cos(a), z: Math.sin(a) };
  const x0 = LAKE.x + out.x * (ds + 0.9),
    z0 = LAKE.z + out.z * (ds + 0.9);
  const yaw = Math.atan2(-out.x, -out.z); // +Z local points into the lake
  const len = 7.2;
  const j = jetty(x0, z0, yaw, len, false);
  const dir = new THREE.Vector3(-out.x, 0, -out.z);
  const st = j.P(0, len - 0.9);
  const pp = j.P(0, 1.2);
  props(pp.x, j.deckY + 0.03, pp.z, yaw, false);
  const sg = j.P(-1.25, -0.4);
  sign(sg.x, heightAt(sg.x, sg.z), sg.z, yaw + Math.PI / 2, false);
  addSpot('lake', new THREE.Vector3(st.x, j.deckY, st.z), dir, 9.5, new THREE.Vector3(st.x, j.deckY, st.z));
}

/** A flat slab of rock run out into the shallows, two boulders behind it. */
function lakeRock(deg: number) {
  const a = (deg * Math.PI) / 180;
  const ds = lakeShore(a);
  const out = { x: Math.cos(a), z: Math.sin(a) };
  const side = { x: -out.z, z: out.x };
  const cx = LAKE.x + out.x * (ds - 1.0),
    cz = LAKE.z + out.z * (ds - 1.0);
  const top = W + 0.42;
  const ROCK = [0x8c877e, 0x7d786f, 0x958f84, 0x6f6a62];
  dock.add(new THREE.CylinderGeometry(1.75, 2.05, 1.6, 9).scale(1, 1, 0.82), ROCK[0], { x: cx, y: top - 0.8, z: cz }, [
    0.04,
    a,
    0.03,
  ]);
  dock.add(
    new THREE.CylinderGeometry(1.5, 1.7, 0.12, 9).scale(1, 1, 0.8),
    0x9a958a,
    { x: cx + out.x * 0.1, y: top + 0.0, z: cz + out.z * 0.1 },
    [0.02, a + 0.4, -0.02],
  );
  dock.add(
    new THREE.DodecahedronGeometry(1, 0).scale(1.1, 0.5, 0.9),
    ROCK[1],
    { x: cx - out.x * 1.3 + side.x * 1.3, y: top - 0.25, z: cz - out.z * 1.3 + side.z * 1.3 },
    [0.3, a, 0.1],
  );
  dock.add(
    new THREE.DodecahedronGeometry(1, 0).scale(0.9, 0.75, 0.8),
    ROCK[3],
    {
      x: cx + out.x * 0.9 - side.x * 1.9,
      y: heightAt(cx + out.x * 0.9 - side.x * 1.9, cz + out.z * 0.9 - side.z * 1.9) + 0.3,
      z: cz + out.z * 0.9 - side.z * 1.9,
    },
    [0.2, a + 1, 0.3],
  );
  dock.add(
    new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.6, 1),
    ROCK[2],
    { x: cx - out.x * 1.9 - side.x * 0.6, y: W - 0.05, z: cz - out.z * 1.9 - side.z * 0.6 },
    [0.5, a, 0.2],
  );
  staticCylinder(cx, top - 0.5, cz, 0.5, 1.55);
  const yaw = Math.atan2(-out.x, -out.z);
  const pc = { x: cx + out.x * 0.55 + side.x * 0.2, z: cz + out.z * 0.55 + side.z * 0.2 };
  props(pc.x, top + 0.06, pc.z, yaw, false);
  const sx = cx + out.x * 2.6 + side.x * 1.6,
    sz = cz + out.z * 2.6 + side.z * 1.6;
  sign(sx, heightAt(sx, sz), sz, yaw + Math.PI / 2, false);
  const st = new THREE.Vector3(cx - out.x * 0.7, top + 0.06, cz - out.z * 0.7);
  addSpot('lake', st, new THREE.Vector3(-out.x, 0, -out.z), 9.5, st.clone());
}

function fenJetty(x: number, z: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const d = { x: Math.cos(a), z: Math.sin(a) };
  const yaw = Math.atan2(d.x, d.z);
  const len = 4.6;
  const x0 = x - d.x * 0.8,
    z0 = z - d.z * 0.8;
  const j = jetty(x0, z0, yaw, len, true);
  const pp = j.P(0, 0.9);
  props(pp.x, j.deckY + 0.03, pp.z, yaw, true);
  const sg = j.P(1.3, -0.5);
  sign(sg.x, heightAt(sg.x, sg.z), sg.z, yaw - Math.PI / 2, true);
  const st = j.P(0, len - 0.9);
  const dir = new THREE.Vector3(d.x, 0, d.z);
  addSpot('marsh', new THREE.Vector3(st.x, j.deckY - 0.12, st.z), dir, 7, new THREE.Vector3(st.x, j.deckY, st.z));
}

// ---------------------------------------------------------------------------
// Rod, line, bobber, ripples, the fish on the hook
// ---------------------------------------------------------------------------
const rod = new THREE.Group();
const rodTipPivot = new THREE.Group();
const rodTip = new THREE.Object3D();
const reelHandle = new THREE.Group();
const ROD_LOW = 1.15,
  ROD_HIGH = 1.25;
{
  const cork = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 });
  const blank = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.45, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 0.35, metalness: 0.85 });
  const wrap = new THREE.MeshStandardMaterial({ color: 0x8a2a1e, roughness: 0.6 });
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, z: number, y = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  add(rod, new THREE.CylinderGeometry(0.024, 0.02, 0.4, 8).rotateX(Math.PI / 2), cork, 0.04); // grip
  add(rod, new THREE.SphereGeometry(0.03, 8, 6), blank, -0.17); // butt cap
  add(rod, new THREE.CylinderGeometry(0.016, 0.014, ROD_LOW, 7).rotateX(Math.PI / 2), blank, 0.24 + ROD_LOW / 2);
  for (const z of [0.26, 0.7, 1.15])
    add(rod, new THREE.CylinderGeometry(0.019, 0.019, 0.04, 7).rotateX(Math.PI / 2), wrap, z);
  // the reel hangs under the grip: a spool between two side plates, a crank on the right
  const reel = new THREE.Group();
  reel.position.set(0, -0.07, 0.12);
  rod.add(reel);
  add(reel, new THREE.CylinderGeometry(0.05, 0.05, 0.045, 14).rotateZ(Math.PI / 2), metal, 0);
  add(
    reel,
    new THREE.CylinderGeometry(0.034, 0.034, 0.05, 10).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: 0.7 }),
    0,
  );
  add(reel, new THREE.BoxGeometry(0.012, 0.06, 0.03), metal, 0, 0.05);
  reelHandle.position.set(0.035, 0, 0);
  reel.add(reelHandle);
  add(reelHandle, new THREE.BoxGeometry(0.008, 0.06, 0.012), metal, 0, 0.025);
  const knob = add(reelHandle, new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6).rotateZ(Math.PI / 2), cork, 0, 0.055);
  knob.position.x = 0.015;
  rodTipPivot.position.z = 0.24 + ROD_LOW;
  rod.add(rodTipPivot);
  add(rodTipPivot, new THREE.CylinderGeometry(0.006, 0.013, ROD_HIGH, 6).rotateX(Math.PI / 2), blank, ROD_HIGH / 2);
  for (const z of [0.35, 0.8, ROD_HIGH - 0.02])
    add(rodTipPivot, new THREE.TorusGeometry(0.012, 0.003, 4, 8), metal, z, -0.012);
  rodTip.position.z = ROD_HIGH;
  rodTipPivot.add(rodTip);
  rod.position.set(0, -0.055, 0.02);
  rod.visible = false;
}

const fishGroup = new THREE.Group(); // everything in the water, only in the scene while fishing
const LINE_N = 28;
const linePos = new Float32Array(LINE_N * 3);
const lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(linePos, 3));
const line = new THREE.Line(
  lineGeo,
  new THREE.LineBasicMaterial({ color: 0xf2ead6, transparent: true, opacity: 0.85 }),
);
line.frustumCulled = false;
fishGroup.add(line);

const bobber = new THREE.Group();
{
  const red = new THREE.MeshStandardMaterial({ color: 0xd8321e, roughness: 0.4, emissive: 0x3a0800 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.4 });
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), red);
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.11, 6), red);
  stem.position.y = 0.09;
  bobber.add(top, bot, stem);
  bobber.scale.setScalar(1.4); // readable at ten metres
}
fishGroup.add(bobber);

interface Ripple {
  m: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  life: number;
  size: number;
  strength: number;
}
const ripples: Ripple[] = [];
const ringGeo = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
for (let i = 0; i < 7; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xe8f4f8, transparent: true, opacity: 0, depthWrite: false });
  const m = new THREE.Mesh(ringGeo, mat);
  m.visible = false;
  m.renderOrder = 4;
  fishGroup.add(m);
  ripples.push({ m, mat, t: 1, life: 1, size: 1, strength: 0 });
}
let rippleNext = 0;
function ripple(x: number, z: number, size = 0.9, life = 1.6, strength = 0.55) {
  const r = ripples[rippleNext];
  rippleNext = (rippleNext + 1) % ripples.length;
  r.m.position.set(x, W + 0.015, z);
  r.t = 0;
  r.life = life;
  r.size = size;
  r.strength = strength;
  r.m.visible = true;
}

// the fish on the line: a tapered body, a forked tail, fins, an eye; tinted per species with a pale belly
const fishMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.32,
  metalness: 0.35,
});
const fishMesh = new THREE.Group();
{
  const tint = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = clamp(0.62 - p.getY(i) * 2.2, 0.38, 1);
      col.set([k * 1.25, k * 1.25, k * 1.2], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  // body along +X (head), length ~1
  const body = new THREE.SphereGeometry(1, 18, 10);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const taper = x < 0 ? 1 - Math.pow(-x, 1.6) * 0.55 : 1 - Math.pow(x, 2.2) * 0.25;
    bp.setXYZ(i, x * 0.44, bp.getY(i) * 0.13 * taper, bp.getZ(i) * 0.065 * taper);
  }
  body.computeVertexNormals();
  fishMesh.add(new THREE.Mesh(tint(body), fishMat));
  const tail = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.4, 0, 0, -0.6, 0.13, 0, -0.54, 0, 0, -0.4, 0, 0, -0.54, 0, 0, -0.6, -0.12, 0],
      3,
    ),
  );
  tail.computeVertexNormals();
  const tailMesh = new THREE.Mesh(tint(tail), fishMat);
  (tailMesh.material as THREE.Material).side = THREE.DoubleSide;
  fishMesh.add(tailMesh);
  const fin = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0.05, 0.11, 0, -0.18, 0.1, 0, -0.08, 0.2, 0], 3),
  );
  fin.computeVertexNormals();
  fishMesh.add(new THREE.Mesh(tint(fin), fishMat));
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.2 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), eyeM);
    eye.position.set(0.32, 0.03, 0.045 * s);
    fishMesh.add(eye);
  }
}
const fishHolder = new THREE.Group(); // origin at the mouth, fish hanging head-up below it
fishMesh.rotation.z = -Math.PI / 2;
fishMesh.position.y = -0.44;
fishHolder.add(fishMesh);
fishHolder.visible = false;
fishGroup.add(fishHolder);

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const hud = document.createElement('div');
hud.id = 'fish-hud';
hud.className = 'hidden';
hud.innerHTML = `<div class="fh-title"></div><div class="fh-reel"><div class="fh-bar"><i class="fh-red"></i><b class="fh-mark"></b></div><div class="fh-prog"><i></i></div></div><div class="fh-hint"></div>`;
const card = document.createElement('div');
card.id = 'fish-card';
card.innerHTML = `<div class="fc-label"></div><div class="fc-name"></div><div class="fc-meta"></div><div class="fc-foot"></div>`;
document.body.append(hud, card);
const q = <T extends HTMLElement>(sel: string, root: HTMLElement = hud) => root.querySelector(sel) as T;
const elTitle = q('.fh-title'),
  elReel = q('.fh-reel'),
  elHint = q('.fh-hint'),
  elMark = q('.fh-mark'),
  elProg = q<HTMLElement>('.fh-prog i'),
  elBar = q('.fh-bar');
let shownTitle = '',
  shownHint = '',
  shownReel = false,
  cardT = 0;
function hudText(title: string, hint: string, cls = '') {
  if (title !== shownTitle) {
    shownTitle = title;
    elTitle.innerHTML = title;
    elTitle.className = `fh-title ${cls}`;
  }
  if (hint !== shownHint) {
    shownHint = hint;
    elHint.innerHTML = hint;
  }
}
function showReel(on: boolean) {
  if (on !== shownReel) {
    shownReel = on;
    elReel.style.display = on ? 'block' : 'none';
  }
}
function showCard(label: string, name: string, meta: string, foot: string, cls: string) {
  q('.fc-label', card).textContent = label;
  q('.fc-name', card).textContent = name;
  q('.fc-meta', card).innerHTML = meta;
  q('.fc-foot', card).innerHTML = foot;
  card.className = `show ${cls}`;
  cardT = 3.6;
}

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------
type Phase = 'off' | 'draw' | 'cast' | 'wait' | 'bite' | 'reel' | 'landed' | 'ready' | 'stow';
const st = {
  phase: 'off' as Phase,
  t: 0, // time in this phase
  spot: null as Spot | null,
  at: new THREE.Vector3(), // where the knight stood when he started
  yaw: 0,
  w: 0, // rod pose blend
  hook: new THREE.Vector3(), // where the bobber lands
  waitFor: 0,
  nibbleT: 0,
  fish: null as Fish | null,
  size: 0,
  tension: 0,
  progress: 0,
  surge: 0,
  surgeT: 0,
  redT: 0,
  slackT: 0,
  tickT: 0,
  splashT: 0,
  plunge: 0,
  hp: 0,
  zoom0: 0,
  bend: 0,
  first: true,
};
const tip = new THREE.Vector3();
const from = new THREE.Vector3();
const bob = new THREE.Vector3();
const tmp = new THREE.Vector3();
const side = new THREE.Vector3();

function engagedNear() {
  const p = game.player.position;
  for (const e of game.enemies) if (e.engaged && e.position.distanceToSquared(p) < 32 * 32) return true;
  return false;
}

function begin(spot: Spot) {
  const p = game.player;
  if (st.phase !== 'off' || !p.alive || p.attacking || p.drinking) return;
  if (engagedNear()) {
    ui.toast('Not with enemies about');
    return;
  }
  st.spot = spot;
  st.phase = 'draw';
  st.t = 0;
  st.at.copy(p.position);
  st.yaw = Math.atan2(spot.dir.x, spot.dir.z);
  st.hp = p.hp;
  st.zoom0 = cam.zoom;
  st.first = true;
  p.held = true;
  for (const s of spots) s.it.enabled = false;
  p.model.rig.handR.add(rod);
  rod.visible = true;
  if (p.model.sword) p.model.sword.visible = false;
  if (p.model.shield) p.model.shield.visible = false;
  scene.add(fishGroup);
  fishHolder.visible = false;
  bobber.visible = false;
  line.visible = false;
  hud.classList.remove('hidden');
  showReel(false);
  hudText('Fishing', '');
  sfx.swoosh(0.7);
}

/** Put the rod away and give the knight his sword back (instantly when `now`). */
function stop(now = false) {
  if (st.phase === 'off') return;
  if (now) finish();
  else {
    st.phase = 'stow';
    st.t = 0;
    bobber.visible = line.visible = fishHolder.visible = false;
    hud.classList.add('hidden');
  }
}
function finish() {
  const p = game.player;
  st.phase = 'off';
  p.held = false;
  rod.visible = false;
  rod.removeFromParent();
  if (p.model.sword) p.model.sword.visible = true;
  if (p.model.shield) p.model.shield.visible = true;
  fishGroup.removeFromParent();
  for (const r of ripples) r.m.visible = false;
  hud.classList.add('hidden');
  for (const s of spots) s.it.enabled = true;
  cam.zoom = st.zoom0 || cam.zoom;
}

function rollFish(water: Water) {
  let total = 0;
  for (const f of FISH) if (f.waters.includes(water)) total += f.weight;
  let r = Math.random() * total;
  for (const f of FISH) {
    if (!f.waters.includes(water)) continue;
    if ((r -= f.weight) <= 0) return f;
  }
  return FISH[0];
}

function cast() {
  const s = st.spot!;
  st.phase = 'cast';
  st.t = 0;
  // land the bobber out ahead, a little to either side, always on the water
  const lat = (Math.random() - 0.5) * 2.4;
  const reach = s.reach * (0.85 + Math.random() * 0.2);
  side.set(s.dir.z, 0, -s.dir.x);
  st.hook.copy(game.player.position).addScaledVector(s.dir, reach).addScaledVector(side, lat);
  for (let i = 0; i < 6 && heightAt(st.hook.x, st.hook.z) > W - 0.2; i++) st.hook.addScaledVector(s.dir, -1.2);
  st.hook.y = W;
  bobber.visible = true;
  line.visible = true;
  fishHolder.visible = false;
  showReel(false);
  hudText('Casting…', '<kbd>E</kbd> Put the rod away');
}

function landed() {
  const f = st.fish!;
  const size = Math.round(st.size);
  const first = !fishing.caught[f.name];
  const record = !first && size > (fishing.best[f.name] ?? 0);
  fishing.caught[f.name] = (fishing.caught[f.name] ?? 0) + 1;
  fishing.best[f.name] = Math.max(fishing.best[f.name] ?? 0, size);
  const value = Math.max(1, Math.round(f.value * (0.7 + (0.6 * (st.size - f.size[0])) / (f.size[1] - f.size[0]))));
  fishing.catch.count++;
  fishing.catch.value += value;
  const foot: string[] = [`Worth <b>${value}</b> gold at the merchant`];
  if (first) {
    const xp = RARITY_XP[f.rarity];
    gainXp(xp);
    foot.push(`<span class="fc-new">First catch · +${xp} XP</span>`);
  } else if (record) foot.push('<span class="fc-new">A new best</span>');
  showCard(
    f.rarity === 'Legendary' ? 'Legendary catch' : 'Caught',
    f.name,
    `<span class="fc-r ${f.rarity.toLowerCase()}">${f.rarity}</span> · ${size} cm`,
    foot.join('<br>'),
    f.rarity.toLowerCase(),
  );
  sfx.chest();
  if (f.rarity === 'Legendary') sfx.levelUp();
  tmp.copy(st.hook).setY(W + 0.1);
  for (let i = 0; i < 14; i++) fx.splash(tmp);
  st.phase = 'landed';
  st.t = 0;
  showReel(false);
  hudText('Landed!', '');
  fishMat.color.setHex(f.color);
  fishHolder.scale.setScalar((st.size / 100) * 1.05);
}

function lose(text: string, snapped: boolean) {
  if (snapped) {
    sfx.snap();
    showCard(
      'Line snapped',
      st.fish!.name === 'Mirrormere Pike' ? 'The Pike is gone' : 'It got away',
      'Too much tension: ease off in the red',
      '',
      'lost',
    );
  } else {
    showCard('Got away', text, 'Keep the line tight, but not too tight', '', 'lost');
  }
  st.phase = 'ready';
  st.t = 0;
  bobber.visible = false;
  line.visible = !snapped;
  st.fish = null;
}

const rig = () => game.player.model.rig;
/** Blend the right arm (rod) and left hand onto a fishing pose after the body animation ran. */
function pose(
  w: number,
  sx: number,
  sy: number,
  sz: number,
  el: number,
  wr: number,
  lx: number,
  lz: number,
  lel: number,
) {
  const r = rig();
  r.armR.rotation.set(lerp(r.armR.rotation.x, sx, w), lerp(r.armR.rotation.y, sy, w), lerp(r.armR.rotation.z, sz, w));
  r.elbowR.rotation.x = lerp(r.elbowR.rotation.x, el, w);
  r.handR.rotation.set(lerp(r.handR.rotation.x, wr, w), lerp(r.handR.rotation.y, 0, w), r.handR.rotation.z * (1 - w));
  r.armL.rotation.set(lerp(r.armL.rotation.x, lx, w), lerp(r.armL.rotation.y, 0, w), lerp(r.armL.rotation.z, lz, w));
  r.elbowL.rotation.x = lerp(r.elbowL.rotation.x, lel, w);
}

/** Line from the rod tip to (x,y,z), sagging when slack. */
function drawLine(to: THREE.Vector3, sag: number) {
  for (let i = 0; i < LINE_N; i++) {
    const u = i / (LINE_N - 1);
    linePos[i * 3] = tip.x + (to.x - tip.x) * u;
    linePos[i * 3 + 1] = tip.y + (to.y - tip.y) * u - sag * 4 * u * (1 - u) * (1 - u * 0.4);
    linePos[i * 3 + 2] = tip.z + (to.z - tip.z) * u;
  }
  lineGeo.attributes.position.needsUpdate = true;
}

export function buildFishing() {
  lakeJetty(250);
  lakeRock(284);
  lakeJetty(0);
  dock.build();
  dock = new Batcher();
  fenJetty(198, 117, 45);
  dock.build();
}

export function updateFishing(dt: number) {
  if (cardT > 0 && (cardT -= dt) <= 0) card.className = '';
  for (const r of ripples) {
    if (!r.m.visible) continue;
    r.t += dt;
    const u = r.t / r.life;
    if (u >= 1) {
      r.m.visible = false;
      continue;
    }
    r.m.scale.setScalar(0.06 + r.size * (1 - (1 - u) * (1 - u)));
    r.mat.opacity = r.strength * (1 - u) * Math.min(1, u * 8);
  }
  if (st.phase === 'off') return;
  const p = game.player;
  st.t += dt;
  // anything that breaks the calm puts the rod away: a blow, walking off, a conversation, death
  const moved = Math.hypot(input.moveAxis.x, input.moveAxis.y) > 0.3 || input.pressed('Space');
  const hurt = p.hp < st.hp - 0.01;
  st.hp = p.hp;
  if (!p.alive || game.mode === 'dead') {
    stop(true);
    return;
  }
  if (st.phase !== 'stow') {
    if (game.mode !== 'play' && game.mode !== 'menu') {
      stop(true);
      return;
    }
    if (hurt || moved || p.position.distanceToSquared(st.at) > 2.5) {
      if (st.phase === 'reel') sfx.snap();
      stop(hurt || p.position.distanceToSquared(st.at) > 2.5);
      if ((st.phase as Phase) === 'off') return;
    }
  }
  const click = input.pressed('Mouse0') || input.pressed('KeyF');
  const ePress = input.pressed('KeyE') && !(st.phase === 'draw' && st.t < 0.1);

  // stand facing the water
  if (st.phase !== 'stow') {
    p.yaw += angleDelta(p.yaw, st.yaw) * damp(8, dt);
    p.model.root.rotation.y = p.yaw;
    // camera: a wider, lower framing out over the water, from just over the right shoulder
    const settle = st.phase === 'draw' || st.phase === 'cast' ? 3 : 1.1;
    cam.yaw += angleDelta(cam.yaw, st.yaw - 0.62) * damp(settle, dt);
    cam.pitch += (0.14 - cam.pitch) * damp(settle, dt);
    cam.zoom += (6.8 - cam.zoom) * damp(2, dt);
  }

  // phase logic
  let tension = 0;
  switch (st.phase) {
    case 'draw':
      if (st.t > 0.45) cast();
      break;
    case 'cast': {
      if (ePress) {
        stop();
        break;
      }
      if (st.t > 0.5 && st.t - dt <= 0.5) sfx.cast();
      if (st.t > 1.1) {
        st.phase = 'wait';
        st.t = 0;
        st.waitFor = 3 + Math.random() * 6;
        st.nibbleT = 1 + Math.random() * 2;
        sfx.plop();
        ripple(st.hook.x, st.hook.z, 1.1, 1.4, 0.8);
        ripple(st.hook.x, st.hook.z, 0.6, 1.0, 0.6);
        tmp.copy(st.hook).setY(W + 0.05);
        for (let i = 0; i < 6; i++) fx.splash(tmp);
        hudText('Waiting for a bite…', '<kbd>LMB</kbd> Strike when it bites · <kbd>E</kbd> Put the rod away');
      }
      break;
    }
    case 'wait':
      if (ePress) {
        stop();
        break;
      }
      if (click) {
        // too eager: the bobber jerks, the fish spook and the wait starts over
        st.plunge = 0.4;
        st.waitFor = st.t + 2.5 + Math.random() * 4;
        hudText('Too soon…', '<kbd>LMB</kbd> Strike when it bites · <kbd>E</kbd> Put the rod away');
      }
      if ((st.nibbleT -= dt) <= 0 && st.t < st.waitFor - 1) {
        st.nibbleT = 1.2 + Math.random() * 2.2;
        st.plunge = 0.25;
        ripple(st.hook.x, st.hook.z, 0.5, 0.9, 0.45);
      }
      if (st.t > st.waitFor) {
        st.phase = 'bite';
        st.t = 0;
        st.fish = rollFish(st.spot!.water);
        const f = st.fish;
        st.size = f.size[0] + (f.size[1] - f.size[0]) * Math.pow(Math.random(), 1.6);
        st.plunge = 1;
        sfx.bite();
        ripple(st.hook.x, st.hook.z, 1.4, 1.1, 0.9);
        tmp.copy(st.hook).setY(W + 0.05);
        for (let i = 0; i < 12; i++) fx.splash(tmp);
        damageNumber(tmp.setY(W + 0.9), '!', 'crit');
        hudText('!', '<kbd>LMB</kbd> Strike!', 'bite');
      }
      break;
    case 'bite':
      st.plunge = Math.max(st.plunge, 0.85);
      if (click || ePress) {
        st.phase = 'reel';
        st.t = 0;
        st.tension = 0.3;
        st.progress = 0.08;
        st.surge = 0;
        st.surgeT = 0.9;
        st.redT = st.slackT = 0;
        sfx.swoosh(0.8);
        showReel(true);
        hudText('Reel it in', 'Hold <kbd>LMB</kbd> to reel · let go when the line strains');
      } else if (st.t > 0.8) {
        st.phase = 'wait';
        st.t = 0;
        st.waitFor = 3 + Math.random() * 5;
        st.fish = null;
        hudText('It stole the bait…', '<kbd>LMB</kbd> Strike when it bites · <kbd>E</kbd> Put the rod away');
      }
      break;
    case 'reel': {
      if (ePress) {
        sfx.snap();
        stop();
        break;
      }
      const f = st.fish!;
      const s = f.strength;
      // the fish runs in bursts, harder the bigger and rarer it is
      if ((st.surgeT -= dt) <= 0) {
        st.surge = st.surge > 0 ? 0 : 0.55 + s * 0.6 + Math.random() * 0.25;
        st.surgeT = st.surge > 0 ? 0.5 + Math.random() * (0.5 + s * 0.6) : 0.7 + Math.random() * (1.4 - s * 0.6);
      }
      const pull = 0.15 + s * 0.15 + st.surge;
      const hold = input.isDown('Mouse0') || input.isDown('KeyF');
      if (hold) {
        st.tension += (0.2 + pull * 0.38) * dt;
        st.progress += (0.36 - s * 0.12) * dt * (st.tension > 0.18 ? 1 : 0.4);
        if ((st.tickT -= dt) <= 0) {
          st.tickT = 0.07;
          sfx.reel(0.6 + st.tension * 0.6);
        }
      } else {
        st.tension += (pull * 0.3 - 0.62) * dt;
        st.progress -= pull * 0.035 * dt;
      }
      st.tension = clamp(st.tension, 0, 1);
      st.progress = clamp(st.progress, 0, 1);
      st.redT = st.tension > 0.82 ? st.redT + dt : Math.max(0, st.redT - dt * 1.5);
      st.slackT = st.tension < 0.06 ? st.slackT + dt : 0;
      if (st.surge > 0 && (st.splashT -= dt) <= 0) {
        st.splashT = 0.1;
        tmp.copy(bob).setY(W + 0.05);
        fx.splash(tmp);
        if (Math.random() < 0.3) ripple(bob.x, bob.z, 0.6, 0.8, 0.5);
      }
      tension = st.tension;
      elMark.style.left = `${(st.tension * 100).toFixed(1)}%`;
      elProg.style.width = `${(st.progress * 100).toFixed(1)}%`;
      elBar.classList.toggle('hot', st.redT > 0);
      if (st.progress >= 1) landed();
      else if (st.redT > 0.75) lose('', true);
      else if (st.slackT > 2.2)
        lose(f.rarity === 'Common' ? 'It shook the hook' : `The ${f.name} threw the hook`, false);
      break;
    }
    case 'landed':
      if (st.t > 2.6) {
        st.phase = 'ready';
        st.t = 0;
      }
      break;
    case 'ready':
      showReel(false);
      hudText(
        fishing.catch.count ? `Basket: ${fishing.catch.count} fish · ${fishing.catch.value} gold` : 'Fishing',
        '<kbd>LMB</kbd> Cast again · <kbd>E</kbd> Put the rod away',
      );
      if (ePress) stop();
      else if (click && st.t > 0.3) {
        st.first = false;
        cast();
      }
      break;
    case 'stow':
      if (st.t > 0.35) {
        finish();
        return;
      }
      break;
  }
  if ((st.phase as Phase) === 'off') return;

  // --- pose: hold the rod out over the water; wind up and whip it forward to cast; crank the reel ---
  const want = st.phase === 'stow' ? 0 : 1;
  st.w += (want - st.w) * damp(10, dt);
  const t = game.time;
  // the rod lies along the hand's +Z: its pitch is roughly -(sx + el + wr) above level (0 = level, -1.57 = straight up)
  let sx = -0.55,
    sy = 0.05,
    sz = -0.05,
    el = -0.55,
    wr = 0.32,
    lel = -1.05;
  if (st.phase === 'cast' || st.phase === 'draw') {
    const u = st.phase === 'draw' ? 0 : st.t;
    const back = u < 0.4 ? Math.sin((u / 0.4) * Math.PI * 0.5) : Math.max(0, 1 - (u - 0.4) / 0.14);
    const whip = u < 0.4 ? 0 : u < 0.54 ? (u - 0.4) / 0.14 : Math.max(0, 1 - (u - 0.54) / 0.5);
    sx = lerp(sx, -1.95, back) + whip * 0.25;
    el = lerp(el, -0.95, back) + whip * 0.15;
    wr = lerp(wr, 0.45, back) + whip * 0.3;
  } else if (st.phase === 'reel') {
    sx = -0.75 - tension * 0.35 + Math.sin(t * 9) * 0.03 * st.surge;
    sy = 0.05 + Math.sin(t * 2.3) * 0.12 * (1 - st.progress);
    el = -0.7 - tension * 0.25;
    wr = 0.45 - tension * 0.1;
    lel = -1.15 + (input.isDown('Mouse0') ? Math.sin(t * 18) * 0.18 : 0);
  } else if (st.phase === 'landed') {
    const k = Math.min(1, st.t / 0.5);
    sx = lerp(-0.75, -1.0, k);
    sy = lerp(0.05, 0.8, k);
    el = -0.5;
    wr = 0.45;
  } else {
    sx += Math.sin(t * 1.3) * 0.02;
  }
  pose(st.w, sx, sy, sz, el, wr, -0.5, 0.28, lel);
  reelHandle.rotation.x =
    st.phase === 'reel' && input.isDown('Mouse0') ? reelHandle.rotation.x + dt * 18 : reelHandle.rotation.x;
  // the rod bends with the line's tension (and a little whip on the cast)
  const wantBend =
    st.phase === 'reel'
      ? 0.15 + tension * 0.5 + st.surge * 0.15
      : st.phase === 'bite'
        ? 0.25
        : st.phase === 'landed'
          ? 0.3 * Math.max(0, 1 - st.t)
          : 0.02;
  st.bend += (wantBend - st.bend) * damp(12, dt);
  rodTipPivot.rotation.x = st.bend;

  // --- rod tip, bobber, line ---
  p.model.root.updateMatrixWorld(true);
  rodTip.getWorldPosition(tip);
  if (st.phase === 'cast' || st.phase === 'draw') {
    const u = st.phase === 'draw' ? 0 : clamp((st.t - 0.5) / 0.6, 0, 1);
    if (u <= 0) bob.copy(tip).y -= 0.6;
    else {
      from.copy(tip);
      bob.lerpVectors(from, st.hook, u);
      bob.y = lerp(from.y, W, u) + Math.sin(u * Math.PI) * 2.2;
    }
    bobber.position.copy(bob);
    drawLine(bob, u > 0 ? 0.25 + u * 0.4 : 0);
  } else if (st.phase === 'wait' || st.phase === 'bite') {
    st.plunge = Math.max(0, st.plunge - dt * (st.phase === 'bite' ? 0.4 : 1.8));
    const dip = st.plunge * (st.phase === 'bite' ? 0.16 + Math.sin(st.t * 30) * 0.03 : 0.07);
    bob.copy(st.hook);
    bob.y = W + 0.015 + Math.sin(t * 2.2) * 0.012 + Math.sin(t * 3.7 + 1) * 0.006 - dip;
    if (st.phase === 'bite') {
      bob.x += Math.sin(st.t * 23) * 0.04;
      bob.z += Math.cos(st.t * 19) * 0.04;
    }
    bobber.position.copy(bob);
    bobber.rotation.set(Math.sin(t * 1.7) * 0.12 + (st.phase === 'bite' ? 0.5 : 0), 0, Math.sin(t * 2.3) * 0.12);
    drawLine(bob, 0.6);
    if ((st.splashT -= dt) <= 0) {
      st.splashT = 1.6 + Math.random();
      if (st.phase === 'wait') ripple(bob.x, bob.z, 0.55, 1.8, 0.35);
    }
  } else if (st.phase === 'reel') {
    // the fish comes in on a zig-zag, fighting side to side, the float dragged under
    side.set(st.spot!.dir.z, 0, -st.spot!.dir.x);
    from.copy(p.position).addScaledVector(st.spot!.dir, 1.6);
    bob.lerpVectors(st.hook, from, st.progress * 0.85);
    bob.addScaledVector(side, Math.sin(st.t * 1.9) * 1.4 * (1 - st.progress) + Math.sin(st.t * 5.1) * 0.25 * st.surge);
    bob.y = W - 0.06 - st.surge * 0.08;
    bobber.position.copy(bob);
    drawLine(bob, 0.15 * (1 - tension));
  } else if (st.phase === 'landed') {
    // swing the catch up out of the water to dangle in front of the knight
    // it leaves the water where it was reeled to and swings up to dangle under the rod tip
    const k = Math.min(1, st.t / 0.7);
    from.copy(tip);
    from.y -= 0.85;
    tmp.copy(st.hook).lerp(from, 0.8).setY(W);
    bob.lerpVectors(tmp, from, k * k * (3 - 2 * k));
    bob.y += Math.sin(k * Math.PI) * 0.6;
    fishHolder.visible = true;
    bobber.visible = false;
    fishHolder.position.copy(bob);
    const flap = Math.max(0, 1 - st.t / 2.4);
    fishHolder.rotation.set(
      Math.sin(st.t * 7) * 0.25 * flap,
      st.yaw - 0.9 + Math.sin(st.t * 2.2) * 0.6,
      Math.sin(st.t * 11) * 0.35 * flap,
    );
    drawLine(bob, 0);
  } else if (st.phase === 'ready') {
    // a short length of line with the float swinging under the tip
    fishHolder.visible = st.t < 0.35 && fishHolder.visible; // into the creel
    bob.copy(tip);
    bob.y -= 0.9;
    bob.x += Math.sin(t * 1.4) * 0.05;
    if (fishHolder.visible) {
      fishHolder.position.copy(bob);
      fishHolder.scale.multiplyScalar(1 - dt * 8);
    } else bobber.visible = st.t > 0.7; // after a snapped line, a fresh float is tied on
    bobber.position.copy(bob);
    bobber.position.y -= 0.06;
    line.visible = fishHolder.visible || st.t > 0.7;
    drawLine(bob, 0);
  }
}

/** True while the knight has his rod out (other systems may want to stay quiet). */
export const isFishing = () => st.phase !== 'off';
