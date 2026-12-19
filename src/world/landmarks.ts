import * as THREE from 'three';
import { batch, Batcher, hdr, stoneMaterial } from '../core/batch';
import { scene } from '../core/engine';
import { staticBall, staticBox, staticCylinder } from '../core/physics';
import { cullable } from '../core/cull';
import { mulberry32 } from '../core/math';
import { sfx } from '../core/audio';
import { heightAt, ROADS, GRASS_CLEAR } from './layout';
import { reserve, isFree } from './nature';
import { fireSpots } from './structures';
import { crate, propBox, propCyl, local, minY, WOOD, WOOD_D, WOOD_L, IRON, HAY, HAY_D, LOGS } from './frontier/props';
import { chest, rewards, interactables, type Interactable } from '../game/interact';
import { fx, glowSprite } from '../game/fx';
import { dropGold, dropOrb } from '../game/combat';
import { game } from '../game/state';

/**
 * Landmarks and wayside vignettes: the "gravity" of the valley.
 *
 * Five tall silhouettes fill the empty stretches between the regions, each readable from 150 m and each
 * with a small reward for walking over: the Emberheart (a vast dead tree with a live ember in its hollow),
 * Kingsfall (a giant's sword in a cracked hillock, an old battlefield around it), the Broken Aqueduct
 * (climb the fallen span to the satchel on top), the Sellsword's Tower (a leaning ruin with a lit camp) and
 * the Lone Oak (a windswept tree on the hill above the keep road, a picnic under it).
 *
 * Seven small scenes along the roads tell what happened there without a word: a cart that lost a wheel, a
 * camp the dead overran, a roadside shrine, a felled tree with the saw still in it, a scarecrow guarding a
 * field nobody reaps, a knight's cairn on the moor.
 *
 * Everything is merged into the shared batch (or one stone batch), so the whole lot costs a few draw calls.
 * Uses its own seeded RNG, never the shared one, so the rest of the seeded world does not shift.
 * Call buildLandmarks() after buildSecrets() and before buildNature() (trees keep clear of the spots).
 */

export const LANDMARKS = {
  emberheart: { x: 170, z: 85, name: 'The Emberheart' },
  kingsfall: { x: 58, z: 118, name: 'Kingsfall' },
  aqueduct: { x: -75, z: -77, name: 'The Broken Aqueduct' },
  tower: { x: 74, z: -119, name: "Sellsword's Tower" },
  loneOak: { x: -16, z: -29, name: 'The Lone Oak' },
};

const R = mulberry32(0xe4be2a1);
const rr = (a: number, b: number) => a + R() * (b - a);
const pk = <T>(a: T[]) => a[Math.floor(R() * a.length)];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const ZERO = V(0, 0, 0);
const gy = heightAt;

let stones: Batcher;
const anims: ((t: number) => void)[] = [];
let clock = 0;

// ---------------------------------------------------------------------------------------------
// Little geometry helpers
// ---------------------------------------------------------------------------------------------

/** A tapered cylinder from a to b (branch, pole, root). */
function seg(
  b: Batcher,
  a: THREE.Vector3,
  c: THREE.Vector3,
  r0: number,
  r1: number,
  color: THREE.ColorRepresentation,
  sides = 6,
  glow = false,
) {
  const len = a.distanceTo(c);
  if (len < 1e-3) return;
  const g = new THREE.CylinderGeometry(r1, r0, len, sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, c.clone().sub(a).normalize()));
  b.add(g, color, a.clone().add(c).multiplyScalar(0.5), undefined, undefined, glow);
}

/** Add a geometry already placed by a matrix. */
function addM(b: Batcher, g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m: THREE.Matrix4, glow = false) {
  b.add(g.applyMatrix4(m), color, ZERO, undefined, undefined, glow);
}

/** Deterministic lumps keyed on vertex position, so shared corners move together. */
function lump(g: THREE.BufferGeometry, amt: number, seed: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const n = Math.sin(x * 4.1 + y * 7.3 + z * 5.7 + seed) * Math.cos(x * 2.3 - z * 3.1 + seed * 1.7);
    p.setXYZ(i, x * (1 + n * amt), y * (1 + n * amt * 0.6), z * (1 + n * amt));
  }
  return g;
}

function rock(b: Batcher, x: number, y: number, z: number, s: number, color: THREE.ColorRepresentation, sy = 0.75) {
  const g = lump(new THREE.DodecahedronGeometry(s, 0), 0.16, R() * 50);
  b.add(g, color, { x, y, z }, [rr(-0.4, 0.4), R() * 6.28, rr(-0.4, 0.4)], { x: 1, y: sy, z: rr(0.8, 1.1) });
}

/** A leafy lump for crowns and bushes. */
function leafBlob(b: Batcher, x: number, y: number, z: number, r: number, color: number, sy = 0.7) {
  const g = lump(new THREE.IcosahedronGeometry(r, 1), 0.12, R() * 50);
  b.add(g, color, { x, y, z }, [0, R() * 6.28, 0], { x: 1, y: sy, z: 1 });
}

/** World point at road `i`, fraction `t` along it, `d` metres off to its left (negative: right). */
function offRoad(i: number, t: number, d: number) {
  const [ax, az, bx, bz] = ROADS[i];
  const L = Math.hypot(bx - ax, bz - az),
    ux = (bx - ax) / L,
    uz = (bz - az) / L;
  return { x: ax + (bx - ax) * t - uz * d, z: az + (bz - az) * t + ux * d, roadYaw: Math.atan2(ux, uz) };
}

function claim(x: number, z: number, r: number, what: string) {
  if (import.meta.env.DEV && !isFree(x, z, r * 0.6))
    console.warn(`[landmarks] ${what} overlaps a reserved spot at`, x.toFixed(1), z.toFixed(1));
  reserve(x, z, r);
}

// ---------------------------------------------------------------------------------------------
// Fire, candles, glints
// ---------------------------------------------------------------------------------------------

let fireOuter: THREE.MeshBasicMaterial | null = null,
  fireInner: THREE.MeshBasicMaterial | null = null;
function fire(x: number, y: number, z: number, size = 1) {
  fireOuter ??= new THREE.MeshBasicMaterial({ color: hdr(0xff7a1a, 4), toneMapped: false });
  fireInner ??= new THREE.MeshBasicMaterial({ color: hdr(0xffe08a, 6), toneMapped: false });
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.2 * size, 0.62 * size, 6), fireOuter);
  outer.position.y = 0.3 * size;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.1 * size, 0.36 * size, 6), fireInner);
  inner.position.y = 0.2 * size;
  g.add(outer, inner);
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.09 * size, 0.36 * size, 5), fireOuter);
    const a = (i / 3) * Math.PI * 2;
    t.position.set(Math.cos(a) * 0.14 * size, 0.17 * size, Math.sin(a) * 0.14 * size);
    g.add(t);
  }
  g.position.set(x, y, z);
  scene.add(g);
  cullable(g, 110);
  const seed = R() * 100;
  anims.push((t) => {
    const k = 0.8 + Math.sin(t * 13 + seed) * 0.1 + Math.sin(t * 7.3 + seed * 2) * 0.1;
    g.scale.set(1, k, 1);
    g.rotation.y = t * 2 + seed;
  });
  fireSpots.push(V(x, y + 0.4 * size, z));
}

function fireRing(x: number, z: number, lit: boolean) {
  const y = gy(x, z);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rr(-0.1, 0.1);
    rock(
      batch,
      x + Math.cos(a) * 0.62,
      y + 0.07,
      z + Math.sin(a) * 0.62,
      rr(0.14, 0.2),
      pk([0x77706a, 0x6a645e, 0x837b72]),
    );
  }
  batch.add(new THREE.CylinderGeometry(0.5, 0.52, 0.04, 9), lit ? 0x3a2a22 : 0x5e5953, { x, y: y + 0.02, z });
  for (let i = 0; i < 3; i++) {
    batch.add(
      new THREE.CylinderGeometry(0.07, 0.08, 0.85, 6).rotateZ(Math.PI / 2),
      lit ? 0x3a2a1e : 0x221c18,
      { x, y: y + 0.1, z },
      [0, (i * Math.PI) / 3 + rr(-0.2, 0.2), 0],
    );
  }
  if (lit) {
    batch.cyl(0.32, 0.36, 0.05, 8, hdr(0xff5a1a, 1.4), x, y + 0.06, z, true);
    fire(x, y + 0.08, z, 1.05);
  }
  propCyl(x, y + 0.15, z, 0.15, 0.55);
}

const candleMat = () => new THREE.MeshBasicMaterial({ color: hdr(0xffc070, 4), toneMapped: false });
/** A cluster of little flames sharing one mesh; flickers as one. */
function candleFlames(pts: THREE.Vector3[]) {
  const c = pts.reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / pts.length);
  const parts = pts.map((p) =>
    new THREE.ConeGeometry(0.03, 0.09, 5).translate(p.x - c.x, p.y - c.y + 0.045, p.z - c.z),
  );
  const g = new THREE.BufferGeometry();
  const merged = parts.reduce<THREE.BufferGeometry[]>((a, x) => (a.push(x.toNonIndexed()), a), []);
  const pos = new Float32Array(merged.reduce((n, x) => n + x.attributes.position.count * 3, 0));
  let o = 0;
  for (const m of merged) {
    pos.set(m.attributes.position.array as Float32Array, o);
    o += m.attributes.position.count * 3;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = candleMat();
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.copy(c);
  scene.add(mesh);
  cullable(mesh, 90);
  const halo = glowSprite(new THREE.Color(2.2, 1.4, 0.6), 1.4);
  halo.position.copy(c).add(V(0, 0.1, 0));
  scene.add(halo);
  cullable(halo, 90);
  const seed = R() * 10;
  anims.push((t) => {
    const k = 0.85 + Math.sin(t * 17 + seed) * 0.08 + Math.sin(t * 9.1 + seed) * 0.07;
    mesh.scale.set(1, k, 1);
    halo.material.opacity = 0.35 + k * 0.25;
  });
}

const GLINT = new THREE.Color(2.6, 2.2, 1.4);
/**
 * Something worth picking up: a pulsing glint over a prop, E to take it. `onTop` keeps it to players
 * standing at its height (a satchel on the aqueduct shouldn't be reachable from the ground under it).
 */
function cache(x: number, y: number, z: number, label: string, give: (at: THREE.Vector3) => void, onTop = false) {
  const at = V(x, y, z);
  const glint = glowSprite(GLINT, 0.6);
  glint.position.set(x, y + 0.55, z);
  scene.add(glint);
  cullable(glint, 80);
  let taken = false;
  const phase = R() * 10;
  const it: Interactable = {
    pos: at,
    radius: 2.1,
    label,
    get enabled() {
      return !taken && (!onTop || Math.abs(game.player.position.y - y) < 2.2);
    },
    set enabled(v: boolean) {
      if (!v) taken = true;
    },
    use() {
      if (taken) return;
      taken = true;
      glint.visible = false;
      sfx.pick();
      fx.burst(at.clone().setY(y + 0.6), new THREE.Color(5, 3.6, 1), 26, 3, 0.07, 4);
      give(at);
    },
  };
  interactables.push(it);
  anims.push((t) => {
    if (taken) return;
    const k = Math.max(0, Math.sin(t * 1.6 + phase));
    glint.material.opacity = 0.2 + k * k * 0.8;
    glint.scale.setScalar(0.35 + k * 0.4);
  });
}
const coins =
  (n: number, potions = 0, heals = 0) =>
  (at: THREE.Vector3) => {
    dropGold(at, n);
    for (let i = 0; i < potions; i++) dropOrb(at, 'potion');
    for (let i = 0; i < heals; i++) dropOrb(at);
  };

// ---------------------------------------------------------------------------------------------
// Small props in the vignettes (own RNG: the shared prop helpers draw from the world seed)
// ---------------------------------------------------------------------------------------------

function sack(x: number, z: number, rot: number, s = 1, y0?: number, tip = 0) {
  const y = (y0 ?? gy(x, z)) + 0.3 * s;
  batch.add(
    new THREE.IcosahedronGeometry(0.34, 1),
    pk([0xc8b08a, 0xbca37c, 0xd2bc94]),
    { x, y, z },
    [tip, rot, rr(-0.15, 0.15)],
    { x: s, y: s * 0.9, z: s * 0.85 },
  );
}

function barrelOnSide(x: number, z: number, rot: number) {
  const y = gy(x, z) + 0.42;
  const g = new THREE.CylinderGeometry(0.4, 0.4, 1, 10).rotateZ(Math.PI / 2);
  batch.add(g, 0x7a5233, { x, y, z }, [0, rot, 0]);
  const P = local(x, z, rot);
  for (const lx of [-0.3, 0.3]) {
    const [px, pz] = P(lx, 0);
    batch.add(new THREE.CylinderGeometry(0.415, 0.415, 0.07, 10).rotateZ(Math.PI / 2), IRON, { x: px, y, z: pz }, [
      0,
      rot,
      0,
    ]);
  }
  const [ex, ez] = P(0.5, 0);
  batch.add(new THREE.CylinderGeometry(0.33, 0.33, 0.03, 10).rotateZ(Math.PI / 2), 0x8a6442, { x: ex, y, z: ez }, [
    0,
    rot,
    0,
  ]);
  propBox(x, y, z, 0.5, 0.4, 0.4, rot);
}

function apples(x: number, z: number, n: number, r: number, color = 0xc8342a) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28,
      d = Math.sqrt(R()) * r;
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    batch.add(new THREE.IcosahedronGeometry(0.075, 0), i % 5 === 4 ? 0x8bc34a : color, {
      x: px,
      y: gy(px, pz) + 0.06,
      z: pz,
    });
  }
}

function flowers(x: number, z: number, n: number, r: number, cols = [0xf2e7a0, 0xffffff, 0xb48ad8, 0xe85a6a]) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28,
      d = Math.sqrt(R()) * r;
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d,
      y = gy(px, pz);
    const h = rr(0.18, 0.32);
    batch.add(new THREE.CylinderGeometry(0.008, 0.012, h, 3), 0x4c7a30, { x: px, y: y + h / 2, z: pz });
    batch.add(new THREE.IcosahedronGeometry(0.045, 0), pk(cols), { x: px, y: y + h, z: pz }, undefined, {
      x: 1,
      y: 0.6,
      z: 1,
    });
  }
}

/** A short arming sword, `len` long, standing on its tip at p and leaning by `tilt` toward `yaw`. */
function smallSword(p: THREE.Vector3, yaw: number, tilt: number, len = 1.1, rust = false) {
  const m = new THREE.Matrix4().compose(
    p,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')),
    V(1, 1, 1),
  );
  const steel = rust ? 0x7d6a5c : 0xa8b0b6;
  addM(batch, new THREE.CylinderGeometry(0.06, 0.02, len, 4).scale(1, 1, 0.25).translate(0, len / 2, 0), steel, m);
  addM(batch, new THREE.BoxGeometry(0.34, 0.05, 0.06).translate(0, len, 0), 0x4a4038, m);
  addM(batch, new THREE.CylinderGeometry(0.025, 0.03, 0.22, 5).translate(0, len + 0.13, 0), 0x3e2a1e, m);
  addM(batch, new THREE.IcosahedronGeometry(0.045, 0).translate(0, len + 0.26, 0), 0x6a5a40, m);
}

function roundShield(x: number, z: number, y: number, yaw: number, tilt: number, color: number, r = 0.42) {
  const q: [number, number, number] = [tilt, yaw, 0];
  batch.add(new THREE.CylinderGeometry(r, r, 0.06, 12).rotateX(Math.PI / 2), color, { x, y, z }, q);
  batch.add(new THREE.TorusGeometry(r, 0.03, 4, 14), 0x4a4038, { x, y, z }, q);
  const P = local(x, z, yaw);
  const [bx, bz] = P(0, Math.cos(tilt) * 0.04);
  batch.add(
    new THREE.SphereGeometry(0.09, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
    0x8a8070,
    { x: bx, y: y - Math.sin(tilt) * 0.04, z: bz },
    q,
  );
}

function helmet(x: number, y: number, z: number, yaw: number, tiltX = 0, tiltZ = 0) {
  const q: [number, number, number] = [tiltX, yaw, tiltZ];
  batch.add(new THREE.SphereGeometry(0.2, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x6e7278, { x, y, z }, q, {
    x: 1,
    y: 1.15,
    z: 1.05,
  });
  batch.add(new THREE.CylinderGeometry(0.205, 0.215, 0.12, 9, 1, true), 0x5e6268, { x, y: y - 0.05, z }, q);
  batch.add(new THREE.BoxGeometry(0.03, 0.18, 0.06), 0x5a5e64, { x, y: y + 0.02, z }, q);
}

// ---------------------------------------------------------------------------------------------
// L1: The Emberheart, an ancient dead tree with a living ember in its hollow
// ---------------------------------------------------------------------------------------------

function emberheart() {
  const { x, z } = LANDMARKS.emberheart;
  claim(x, z, 11, 'emberheart');
  const y0 = minY(x, z, 2.6) - 0.3;
  const BARK = [0x433832, 0x4c4038, 0x3c322c, 0x524640];
  // the hollow faces the lake road, so travellers see the glow
  const f = V(120 - x, 0, 15 - z).normalize();
  const fy = Math.atan2(f.x, f.z);
  // trunk: a slightly twisting column, thick and fluted at the base
  const spine = [V(0, 0, 0), V(0.3, 3.5, -0.2), V(-0.2, 7, 0.4), V(0.5, 10.5, 0.1), V(0.2, 13, -0.4)];
  const rad = [2.6, 2.0, 1.6, 1.15, 0.75];
  for (let i = 0; i < spine.length - 1; i++)
    seg(
      batch,
      spine[i].clone().add(V(x, y0, z)),
      spine[i + 1].clone().add(V(x, y0, z)),
      rad[i],
      rad[i + 1],
      BARK[i % BARK.length],
      10,
    );
  // fluted buttresses at the foot
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3;
    if (Math.abs(Math.atan2(Math.sin(a - (Math.PI / 2 - fy)), Math.cos(a - (Math.PI / 2 - fy)))) < 0.35) continue; // keep the hollow clear
    const c = Math.cos(a),
      s = Math.sin(a);
    seg(
      batch,
      V(x + c * 1.6, y0 + 3.2, z + s * 1.6),
      V(x + c * 3.0, y0 + 0.4, z + s * 3.0),
      0.75,
      0.55,
      BARK[k % 4],
      6,
    );
    seg(
      batch,
      V(x + c * 2.9, y0 + 0.6, z + s * 2.9),
      V(x + c * rr(5, 6.8), y0 - 0.2, z + s * rr(5, 6.8)),
      0.5,
      0.12,
      BARK[(k + 1) % 4],
      5,
    );
  }
  // limbs: gnarled and bare, spreading wide so the crown reads as a hand against the sky
  const branch = (p: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const bend = dir
      .clone()
      .add(V(rr(-0.25, 0.25), rr(-0.1, 0.15), rr(-0.25, 0.25)))
      .normalize();
    const mid = p.clone().addScaledVector(dir, len * 0.5);
    const end = mid.clone().addScaledVector(bend, len * 0.5);
    seg(batch, p, mid, r, r * 0.82, pk(BARK), 6);
    seg(batch, mid, end, r * 0.82, r * 0.6, pk(BARK), 6);
    if (depth <= 0) return;
    const n = depth >= 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const nd = bend
        .clone()
        .add(V(rr(-0.8, 0.8), rr(-0.1, 0.55), rr(-0.8, 0.8)))
        .normalize();
      branch(end, nd, len * rr(0.55, 0.72), r * 0.6, depth - 1);
    }
  };
  const top = spine[spine.length - 1].clone().add(V(x, y0, z));
  branch(top, V(0.15, 1, -0.1).normalize(), 4.5, 0.7, 2);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.7;
    const h = 7.5 + k * 1.1;
    const t = (h - 7) / 3.5;
    const base = spine[2]
      .clone()
      .lerp(spine[3], Math.min(1, t))
      .add(V(x, y0, z));
    branch(base, V(Math.cos(a), rr(0.45, 0.8), Math.sin(a)).normalize(), rr(5.5, 7), 0.72, 3);
  }
  // a dead limb on the ground beneath
  seg(
    batch,
    V(x - f.z * 6 + f.x * 2, gy(x - f.z * 6, z + f.x * 6) + 0.3, z + f.x * 6 + f.z * 2),
    V(x - f.z * 10 - f.x * 1, gy(x - f.z * 10, z + f.x * 10) + 0.2, z + f.x * 10 - f.z * 1),
    0.38,
    0.2,
    BARK[1],
    6,
  );
  staticCylinder(x, y0 + 5.5, z, 5.5, 2.25);
  staticBox(
    x - f.z * 8 + f.x * 0.5,
    gy(x - f.z * 8, z + f.x * 8) + 0.3,
    z + f.x * 8 + f.z * 0.5,
    2.2,
    0.3,
    0.3,
    new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-f.x, -f.z) + Math.PI / 2),
  );

  // the hollow: a dark mouth in the trunk, rimmed with gnarled bark, an ember alive inside
  const hy = y0 + 2.7,
    hr = 2.12;
  const hc = V(x + f.x * hr, hy, z + f.z * hr);
  const hm = new THREE.Matrix4().compose(
    hc,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, fy, 0, 'YXZ')),
    V(1, 1, 1),
  );
  addM(batch, new THREE.CircleGeometry(1, 14).scale(0.85, 1.4, 1).translate(0, 0, 0.06), 0x0e0705, hm);
  addM(
    batch,
    new THREE.CircleGeometry(1, 14).scale(0.55, 0.95, 1).translate(0, -0.1, 0.07),
    hdr(0x7a2a0a, 1.2),
    hm,
    true,
  ); // the glow on the inner walls
  addM(
    batch,
    lump(new THREE.TorusGeometry(1, 0.26, 5, 14), 0.1, 3)
      .scale(0.92, 1.45, 1)
      .translate(0, 0, 0.16),
    0x2e2622,
    hm,
  );
  // fiery cracks in the bark running up from the hollow
  for (let i = 0; i < 4; i++) {
    const a = fy + rr(-0.5, 0.5);
    const y1 = hy + rr(0.8, 1.2),
      y2 = y1 + rr(1.2, 2.6);
    const r1 = 2.08,
      r2 = 1.9;
    seg(
      batch,
      V(x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1),
      V(x + Math.sin(a + rr(-0.15, 0.15)) * r2, y2, z + Math.cos(a + rr(-0.15, 0.15)) * r2),
      0.05,
      0.02,
      hdr(0xff5a1a, 1.8),
      3,
      true,
    );
  }
  const emberMat = new THREE.MeshBasicMaterial({ color: hdr(0xff6a1a, 3.5), toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: hdr(0xffd080, 5), toneMapped: false });
  const ember = new THREE.Group();
  const e1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), emberMat);
  const e2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), coreMat);
  e2.position.z = 0.18;
  ember.add(e1, e2);
  ember.position.copy(hc).addScaledVector(f, 0.05);
  ember.position.y -= 0.15;
  const halo = glowSprite(new THREE.Color(2.2, 0.9, 0.25), 2.6);
  halo.position.copy(ember.position).addScaledVector(f, 0.4);
  scene.add(ember, halo);
  cullable(ember, 260);
  cullable(halo, 260);
  fireSpots.push(ember.position.clone());
  anims.push((t) => {
    const k = 0.75 + 0.25 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 7.1);
    emberMat.color.setHex(0xff6a1a).multiplyScalar(2.4 + k * 1.8);
    ember.rotation.y = t * 0.4;
    ember.rotation.x = t * 0.27;
    halo.material.opacity = 0.3 + k * 0.3;
    halo.scale.setScalar(2.2 + k * 0.8);
  });
  // charred offerings and the tinder of travellers who stopped to warm their hands
  const P = local(x, z, fy);
  const [cx, cz] = P(1.6, 4.4);
  chest(cx, cz, fy + 0.3, rewards.loot(V(cx, 0, cz), 60, 1), 'Open the charred coffer');
  const [sx, sz] = P(-1.8, 4.2);
  for (let i = 0; i < 3; i++)
    rock(batch, sx + rr(-0.6, 0.6), gy(sx, sz) + 0.2, sz + rr(-0.6, 0.6), rr(0.35, 0.55), pk([0x8b877c, 0x7a756c]));
  flowers(x + f.x * 4, z + f.z * 4, 10, 2.2, [0xff9a3a, 0xffd060, 0xe85a2a]);
}

// ---------------------------------------------------------------------------------------------
// L2: Kingsfall, a giant's sword driven into a cracked hillock, an old battlefield around it
// ---------------------------------------------------------------------------------------------

function kingsfall() {
  const { x, z } = LANDMARKS.kingsfall;
  claim(x, z, 13, 'kingsfall');
  const y0 = gy(x, z);
  const yaw = 0.6,
    tilt = 0.24;
  const m = new THREE.Matrix4().compose(
    V(x, y0 - 0.4, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, 'YXZ')),
    V(1, 1, 1),
  );
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  const at = (lx: number, ly: number, lz: number) => V(lx, ly, lz).applyMatrix4(m);
  const STEEL = 0x98a0a6,
    STEEL_D = 0x7c8388,
    RUST = 0x7a5a48;
  // blade: a diamond section (4-sided cylinder, squashed), tip buried
  addM(
    batch,
    new THREE.CylinderGeometry(1, 0.82, 14, 4)
      .rotateY(Math.PI / 4)
      .scale(0.95, 1, 0.2)
      .translate(0, 4.5, 0),
    STEEL,
    m,
  );
  addM(batch, new THREE.BoxGeometry(0.34, 11.5, 0.3).translate(0, 5.2, 0), STEEL_D, m); // the fuller
  // rust blooms and nicks along the edges
  for (let i = 0; i < 6; i++) {
    const ly = rr(-1, 5.5),
      side = R() < 0.5 ? -1 : 1;
    addM(
      batch,
      new THREE.BoxGeometry(rr(0.2, 0.4), rr(0.3, 0.8), 0.3)
        .rotateZ(rr(-0.5, 0.5))
        .translate(side * rr(0.25, 0.6), ly, 0),
      RUST,
      m,
    );
  }
  // crossguard with drooping quillons, a gold-chased centre
  addM(batch, new THREE.BoxGeometry(4.2, 0.75, 0.95).translate(0, 11.6, 0), 0x3c3c42, m);
  for (const s of [-1, 1]) {
    addM(batch, new THREE.BoxGeometry(1.5, 0.55, 0.8).rotateZ(s * 0.45).translate(s * 2.6, 11.85, 0), 0x3c3c42, m);
    addM(batch, new THREE.DodecahedronGeometry(0.42, 0).translate(s * 3.2, 12.25, 0), 0x9a7a3a, m);
  }
  addM(batch, new THREE.BoxGeometry(1.4, 1.05, 1.05).translate(0, 11.6, 0), 0x9a7a3a, m);
  // grip wound in old leather, pommel with an ember-stone
  addM(batch, new THREE.CylinderGeometry(0.36, 0.42, 3.2, 8).translate(0, 13.6, 0), 0x4a2e20, m);
  for (let i = 0; i < 5; i++)
    addM(
      batch,
      new THREE.TorusGeometry(0.4, 0.07, 4, 10).rotateX(Math.PI / 2).translate(0, 12.3 + i * 0.62, 0),
      0x6a4a2a,
      m,
    );
  addM(batch, new THREE.DodecahedronGeometry(0.85, 0).translate(0, 15.6, 0), 0x8a7a50, m);
  addM(batch, new THREE.IcosahedronGeometry(0.34, 0).translate(0, 15.6, 0.62), hdr(0xff7a2a, 2.6), m, true);
  addM(batch, new THREE.IcosahedronGeometry(0.34, 0).translate(0, 15.6, -0.62), hdr(0xff7a2a, 2.6), m, true);
  // a faded war-banner tied round the guard, hanging in rags
  for (let i = 0; i < 4; i++)
    addM(
      batch,
      new THREE.BoxGeometry(0.42, rr(1.6, 2.8), 0.04).translate(-1.4 + i * 0.36, 10.4 - i * 0.12, 0.52),
      pk([0x8a2a22, 0x7a2620, 0x9a3a2a]),
      m,
    );
  // colliders: the blade and the guard
  const bc = at(0, 4.5, 0);
  staticBox(bc.x, bc.y, bc.z, 0.95, 7, 0.25, q);
  const gc = at(0, 11.6, 0);
  staticBox(gc.x, gc.y, gc.z, 2.2, 0.4, 0.5, q);
  // the earth cracked open where it struck: slabs heaved up and outward
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + rr(-0.15, 0.15),
      d = rr(2.4, 4.2);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d,
      s = rr(0.9, 1.6);
    const g = lump(new THREE.BoxGeometry(s * 1.6, s * 0.5, s * 1.1), 0.08, k);
    const py = gy(px, pz) + s * 0.25;
    stones.add(g, pk([0x8b877c, 0x7d786e, 0x938d82]), { x: px, y: py, z: pz }, [0, -a, rr(0.35, 0.7)]);
    staticBox(px, py, pz, s * 0.6, s * 0.35, s * 0.45, new THREE.Quaternion().setFromAxisAngle(UP, -a));
  }
  for (let k = 0; k < 16; k++) {
    const a = R() * 6.28,
      d = rr(4.5, 7.5);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    rock(batch, px, gy(px, pz) + 0.1, pz, rr(0.2, 0.45), pk([0x8b877c, 0x7a756c, 0x6e6a62]));
  }
  // the old battlefield: blades, shields, helms and broken spears in the grass
  const shields = [0x7a3a32, 0x3a4a6a, 0x6a5a3a, 0x4a5a3a];
  for (let i = 0; i < 9; i++) {
    const a = R() * 6.28,
      d = rr(7, 17);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d,
      py = gy(px, pz);
    const k = i % 3;
    if (k === 0) smallSword(V(px, py - 0.25, pz), R() * 6.28, rr(0.1, 0.45), rr(0.9, 1.2), R() < 0.5);
    else if (k === 1) roundShield(px, pz, py + 0.08, R() * 6.28, Math.PI / 2 - rr(0.05, 0.25), pk(shields));
    else helmet(px, py + 0.12, pz, R() * 6.28, rr(-0.6, 0.6), rr(-0.8, 0.8));
  }
  for (let i = 0; i < 5; i++) {
    const a = R() * 6.28,
      d = rr(8, 16);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    const b = R() * 6.28,
      L = rr(1.2, 2.2);
    const p0 = V(px, gy(px, pz) + 0.06, pz),
      p1 = V(px + Math.cos(b) * L, 0, pz + Math.sin(b) * L);
    p1.y = gy(p1.x, p1.z) + (i % 2 ? 0.06 : 0.7);
    seg(batch, p0, p1, 0.035, 0.03, 0x5a4030, 5);
  }
  // a broken standard still upright, rags on the crossbar
  {
    const a = yaw + 2.2,
      px = x + Math.cos(a) * 9,
      pz = z + Math.sin(a) * 9,
      py = gy(px, pz);
    seg(batch, V(px, py - 0.3, pz), V(px + 0.25, py + 3.6, pz), 0.07, 0.05, WOOD_D, 6);
    seg(batch, V(px - 0.45, py + 3.3, pz), V(px + 0.9, py + 3.45, pz), 0.035, 0.035, WOOD_D, 5);
    for (let i = 0; i < 3; i++)
      batch.add(
        new THREE.BoxGeometry(0.4, rr(0.7, 1.3), 0.03),
        0x3a4a6a,
        { x: px - 0.2 + i * 0.38, y: py + 2.75, z: pz + 0.02 },
        [0, 0, rr(-0.08, 0.08)],
      );
    propCyl(px, py + 1.5, pz, 1.5, 0.12);
  }
  // the knight who fell here: a reward at the blade's foot
  const [cx, cz] = local(x, z, yaw)(-0.6, -3.4);
  chest(cx, cz, yaw + Math.PI, rewards.might(1.05), "Open the fallen champion's coffer");
  flowers(x, z, 18, 7, [0xe85a6a, 0xffffff, 0xf2e7a0]);
}

// ---------------------------------------------------------------------------------------------
// L3: The Broken Aqueduct, striding over the north-west fields; climb the fallen span to its top
// ---------------------------------------------------------------------------------------------

function aqueduct() {
  const A = { x: -96, z: -62 },
    B = { x: -54, z: -92 };
  const L = Math.hypot(B.x - A.x, B.z - A.z),
    ux = (B.x - A.x) / L,
    uz = (B.z - A.z) / L;
  const yaw = Math.atan2(-uz, ux); // lays box local X along the line
  const at = (s: number, o = 0) => ({ x: A.x + ux * s - uz * o, z: A.z + uz * s + ux * o });
  const pts: { x: number; z: number }[] = [];
  for (let s = -2; s <= L + 2; s += 6) pts.push(at(s));
  for (const p of pts)
    if (import.meta.env.DEV && !isFree(p.x, p.z, 3))
      console.warn('[landmarks] aqueduct overlaps a reserved spot at', p.x.toFixed(1), p.z.toFixed(1));
  for (const p of pts) reserve(p.x, p.z, 5.5);
  const N = 8,
    step = L / (N - 1);
  let gmax = -Infinity;
  for (let s = 0; s <= L; s += 2) {
    const p = at(s);
    gmax = Math.max(gmax, gy(p.x, p.z));
  }
  const T = gmax + 8.6; // channel floor
  const DECK = 1.4,
    W = 3.2,
    PW = 2.0,
    AR = (step - PW) / 2; // deck thickness, width, pier width, arch radius
  const S = T - DECK - AR - 0.5; // springing line of the arches
  const quat = (roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ'));
  const ST = [0x8d867b, 0x958e82, 0x857e73, 0x9a9386];
  const box = (
    s: number,
    y: number,
    w: number,
    h: number,
    d: number,
    o = 0,
    solid = false,
    roll = 0,
    color = pk(ST),
  ) => {
    const p = at(s, o);
    stones.add(new THREE.BoxGeometry(w, h, d), color, { x: p.x, y, z: p.z }, [0, yaw, roll]);
    if (solid) staticBox(p.x, y, p.z, w / 2, h / 2, d / 2, quat(roll));
  };
  const pierS = (i: number) => i * step;
  const intact = [true, true, false, false, true, true, true, true];
  for (let i = 0; i < N; i++) {
    const s = pierS(i),
      p = at(s);
    const base = minY(p.x, p.z, 1.8) - 0.6;
    if (intact[i]) {
      box(s, base + 0.6, PW + 0.7, 1.2, W + 0.7, 0, true); // footing
      box(s, (base + S) / 2, PW, S - base, W, 0, true);
      box(s, S + 0.18, PW + 0.3, 0.36, W + 0.3); // impost
    } else if (i === 2) {
      // snapped off at a third of its height, the top course left jagged
      const h = (S - base) * 0.42;
      box(s, base + 0.6, PW + 0.7, 1.2, W + 0.7, 0, true);
      box(s, base + h / 2, PW, h, W, 0, true);
      for (let k = 0; k < 4; k++)
        box(
          s + rr(-0.5, 0.5),
          base + h + rr(0.2, 0.9),
          rr(0.6, 1.1),
          rr(0.6, 1.4),
          rr(0.8, 1.4),
          rr(-1, 1),
          false,
          rr(-0.2, 0.2),
        );
    } else {
      box(s, base + 0.6, PW + 0.7, 1.2, W + 0.7, 0, true); // only the footing is left
    }
  }
  // arches and spandrels over each standing span
  const span = (i: number) => {
    const mid = (pierS(i) + pierS(i + 1)) / 2;
    const n = 9,
      rv = AR + 0.28;
    for (let k = 0; k < n; k++) {
      const ph = (Math.PI * (k + 0.5)) / n;
      const s = mid + Math.cos(ph) * rv,
        y = S + Math.sin(ph) * rv;
      box(s, y, ((Math.PI * rv) / n) * 1.04, 0.56, W - 0.1, 0, false, ph + Math.PI / 2);
      // fill from the arch's back up to the deck
      const yTop = S + Math.sin(ph) * (AR + 0.56),
        yDeck = T - DECK;
      if (yDeck - yTop > 0.05) box(s, (yTop + yDeck) / 2, (2 * AR) / n + 0.06, yDeck - yTop, W - 0.2);
    }
  };
  for (let i = 0; i < N - 1; i++) if (intact[i] && intact[i + 1]) span(i);
  // the deck with its water channel and parapets
  const deck = (s0: number, s1: number) => {
    const m = (s0 + s1) / 2,
      len = s1 - s0;
    box(m, T - DECK / 2, len, DECK, W, 0, true);
    box(m, T - DECK + 0.12, len + 0.1, 0.24, W + 0.3); // string course
    box(m, T + 0.02, len - 0.2, 0.04, W - 0.8, 0, false, 0, 0x5e7a44); // moss in the old channel
    for (const o of [-1, 1]) box(m, T + 0.35, len, 0.7, 0.4, o * (W / 2 - 0.2), true);
    // ivy spilling over the side
    // ivy spilling over the parapet in leafy strands
    for (let k = 0; k < Math.floor(len / 3.5); k++) {
      const sc = s0 + rr(0.8, len - 0.8),
        side = R() < 0.5 ? -1 : 1;
      for (let j = 0; j < 4; j++) {
        const n = Math.floor(rr(3, 11) * (1 - Math.abs(j - 1.5) * 0.2));
        const sj = sc + (j - 1.5) * 0.3 + rr(-0.08, 0.08);
        for (let i = 0; i < n; i++) {
          const p = at(sj + rr(-0.06, 0.06), side * (W / 2 + 0.08));
          const r = rr(0.13, 0.2) * (1 - (i / n) * 0.4);
          batch.add(
            lump(new THREE.IcosahedronGeometry(r, 0), 0.2, R() * 20),
            pk([0x4f7a34, 0x5a8a3a, 0x466e2e, 0x3f6a2c]),
            { x: p.x, y: T + 0.6 - i * 0.28, z: p.z },
            [R() * 3, R() * 3, 0],
            { x: 1, y: 1, z: 0.6 },
          );
        }
      }
    }
  };
  const jagged = (s: number, dir: number) => {
    for (let k = 0; k < 5; k++)
      box(
        s + dir * rr(0, 1.2),
        T - rr(0.2, 1.4),
        rr(0.6, 1.3),
        rr(0.5, 1.0),
        rr(0.8, W - 0.4),
        rr(-0.8, 0.8),
        false,
        rr(-0.3, 0.3),
      );
  };
  deck(pierS(0) - 1.6, pierS(1) + 2.6);
  jagged(pierS(1) + 2.6, 1);
  jagged(pierS(0) - 1.6, -1);
  deck(pierS(4) - 1.1, pierS(7) + 1.3);
  jagged(pierS(7) + 1.3, 1);
  // the collapsed span: one end still on pier 4, the other in the rubble, a ramp up onto the deck
  {
    const sTop = pierS(4) - 1.1;
    const pb = at(sTop - 12.8),
      gb = gy(pb.x, pb.z);
    const rise = T - 0.35 - gb,
      run = 12.8;
    const ang = Math.atan2(rise, run),
      len = Math.hypot(rise, run) + 0.6;
    const sm = sTop - run / 2,
      ym = (T - 0.35 + gb) / 2 - 0.25;
    box(sm, ym, len, 0.8, W - 0.4, 0.35, true, ang, ST[1]);
    // the old parapet stones still on it
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5,
        s = sTop - run * t;
      box(s, ym + (0.5 - t) * rise + 0.55, 1.4, 0.4, 0.35, 0.35 + (W / 2 - 0.4), false, ang + rr(-0.1, 0.1));
    }
  }
  // rubble in the gap: fallen voussoirs and blocks
  for (let k = 0; k < 22; k++) {
    const s = rr(pierS(1) + 2, pierS(4) - 1),
      o = rr(-5, 5);
    const p = at(s, o),
      w = rr(0.5, 1.3),
      h = rr(0.4, 0.9);
    const yr = R() * 6.28;
    stones.add(new THREE.BoxGeometry(w, h, rr(0.5, 1.1)), pk(ST), { x: p.x, y: gy(p.x, p.z) + h * 0.3, z: p.z }, [
      rr(-0.4, 0.4),
      yr,
      rr(-0.4, 0.4),
    ]);
    if (w > 1.0) propBox(p.x, gy(p.x, p.z) + h * 0.3, p.z, w / 2, h / 2, 0.4, yr);
  }
  // on top, at the far end: a satchel someone climbed up to hide
  const c = at(pierS(7) - 0.6, 0.4);
  batch.add(new THREE.BoxGeometry(0.5, 0.36, 0.3), 0x6a4a2e, { x: c.x, y: T + 0.18, z: c.z }, [0, yaw + 0.4, 0]);
  batch.add(new THREE.BoxGeometry(0.52, 0.06, 0.32), 0x5a3c26, { x: c.x, y: T + 0.37, z: c.z }, [0.15, yaw + 0.4, 0]);
  cache(c.x, T, c.z, 'Search the hidden satchel', coins(80, 1), true);
}

// ---------------------------------------------------------------------------------------------
// L4: The Sellsword's Tower, leaning on the north-east hill, a fire still burning at its foot
// ---------------------------------------------------------------------------------------------

function tower() {
  const { x, z } = LANDMARKS.tower;
  claim(x, z, 12, 'tower');
  // the breach and the camp face the keep road, the tower leans away from them
  const b = V(30 - x, 0, -70 - z).normalize();
  const by = Math.atan2(b.x, b.z);
  const lw = by + Math.PI,
    lean = 0.12;
  const yb = minY(x, z, 3.6) - 1.2;
  const m = new THREE.Matrix4().compose(
    V(x, yb, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, lw, 0, 'YXZ')),
    V(1, 1, 1),
  );
  const q0 = new THREE.Quaternion().setFromRotationMatrix(m);
  const NS = 14,
    Rm = 3.1,
    TH = 0.85,
    TIER = 2.1,
    NT = 11;
  const W = ((Math.PI * 2 * (Rm + TH / 2)) / NS) * 1.02;
  const ST = [0x8d867b, 0x958e82, 0x857e73, 0x7f786d];
  for (let k = 0; k < NS; k++) {
    const th = (k / NS) * Math.PI * 2;
    const wd = Math.abs(Math.atan2(Math.sin(th + lw - by), Math.cos(th + lw - by)));
    const breach = wd < 0.3;
    // a jagged crown: high on the far side, broken low over the collapse
    const crown = 18.5 + Math.sin(k * 2.3) * 1.8 + Math.cos(k * 1.1) * 1.3 - (wd < 1.2 ? 4.5 : 0);
    let run0 = -1,
      run1 = -1;
    for (let t = 0; t < NT; t++) {
      const ty = t * TIER + TIER / 2;
      if (ty > crown) break;
      if (breach && t < 2) continue; // the doorway, smashed wide
      if ((k === 4 || k === 10) && (t === 4 || t === 6)) continue; // arrow slits
      const h = Math.min(TIER, crown - t * TIER + 0.4);
      const g = new THREE.BoxGeometry(W, h, TH).translate(0, t * TIER + h / 2, Rm + TH / 2).rotateY(th);
      addM(stones, g, pk(ST), m);
      if (run0 < 0) run0 = t * TIER;
      run1 = t * TIER + h;
    }
    if (run0 >= 0) {
      // one collider per wall section, from the lowest course it has to its top
      const c = V(0, (run0 + run1) / 2, Rm + TH / 2)
        .applyAxisAngle(UP, th)
        .applyMatrix4(m);
      const qk = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, th));
      staticBox(c.x, c.y, c.z, W / 2, (run1 - run0) / 2, TH / 2, qk);
    }
  }
  // string courses and a broken parapet corbel ring part-way up
  for (let k = 0; k < NS; k++) {
    const th = (k / NS) * Math.PI * 2;
    const wd = Math.abs(Math.atan2(Math.sin(th + lw - by), Math.cos(th + lw - by)));
    if (wd < 1.3) continue;
    addM(
      stones,
      new THREE.BoxGeometry(W * 1.02, 0.35, 0.35).translate(0, 13.3, Rm + TH + 0.12).rotateY(th),
      0x9a9386,
      m,
    );
  }
  // the collapse: fallen masonry spilled out on the leaning side
  for (let i = 0; i < 26; i++) {
    const a = lw + rr(-0.9, 0.9),
      d = rr(4.5, 11);
    const px = x + Math.sin(a) * d,
      pz = z + Math.cos(a) * d,
      s = rr(0.4, 1.0);
    const yr = R() * 6.28;
    stones.add(new THREE.BoxGeometry(s * 1.4, s * 0.7, s), pk(ST), { x: px, y: gy(px, pz) + s * 0.25, z: pz }, [
      rr(-0.4, 0.4),
      yr,
      rr(-0.4, 0.4),
    ]);
    if (s > 0.75) propBox(px, gy(px, pz) + s * 0.25, pz, s * 0.7, s * 0.35, s * 0.5, yr);
  }
  // rubble inside
  for (let i = 0; i < 6; i++) rock(stones, x + rr(-1.6, 1.6), gy(x, z) + 0.15, z + rr(-1.6, 1.6), rr(0.3, 0.5), pk(ST));
  // the sellsword's camp outside the breach
  const P = local(x, z, by);
  const [fx_, fz] = P(0, 7.2);
  fireRing(fx_, fz, true);
  // a cookpot on a tripod over the fire
  {
    const y = gy(fx_, fz);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      seg(
        batch,
        V(fx_ + Math.cos(a) * 0.75, y - 0.05, fz + Math.sin(a) * 0.75),
        V(fx_, y + 1.45, fz),
        0.03,
        0.03,
        WOOD_D,
        4,
      );
    }
    batch.add(new THREE.SphereGeometry(0.24, 9, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x2e2a28, {
      x: fx_,
      y: y + 0.95,
      z: fz,
    });
    seg(batch, V(fx_, y + 1.45, fz), V(fx_, y + 0.95, fz), 0.008, 0.008, IRON, 3);
  }
  // bedroll and a lean-to of poles and hide
  const [bx, bz] = P(-2.6, 8.4);
  bedroll(bx, bz, by + 1.2, 0x6a4a3a, 0x4a5a6a);
  {
    const [lx, lz] = P(-2.6, 9.6),
      y = gy(lx, lz);
    const Q = local(lx, lz, by + 1.2);
    for (const s of [-1, 1]) {
      const [px, pz] = Q(s * 1.0, 0.1);
      seg(batch, V(px, y - 0.1, pz), V(px, y + 1.35, pz), 0.045, 0.04, WOOD_D, 5);
    }
    const [rx, rz] = Q(0, -0.4);
    batch.add(new THREE.BoxGeometry(2.3, 0.05, 1.5), 0x6e5440, { x: rx, y: y + 0.85, z: rz }, [0.75, by + 1.2, 0]);
    propBox(rx, y + 0.7, rz, 1.15, 0.6, 0.2, by + 1.2);
  }
  // his sword left leaning on a stone, a seat log
  const [sx, sz] = P(2.2, 8.8);
  rock(batch, sx, gy(sx, sz) + 0.3, sz, 0.6, 0x8b877c, 0.8);
  smallSword(V(sx - 0.55, gy(sx, sz) - 0.05, sz), by + 1.6, 0.35, 1.05);
  {
    const [lx, lz] = P(1.6, 6.0),
      y = gy(lx, lz) + 0.22;
    batch.add(new THREE.CylinderGeometry(0.22, 0.24, 1.8, 8).rotateZ(Math.PI / 2), pk(LOGS), { x: lx, y, z: lz }, [
      0,
      by + 0.5,
      0,
    ]);
    propBox(lx, y, lz, 0.9, 0.22, 0.22, by + 0.5);
  }
  GRASS_CLEAR.push({ x: fx_, z: fz, r: 3.2 }, { x: bx, z: bz, r: 2.0 });
  // what he guards: inside the tower
  const [cx, cz] = P(0, -0.8);
  chest(cx, cz, by, rewards.vitality(5), "Open the sellsword's strongbox");
}

function bedroll(x: number, z: number, rot: number, blanket: number, roll: number) {
  const y = gy(x, z);
  batch.add(new THREE.BoxGeometry(0.85, 0.07, 1.8), blanket, { x, y: y + 0.04, z }, [0, rot, 0]);
  const P = local(x, z, rot);
  const [rx, rz] = P(0, 0.82);
  batch.add(new THREE.CylinderGeometry(0.17, 0.17, 0.85, 8).rotateZ(Math.PI / 2), roll, { x: rx, y: y + 0.17, z: rz }, [
    0,
    rot,
    0,
  ]);
  const [px, pz] = P(0, -0.65);
  batch.add(new THREE.BoxGeometry(0.5, 0.1, 0.3), 0xd8ccb0, { x: px, y: y + 0.1, z: pz }, [0, rot, 0.05]);
}

// ---------------------------------------------------------------------------------------------
// L5: The Lone Oak, windswept on the hill above the keep road, a picnic in its shade
// ---------------------------------------------------------------------------------------------

function loneOak() {
  const { x, z } = LANDMARKS.loneOak;
  claim(x, z, 8, 'lone oak');
  const y0 = minY(x, z, 0.9) - 0.15;
  const BARK = 0x5e4330,
    BARK2 = 0x6a4a33;
  // the wind comes off the western moor: trunk and crown stream east (+x)
  const K = 1.55; // a big old tree: everything below is in the units of an ordinary oak, scaled up
  const sp = [V(0, 0, 0), V(0.5, 2.6, 0.1), V(1.7, 5.0, 0.3), V(3.4, 6.9, 0.2), V(5.4, 8.0, -0.1)];
  const rad = [0.75, 0.56, 0.44, 0.32, 0.2].map((r) => r * K);
  const w = (p: THREE.Vector3) =>
    p
      .clone()
      .multiplyScalar(K)
      .add(V(x, y0, z));
  for (let i = 0; i < sp.length - 1; i++)
    seg(batch, w(sp[i]), w(sp[i + 1]), rad[i], rad[i + 1], i % 2 ? BARK2 : BARK, 8);
  seg(batch, w(V(1.1, 4.0, 0.2)), w(V(0.2, 6.9, -0.8)), 0.28 * K, 0.14 * K, BARK, 6); // the one limb that fought the wind
  seg(batch, w(V(2.5, 6.0, 0.25)), w(V(3.6, 7.0, 2.0)), 0.2 * K, 0.1 * K, BARK2, 5);
  seg(batch, w(V(2.5, 6.0, 0.25)), w(V(4.0, 6.6, -1.8)), 0.2 * K, 0.1 * K, BARK2, 5);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.4;
    seg(
      batch,
      w(V(Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4)),
      w(V(Math.cos(a) * 1.6, -0.15, Math.sin(a) * 1.6)),
      0.3 * K,
      0.08 * K,
      BARK,
      5,
    );
  }
  // a crown combed flat by the wind: wide, low lobes streaming downwind
  const G = [0x4f8f38, 0x5a9c3e, 0x467f32, 0x63a443, 0x3f7a30];
  const lobes: [number, number, number, number][] = [
    [0.6, 7.5, -0.4, 2.0],
    [2.6, 8.3, 0.3, 2.6],
    [4.8, 8.4, -0.2, 2.5],
    [6.8, 7.9, 0.2, 1.9],
    [8.2, 7.4, -0.1, 1.2],
    [2.2, 8.1, -1.9, 1.8],
    [3.6, 7.8, 2.0, 1.9],
    [5.6, 7.9, 1.6, 1.6],
    [5.4, 8.0, -1.8, 1.6],
    [0.4, 6.9, -1.5, 1.2],
    [3.8, 9.2, 0, 1.6],
  ];
  lobes.forEach(([lx, ly, lz, r], k) =>
    leafBlob(batch, x + lx * K, y0 + ly * K, z + lz * K, r * K, G[k % G.length], 0.48),
  );
  for (let k = 0; k < 14; k++) {
    const t = R();
    leafBlob(
      batch,
      x + (0.5 + t * 8) * K,
      y0 + (7.0 + rr(-0.4, 0.6)) * K,
      z + rr(-2.4, 2.4) * K,
      rr(0.5, 0.8) * K,
      pk(G),
      0.6,
    );
  }
  staticCylinder(x, y0 + 2, z, 2, 0.75 * K);
  // the picnic under the crown, looking down over the town
  const px = x + 4.2,
    pz = z + 3.2,
    rot = 0.35;
  const P = local(px, pz, rot);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const [qx, qz] = P((i - 1.5) * 0.5, (j - 1) * 0.5);
      batch.add(
        new THREE.BoxGeometry(0.5, 0.03, 0.5),
        (i + j) % 2 ? 0xe8dcc8 : 0xb83c34,
        { x: qx, y: gy(qx, qz) + 0.02, z: qz },
        [0, rot, 0],
      );
    }
  const [kx, kz] = P(0.65, 0.35),
    ky = gy(kx, kz);
  batch.add(new THREE.BoxGeometry(0.5, 0.28, 0.34), 0xa07a44, { x: kx, y: ky + 0.17, z: kz }, [0, rot + 0.2, 0]);
  batch.add(new THREE.TorusGeometry(0.2, 0.02, 4, 10, Math.PI), 0x8a6434, { x: kx, y: ky + 0.31, z: kz }, [
    0,
    rot + 0.2,
    0,
  ]);
  batch.add(new THREE.BoxGeometry(0.52, 0.03, 0.18), 0xe8dcc8, { x: kx, y: ky + 0.32, z: kz }, [0, rot + 0.2, 0.3]);
  const [lx, lz] = P(-0.4, -0.1);
  batch.add(
    new THREE.CapsuleGeometry(0.1, 0.25, 3, 6).rotateZ(Math.PI / 2),
    0xc89050,
    { x: lx, y: gy(lx, lz) + 0.12, z: lz },
    [0, rot + 0.6, 0],
  );
  const [bx, bz] = P(0.15, -0.35);
  batch.add(new THREE.CylinderGeometry(0.07, 0.08, 0.26, 7), 0x3a6a4a, { x: bx, y: gy(bx, bz) + 0.16, z: bz });
  batch.add(new THREE.CylinderGeometry(0.025, 0.035, 0.1, 6), 0x3a6a4a, { x: bx, y: gy(bx, bz) + 0.34, z: bz });
  const [cx, cz] = P(-0.1, 0.4);
  batch.add(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 7), 0xd8d0c0, { x: cx, y: gy(cx, cz) + 0.07, z: cz });
  const [ox, oz] = P(-0.75, 0.3);
  batch.add(new THREE.BoxGeometry(0.26, 0.05, 0.36), 0x6a2a22, { x: ox, y: gy(ox, oz) + 0.05, z: oz }, [
    0,
    rot - 0.4,
    0,
  ]); // a book left open
  batch.add(new THREE.BoxGeometry(0.24, 0.02, 0.34), 0xf0e8d6, { x: ox, y: gy(ox, oz) + 0.085, z: oz }, [
    0,
    rot - 0.4,
    0,
  ]);
  apples(px - 0.2, pz + 0.1, 3, 0.4);
  GRASS_CLEAR.push({ x: px, z: pz, r: 2.4 });
  cache(kx, ky + 0.2, kz, 'Open the picnic basket', coins(25, 0, 3));
  flowers(x + 1.5, z - 2.5, 14, 2.5);
}

// ---------------------------------------------------------------------------------------------
// Vignettes
// ---------------------------------------------------------------------------------------------

/** On the bandit road: a cart that lost a wheel; the crates burst; someone left in a hurry. */
function brokenCart() {
  const { x, z, roadYaw } = offRoad(4, 0.5, -6.5);
  claim(x, z, 5, 'broken cart');
  const rot = roadYaw + 0.35;
  const P = local(x, z, rot);
  const y = gy(x, z);
  const roll = 0.3; // sagging onto the side with the broken wheel
  const part = (
    w: number,
    h: number,
    d: number,
    c: THREE.ColorRepresentation,
    lx: number,
    ly: number,
    lz: number,
    rx = 0,
  ) => {
    const [px, pz] = P(lx, lz);
    batch.add(new THREE.BoxGeometry(w, h, d), c, { x: px, y: y + ly - lx * Math.tan(roll) * -1, z: pz }, [
      rx,
      rot,
      roll,
    ]);
  };
  part(1.5, 0.12, 2.4, WOOD, 0, 0.62, 0);
  part(0.08, 0.45, 2.4, WOOD_L, 0.72, 0.88, 0);
  part(0.08, 0.45, 2.4, WOOD_L, -0.72, 0.88, 0);
  part(1.5, 0.45, 0.08, WOOD_L, 0, 0.88, -1.18);
  part(1.9, 0.1, 0.1, WOOD_D, 0, 0.3, -0.2);
  // the good wheel, still on
  {
    const [wx, wz] = P(0.88, -0.2);
    batch.add(
      new THREE.CylinderGeometry(0.6, 0.6, 0.1, 14).rotateZ(Math.PI / 2),
      0x5a3d2b,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    batch.add(
      new THREE.CylinderGeometry(0.64, 0.64, 0.06, 14).rotateZ(Math.PI / 2),
      IRON,
      { x: wx, y: y + 0.6, z: wz },
      [0, rot, 0],
    );
    for (let k = 0; k < 4; k++)
      batch.add(new THREE.BoxGeometry(0.05, 1.12, 0.07), WOOD_L, { x: wx, y: y + 0.6, z: wz }, [
        (k * Math.PI) / 4,
        rot,
        0,
      ]);
  }
  // the broken one, flat in the grass, spokes snapped out of it
  {
    const [wx, wz] = P(-1.9, 0.9),
      wy = gy(wx, wz) + 0.05;
    batch.add(
      new THREE.TorusGeometry(0.6, 0.06, 4, 14, Math.PI * 1.4).rotateX(Math.PI / 2),
      0x5a3d2b,
      { x: wx, y: wy, z: wz },
      [0, rot + 0.8, 0],
    );
    batch.add(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 8), WOOD_D, { x: wx, y: wy + 0.04, z: wz });
    for (let k = 0; k < 3; k++)
      batch.add(new THREE.BoxGeometry(0.05, 0.04, 0.56), WOOD_L, { x: wx, y: wy + 0.04, z: wz }, [0, rot + k * 0.9, 0]);
    for (let k = 0; k < 3; k++) {
      const [sx, sz] = P(-1.2 + rr(-0.6, 0.6), 1.9 + rr(-0.5, 0.5));
      batch.add(new THREE.BoxGeometry(0.05, 0.04, 0.55), WOOD_L, { x: sx, y: gy(sx, sz) + 0.03, z: sz }, [
        0,
        R() * 6,
        0,
      ]);
    }
  }
  // shafts dropped in the road dust, no horse
  for (const sx of [-0.5, 0.5]) {
    const [ax, az] = P(sx, 1.2),
      [bx, bz] = P(sx * 1.2, 3.3);
    seg(batch, V(ax, y + 0.5, az), V(bx, gy(bx, bz) + 0.05, bz), 0.045, 0.045, WOOD_D, 5);
  }
  const [cx, cz] = P(0, 0);
  propBox(cx, y + 0.6, cz, 0.85, 0.55, 1.3, rot);
  // the load: crates slid off and burst, sacks split, apples everywhere
  crate(...P(-1.6, -0.8), rot + 0.5, 0.7, undefined, true, 0xa07a44);
  crate(...P(-1.4, -1.9), rot - 0.3, 0.6, undefined, true, 0x8a6038);
  crate(...P(0.1, -0.2), rot + 0.1, 0.6, y + 0.66, false, 0x9a7044);
  // a burst crate: loose boards
  for (let k = 0; k < 5; k++) {
    const [bx, bz] = P(-2.6 + rr(-0.6, 0.6), -1.0 + rr(-0.7, 0.7));
    batch.add(
      new THREE.BoxGeometry(0.7, 0.04, 0.13),
      pk([0xa07a48, 0x8a6038]),
      { x: bx, y: gy(bx, bz) + 0.03, z: bz },
      [0, R() * 6, rr(-0.15, 0.15)],
    );
  }
  sack(...P(-0.9, 1.6), rot, 0.9, undefined, 1.2);
  sack(...P(-2.2, 0.0), rot + 1, 0.8);
  barrelOnSide(...P(1.8, -1.4), rot + 1.2);
  apples(...P(-2.4, -1.2), 14, 1.2);
  const [kx, kz] = P(-2.6, -1.0);
  cache(kx, gy(kx, kz), kz, 'Search the spilled cargo', coins(30));
}

/** On the moor road: a traveller's camp, overrun; the tent down, the fire long cold. */
function collapsedCamp() {
  const { x, z, roadYaw } = offRoad(7, 0.45, 9);
  claim(x, z, 5, 'collapsed camp');
  const rot = roadYaw + 0.9;
  const P = local(x, z, rot);
  fireRing(x, z, false);
  // the tent: one pole still up, the ridge down, canvas sagging to the ground
  {
    const [ax, az] = P(-1.2, 2.4),
      [bx, bz] = P(1.4, 2.6);
    const ya = gy(ax, az),
      yb = gy(bx, bz);
    seg(batch, V(ax, ya - 0.1, az), V(ax + 0.15, ya + 1.5, az), 0.04, 0.04, WOOD_D, 5);
    seg(batch, V(ax + 0.15, ya + 1.5, az), V(bx, yb + 0.12, bz), 0.035, 0.035, WOOD_D, 5); // ridge, slumped
    const rx = (ax + bx) / 2,
      rz = (az + bz) / 2,
      ry = (ya + yb) / 2;
    const slope = Math.atan2(1.4, 2.6);
    for (const s of [-1, 1]) {
      const [cx, cz] = local(rx, rz, rot)(0, s * 0.55);
      batch.add(new THREE.BoxGeometry(2.8, 0.04, 1.3), s < 0 ? 0xb8a888 : 0xa8987a, { x: cx, y: ry + 0.4, z: cz }, [
        s * 0.75,
        rot,
        -slope * 0.6,
      ]);
    }
    seg(batch, V(bx + 0.4, yb + 0.05, bz + 0.2), V(bx + 1.6, yb + 0.05, bz - 0.6), 0.035, 0.035, WOOD_D, 5); // the snapped second pole
  }
  const [bx, bz] = P(1.6, -0.6);
  bedroll(bx, bz, rot + 1.3, 0x5a6a7a, 0x6a4a3a);
  GRASS_CLEAR.push({ x, z, r: 2.2 }, { x: bx, z: bz, r: 1.6 });
  // a pot knocked over, a pack spilled, a spear snapped
  {
    const [px, pz] = P(-0.9, -0.9),
      y = gy(px, pz);
    batch.add(
      new THREE.CylinderGeometry(0.2, 0.16, 0.28, 9, 1, true).rotateZ(Math.PI / 2 - 0.2),
      0x2e2a28,
      { x: px, y: y + 0.17, z: pz },
      [0, rot + 0.5, 0],
    );
  }
  const [kx, kz] = P(-1.9, 0.6);
  batch.add(new THREE.BoxGeometry(0.5, 0.55, 0.3), 0x7a5a3a, { x: kx, y: gy(kx, kz) + 0.2, z: kz }, [
    0,
    rot - 0.3,
    1.2,
  ]);
  sack(...P(-2.4, 1.2), rot, 0.55);
  {
    const [ax, az] = P(0.6, -2.2),
      [cx, cz] = P(2.2, -1.6);
    seg(batch, V(ax, gy(ax, az) + 0.05, az), V(cx, gy(cx, cz) + 0.05, cz), 0.03, 0.03, WOOD_D, 5);
    const [dx, dz] = P(2.6, -2.6);
    seg(batch, V(cx + 0.3, gy(cx, cz) + 0.05, cz - 0.3), V(dx, gy(dx, dz) + 0.05, dz), 0.03, 0.03, WOOD_D, 5);
    batch.add(
      new THREE.ConeGeometry(0.06, 0.25, 4).rotateZ(Math.PI / 2),
      0x6c7378,
      { x: dx + 0.1, y: gy(dx, dz) + 0.06, z: dz },
      [0, rot, 0],
    );
  }
  roundShield(...P(0.2, 1.5), gy(...P(0.2, 1.5)) + 0.04, rot + 0.4, Math.PI / 2 - 0.08, 0x3a4a6a);
  cache(kx, gy(kx, kz), kz, 'Rummage through the abandoned pack', coins(20, 1));
}

/** On the east road: a little wayside shrine, candles lit by someone who still passes this way. */
function roadsideShrine() {
  const { x, z, roadYaw } = offRoad(3, 0.55, 5.5);
  claim(x, z, 2.6, 'roadside shrine');
  const rot = roadYaw + Math.PI / 2; // faces the road
  const P = local(x, z, rot);
  const y = minY(x, z, 0.9);
  batch.add(new THREE.BoxGeometry(1.5, 0.35, 1.1), 0x8d867b, { x, y: y + 0.12, z }, [0, rot, 0]);
  batch.add(new THREE.BoxGeometry(1.1, 0.25, 0.8), 0x9a9386, { x, y: y + 0.42, z }, [0, rot, 0]);
  const [nx, nz] = P(0, -0.1);
  batch.add(new THREE.BoxGeometry(0.85, 1.25, 0.55), 0x958e82, { x: nx, y: y + 1.15, z: nz }, [0, rot, 0]);
  batch.roof(1.05, 0.8, 0.45, 0x7a5a48, nx, y + 1.78, nz, rot + Math.PI / 2);
  for (const s of [-1, 1]) {
    const [mx, mz] = P(s * 0.36, 0.2);
    batch.add(new THREE.BoxGeometry(0.14, 1.1, 0.14), 0x8d867b, { x: mx, y: y + 1.15, z: mz }, [0, rot, 0]);
  }
  // the niche: a dark recess with a small carved figure
  const [rx, rz] = P(0, 0.19);
  batch.add(new THREE.BoxGeometry(0.5, 0.7, 0.04), 0x2a2420, { x: rx, y: y + 1.2, z: rz }, [0, rot, 0]);
  const [fx_, fz] = P(0, 0.12);
  batch.add(new THREE.CylinderGeometry(0.09, 0.14, 0.42, 7), 0xd8d0c0, { x: fx_, y: y + 1.07, z: fz });
  batch.add(new THREE.IcosahedronGeometry(0.08, 1), 0xd8d0c0, { x: fx_, y: y + 1.35, z: fz });
  // a wreath hung on the front
  const [wx, wz] = P(0, 0.3);
  batch.add(new THREE.TorusGeometry(0.17, 0.04, 4, 12), 0x4f7a34, { x: wx, y: y + 0.72, z: wz }, [0, rot, 0]);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const [px, pz] = local(wx, wz, rot)(Math.cos(a) * 0.17, 0.03);
    batch.add(new THREE.IcosahedronGeometry(0.035, 0), k % 2 ? 0xf2e7a0 : 0xe85a6a, {
      x: px,
      y: y + 0.72 + Math.sin(a) * 0.17,
      z: pz,
    });
  }
  // candles on the steps and the ground, a bowl of offerings
  const flames: THREE.Vector3[] = [];
  const candle = (lx: number, lz: number, ly: number, h: number) => {
    const [cx, cz] = P(lx, lz);
    batch.add(new THREE.CylinderGeometry(0.035, 0.04, h, 6), 0xf0e6d0, { x: cx, y: ly + h / 2, z: cz });
    flames.push(V(cx, ly + h + 0.01, cz));
  };
  candle(-0.38, 0.28, y + 0.55, 0.16);
  candle(-0.25, 0.32, y + 0.55, 0.1);
  candle(0.36, 0.3, y + 0.55, 0.13);
  candle(-0.6, 0.65, y + 0.3, 0.12);
  candle(0.62, 0.6, y + 0.3, 0.18);
  candle(0.7, 0.42, y + 0.3, 0.09);
  candleFlames(flames);
  const [ox, oz] = P(0.05, 0.3);
  batch.add(new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x8a6a48, {
    x: ox,
    y: y + 0.67,
    z: oz,
  });
  batch.add(new THREE.IcosahedronGeometry(0.06, 0), 0xc8342a, { x: ox - 0.03, y: y + 0.63, z: oz });
  batch.add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), 0xd4af37, { x: ox + 0.05, y: y + 0.62, z: oz + 0.03 });
  const [fl, fz2] = P(0, 0.9);
  flowers(fl, fz2, 14, 0.7);
  propBox(x, y + 0.6, z, 0.75, 0.6, 0.55, rot);
  GRASS_CLEAR.push({ x, z, r: 1.6 });
}

/** South-west of town: a tree that came down over an old track, half sawn through, the saw still in it. */
function fallenTree() {
  const x = -34,
    z = 118;
  claim(x, z, 7, 'fallen tree');
  const rot = 0.5;
  const P = local(x, z, rot);
  const [ax, az] = P(-5.5, 0),
    [bx, bz] = P(5.5, 0);
  const ya = gy(ax, az) + 0.95,
    yb = gy(bx, bz) + 0.45;
  const BARK = 0x5e4330;
  seg(batch, V(ax, ya, az), V(bx, yb, bz), 0.55, 0.38, BARK, 9);
  const yaw = Math.atan2(-(bz - az), bx - ax);
  const tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, Math.atan2(yb - ya, 11), 'YXZ'));
  staticBox((ax + bx) / 2, (ya + yb) / 2, (az + bz) / 2, 5.6, 0.5, 0.5, tq);
  // the root plate torn out of the ground, standing on edge, and the pit it left
  {
    const [rx, rz] = P(-6.0, 0),
      ry = gy(rx, rz);
    batch.add(
      lump(new THREE.CylinderGeometry(1.7, 1.7, 0.6, 10), 0.14, 2).rotateZ(Math.PI / 2),
      0x7a6046,
      { x: rx, y: ry + 1.2, z: rz },
      [0, rot, 0],
    );
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const [px, pz] = local(rx, rz, rot)(-0.35, Math.cos(a) * 1.5);
      seg(
        batch,
        V(px, ry + 1.2 + Math.sin(a) * 1.5, pz),
        V(px - 0.6, ry + 1.2 + Math.sin(a) * rr(1.8, 2.4), pz + Math.cos(a) * 0.5),
        0.09,
        0.02,
        0x4a3426,
        4,
      );
    }
    const [hx, hz] = P(-6.8, 0);
    batch.add(new THREE.CircleGeometry(1.4, 10).rotateX(-Math.PI / 2), 0x3e3024, {
      x: hx,
      y: gy(hx, hz) + 0.03,
      z: hz,
    });
    staticBox(rx, ry + 1.2, rz, 0.3, 1.5, 1.6, new THREE.Quaternion().setFromAxisAngle(UP, rot));
  }
  // dead branches at the crown end
  for (let k = 0; k < 6; k++) {
    const t = 0.55 + k * 0.08;
    const p = V(ax + (bx - ax) * t, ya + (yb - ya) * t, az + (bz - az) * t);
    const a = rot + (k % 2 ? 1 : -1) * rr(0.6, 1.2);
    seg(
      batch,
      p,
      p.clone().add(V(Math.sin(a) * rr(1.2, 2.2), rr(0.3, 1.4), Math.cos(a) * rr(1.2, 2.2))),
      0.12,
      0.03,
      BARK,
      5,
    );
  }
  // half-cut: the kerf, a crosscut saw standing in it, sawdust beneath
  const t = 0.3;
  const cut = V(ax + (bx - ax) * t, ya + (yb - ya) * t, az + (bz - az) * t);
  batch.add(
    new THREE.CylinderGeometry(0.565, 0.565, 0.05, 9).rotateZ(Math.PI / 2),
    0xc9a27a,
    { x: cut.x, y: cut.y, z: cut.z },
    [0, yaw, 0.0],
  );
  batch.add(new THREE.BoxGeometry(0.02, 0.24, 1.7), 0xb0b8bc, { x: cut.x, y: cut.y + 0.5, z: cut.z }, [0, yaw, 0]);
  for (const s of [-1, 1]) {
    const ex = cut.x + Math.sin(yaw + Math.PI / 2) * 0.95 * s * -1,
      ez = cut.z + Math.cos(yaw + Math.PI / 2) * 0.95 * s * -1;
    batch.add(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 5), WOOD_L, { x: ex, y: cut.y + 0.55, z: ez });
  }
  batch.add(
    new THREE.SphereGeometry(0.4, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
    0xd8b88a,
    { x: cut.x, y: gy(cut.x, cut.z), z: cut.z },
    undefined,
    { x: 1, y: 0.25, z: 1 },
  );
  // a sawhorse, cut rounds, an axe left in a stump
  const [sx, sz] = P(-1.5, 2.8),
    sy = gy(sx, sz);
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const [px, pz] = local(sx, sz, rot)(s * 0.55, e * 0.3);
      seg(
        batch,
        V(px, sy - 0.05, pz),
        V(sx + (px - sx) * 0.2, sy + 0.75, sz + (pz - sz) * 0.2),
        0.035,
        0.035,
        WOOD_D,
        4,
      );
    }
  batch.add(
    new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5).rotateZ(Math.PI / 2),
    WOOD_D,
    { x: sx, y: sy + 0.75, z: sz },
    [0, rot, 0],
  );
  batch.add(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 8).rotateZ(Math.PI / 2), BARK, { x: sx, y: sy + 0.98, z: sz }, [
    0,
    rot,
    0,
  ]);
  for (let k = 0; k < 4; k++) {
    const [px, pz] = P(rr(-3, 0), rr(3.6, 5));
    const r = rr(0.3, 0.45);
    batch.add(new THREE.CylinderGeometry(r, r, 0.4, 9), BARK, { x: px, y: gy(px, pz) + 0.2, z: pz });
    batch.add(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.02, 9), 0xc9a27a, {
      x: px,
      y: gy(px, pz) + 0.41,
      z: pz,
    });
  }
  const [kx, kz] = P(2.2, 3.2),
    ky = gy(kx, kz);
  batch.add(new THREE.CylinderGeometry(0.42, 0.48, 0.55, 9), BARK, { x: kx, y: ky + 0.27, z: kz });
  batch.add(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 9), 0xc9a27a, { x: kx, y: ky + 0.55, z: kz });
  batch.add(new THREE.BoxGeometry(0.06, 0.16, 0.3), 0x8a9094, { x: kx + 0.05, y: ky + 0.58, z: kz }, [0, rot, 0.2]);
  batch.add(
    new THREE.CylinderGeometry(0.025, 0.03, 0.85, 5),
    WOOD_L,
    { x: kx + 0.3, y: ky + 0.85, z: kz },
    [0, 0, -0.7],
  );
  propCyl(kx, ky + 0.27, kz, 0.28, 0.48);
  propBox(sx, sy + 0.5, sz, 0.6, 0.5, 0.3, rot);
}

/** By Millbrook: a field gone to seed and the scarecrow still on watch. */
function scarecrowField() {
  const x = 30,
    z = 148,
    rot = 0.2;
  claim(x, z, 8, 'scarecrow');
  const P = local(x, z, rot);
  // overgrown wheat: ragged rows of tall seed heads, gaps where it lodged
  for (let i = -6; i <= 6; i++)
    for (let j = -4; j <= 4; j++) {
      if (R() < 0.18) continue;
      const [px, pz] = P(i * 0.85 + rr(-0.25, 0.25), j * 0.95 + rr(-0.2, 0.2));
      const h = rr(0.9, 1.35);
      const lean = R() < 0.15 ? rr(0.6, 1.1) : rr(0, 0.25);
      const c = pk([HAY, HAY_D, 0xd2b45a, 0xc8a850, 0x9aa04a]);
      batch.add(new THREE.ConeGeometry(0.16, h, 5).translate(0, h / 2, 0), c, { x: px, y: gy(px, pz) - 0.05, z: pz }, [
        lean,
        R() * 6.28,
        rr(-0.1, 0.1),
      ]);
    }
  // a fence that's half down
  for (let i = 0; i < 7; i++) {
    const [px, pz] = P(-6.4 + i * 2.1, -4.9);
    const py = gy(px, pz);
    if (i === 3) {
      batch.add(new THREE.BoxGeometry(0.12, 0.12, 1.3), WOOD_D, { x: px, y: py + 0.06, z: pz }, [
        0,
        rot + 1.2,
        Math.PI / 2,
      ]);
      continue;
    }
    batch.add(new THREE.BoxGeometry(0.12, 1.2, 0.12), WOOD_D, { x: px, y: py + 0.5, z: pz }, [
      0,
      rot,
      i % 2 ? 0.12 : -0.05,
    ]);
    if (i < 6 && i !== 2)
      batch.add(
        new THREE.BoxGeometry(2.1, 0.08, 0.06),
        WOOD_L,
        { x: px + Math.cos(rot) * 1.05, y: py + 0.8, z: pz - Math.sin(rot) * 1.05 },
        [0, rot, i === 4 ? 0.3 : 0],
      );
  }
  // the scarecrow
  const y = gy(x, z);
  seg(batch, V(x, y - 0.3, z), V(x, y + 2.5, z), 0.06, 0.05, WOOD_D, 6);
  const [ax, az] = P(-0.9, 0),
    [bx, bz] = P(0.9, 0);
  seg(batch, V(ax, y + 1.85, az), V(bx, y + 1.9, bz), 0.04, 0.04, WOOD_D, 5);
  batch.add(new THREE.BoxGeometry(0.62, 0.8, 0.3), 0x4a5a7a, { x, y: y + 1.5, z }, [0, rot, 0.06]);
  batch.add(new THREE.BoxGeometry(0.2, 0.22, 0.32), 0x8a6a48, { x: x + 0.1, y: y + 1.35, z }, [0, rot, 0.2]); // a patch
  for (const s of [-1, 1]) {
    const [sx, sz] = P(s * 0.6, 0);
    batch.add(new THREE.BoxGeometry(0.55, 0.22, 0.24), 0x445272, { x: sx, y: y + 1.85, z: sz }, [0, rot, s * 0.05]);
    const [hx, hz] = P(s * 0.95, 0);
    for (let k = 0; k < 3; k++)
      batch.add(
        new THREE.ConeGeometry(0.04, 0.3, 4).rotateZ((-s * Math.PI) / 2),
        HAY,
        { x: hx, y: y + 1.8 + k * 0.05, z: hz },
        [rr(-0.4, 0.4), rot, rr(-0.3, 0.3)],
      );
  }
  for (let k = 0; k < 4; k++)
    batch.add(new THREE.ConeGeometry(0.04, 0.32, 4).rotateX(Math.PI), HAY, {
      x: x + rr(-0.2, 0.2),
      y: y + 1.05,
      z: z + rr(-0.1, 0.1),
    });
  batch.add(new THREE.IcosahedronGeometry(0.26, 1), 0xc8b08a, { x, y: y + 2.18, z }, [0.1, rot, 0.08], {
    x: 1,
    y: 1.1,
    z: 0.95,
  });
  const [ex, ez] = P(0, 0.22);
  for (const s of [-1, 1])
    batch.add(
      new THREE.BoxGeometry(0.06, 0.06, 0.04),
      0x1a1410,
      { x: ex + Math.cos(rot) * s * 0.09, y: y + 2.22, z: ez - Math.sin(rot) * s * 0.09 },
      [0, rot, 0],
    );
  batch.add(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 10), 0xb89a48, { x, y: y + 2.38, z }, [0.15, 0, 0.1]);
  batch.add(new THREE.ConeGeometry(0.2, 0.32, 8), 0xa88a40, { x, y: y + 2.55, z }, [0.15, 0, 0.1]);
  // a crow on the arm, unimpressed
  const [cx, cz] = P(0.7, 0);
  batch.add(new THREE.IcosahedronGeometry(0.1, 0), 0x1a1a1e, { x: cx, y: y + 2.02, z: cz }, undefined, {
    x: 1.4,
    y: 0.9,
    z: 0.8,
  });
  batch.add(new THREE.IcosahedronGeometry(0.06, 0), 0x1a1a1e, { x: cx + 0.1, y: y + 2.12, z: cz });
  batch.add(new THREE.ConeGeometry(0.02, 0.07, 4).rotateZ(-Math.PI / 2), 0x3a3020, {
    x: cx + 0.17,
    y: y + 2.12,
    z: cz,
  });
  propCyl(x, y + 1.1, z, 1.1, 0.25);
}

/** On the moor hill: a knight's cairn, a sword for a headstone, the helm left on the pommel. */
function knightsGrave() {
  const x = -142,
    z = -42;
  claim(x, z, 4, "knight's grave");
  const y = minY(x, z, 1.4);
  for (let k = 0; k < 14; k++) {
    const layer = k < 8 ? 0 : k < 12 ? 1 : 2;
    const a = (k / (layer === 0 ? 8 : 4)) * Math.PI * 2 + layer;
    const r = [1.05, 0.6, 0.15][layer];
    rock(
      batch,
      x + Math.cos(a) * r,
      y + 0.2 + layer * 0.35,
      z + Math.sin(a) * r * 1.4,
      rr(0.32, 0.45),
      pk([0x8b877c, 0x7d786e, 0x938d82]),
    );
  }
  staticBall(x, y - 0.6, z, 1.6);
  // the sword planted at the head, the helm hung on it
  smallSword(V(x, y + 0.6, z - 1.2), 0, 0.04, 1.15);
  helmet(x, y + 2.0, z - 1.16, 0.3, 0.12, 0);
  roundShield(x + 1.1, z - 0.9, y + 0.5, -0.8, 0.35, 0x3a4a6a, 0.45);
  // a pennant on a spear beside it, tattered
  seg(batch, V(x - 1.3, y - 0.2, z - 1.0), V(x - 1.35, y + 2.8, z - 1.0), 0.03, 0.025, WOOD_D, 5);
  batch.add(new THREE.ConeGeometry(0.05, 0.22, 4), 0x8a9094, { x: x - 1.35, y: y + 2.9, z: z - 1.0 });
  for (let i = 0; i < 3; i++)
    batch.add(
      new THREE.BoxGeometry(0.22, rr(0.5, 0.75), 0.02),
      pk([0x3a4a6a, 0x445272]),
      { x: x - 1.22 + i * 0.2, y: y + 2.35 - i * 0.04, z: z - 1.0 },
      [0, 0, rr(-0.1, 0.1)],
    );
  flowers(x, z + 0.5, 16, 1.8, [0xffffff, 0xf2e7a0, 0xb48ad8]);
  cache(x + 0.2, y + 0.6, z + 1.4, 'Pay your respects', coins(15, 0, 2));
}

// ---------------------------------------------------------------------------------------------

/** Call after buildSecrets() and before buildNature() and buildGrass() (and before batch.build()). */
export function buildLandmarks() {
  stones = new Batcher(stoneMaterial);
  emberheart();
  kingsfall();
  aqueduct();
  tower();
  loneOak();
  brokenCart();
  collapsedCamp();
  roadsideShrine();
  fallenTree();
  scarecrowField();
  knightsGrave();
  stones.build();
}

export function updateLandmarks(dt: number) {
  clock += dt;
  for (const a of anims) a(clock);
}
