import * as THREE from 'three';
import { scene } from '../core/engine';
import { staticCylinder } from '../core/physics';
import { sfx } from '../core/audio';
import { cullable } from '../core/cull';
import {
  CITY,
  CASTLE,
  LAKE,
  CAMP,
  KEEP_CLEAR,
  MARSH_WATER,
  heightAt,
  roadDistance,
  edgeRadius,
  distCity,
  distCastle,
  distLake,
} from '../world/layout';
import { reserve, isFree } from '../world/nature';
import { interactables, type Interactable } from './interact';
import { fx, glowSprite, damageNumber } from './fx';
import { addGold, gainXp } from './progress';
import { quest } from './story';
import { shards } from './shards';
import { game } from './state';
import { ui } from './ui';

/**
 * Emberlings: tiny ember spirits hiding all over the valley, a small reward for
 * poking at things. A mossy stone that glints now and then has one underneath; a
 * cairn with its top stone knocked off wants finishing. Every find is a little
 * chime and a sparkle, and every ten make the knight a bit hardier.
 */
export const SECRET_COUNT = 30;
type Kind = 'stone' | 'cairn';
interface Secret {
  kind: Kind;
  pos: THREE.Vector3;
  root: THREE.Group;
  part: THREE.Object3D;
  glint: THREE.Sprite | null;
  it: Interactable;
  found: boolean;
  t: number;
  phase: number;
}
export const secrets: Secret[] = [];

// a fixed seed: the same spots in every playthrough, so saves stay valid
function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function goodSpot(x: number, z: number) {
  const h = heightAt(x, z);
  if (h < MARSH_WATER + 0.45 || h > 16) return false;
  if (Math.hypot(x, z) > edgeRadius(x, z) - 42) return false;
  if (
    roadDistance(x, z) < 5 ||
    distCity(x, z) < CITY.r + 8 ||
    distCastle(x, z) < CASTLE.half + 8 ||
    distLake(x, z) < LAKE.r + 5
  )
    return false;
  if (Math.hypot(x - CAMP.x, z - CAMP.z) < 16) return false;
  if (!KEEP_CLEAR().every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 8)) return false;
  const slope =
    Math.abs(heightAt(x + 1.5, z) - heightAt(x - 1.5, z)) + Math.abs(heightAt(x, z + 1.5) - heightAt(x, z - 1.5));
  return slope < 1.1 && isFree(x, z, 3);
}

const STONE = new THREE.Color(0x8b877c),
  MOSS = new THREE.Color(0x5f7d38),
  LICHEN = new THREE.Color(0x9aa860);
function mossyRockGeo(r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const rnd = mulberry(seed);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.82 + rnd() * 0.3;
    p.setXYZ(i, v.x * k * 1.25, Math.max(v.y * k * 0.72, -r * 0.25), v.z * k);
  }
  const ng = g.toNonIndexed();
  ng.computeVertexNormals();
  const n = ng.attributes.normal,
    col = new Float32Array(n.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n.count; i += 3) {
    const up = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    c.copy(STONE)
      .lerp(up > 0.55 ? MOSS : up > 0.25 ? LICHEN : STONE, up > 0.25 ? 0.85 : 0)
      .offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
    for (let j = 0; j < 3; j++) c.toArray(col, (i + j) * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ng;
}
const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
const slabMat = new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: 0.9, flatShading: true });
const GLINT = new THREE.Color(2.6, 2.2, 1.4);
const SPIRIT = new THREE.Color(3.2, 1.6, 0.5);

function slab(r: number, h: number, seed: number) {
  const g = new THREE.CylinderGeometry(r * 0.92, r, h, 7);
  const rnd = mulberry(seed);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, p.getX(i) * (0.85 + rnd() * 0.3), p.getY(i), p.getZ(i) * (0.85 + rnd() * 0.3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, slabMat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function buildOne(i: number, kind: Kind, x: number, z: number, rnd: () => number) {
  const y = heightAt(x, z);
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = rnd() * Math.PI * 2;
  let part: THREE.Object3D;
  if (kind === 'stone') {
    // big enough to stand proud of the tall grass, round and mossy so it reads as "not a normal rock"
    const rock = new THREE.Mesh(mossyRockGeo(0.78, 97 + i * 13), rockMat);
    rock.castShadow = rock.receiveShadow = true;
    rock.position.y = 0.42;
    // pivot on one edge so lifting it tips it over
    const pivot = new THREE.Group();
    pivot.position.set(0.85, 0, 0);
    rock.position.x = -0.85;
    pivot.add(rock);
    root.add(pivot);
    part = pivot;
  } else {
    let h = 0;
    for (let k = 0; k < 4; k++) {
      const r = 0.68 - k * 0.11,
        th = 0.34 - k * 0.04;
      const s = slab(r, th, 311 + i * 7 + k);
      s.position.y = h + th / 2;
      s.rotation.y = rnd() * 3;
      h += th;
      root.add(s);
    }
    // the fallen capstone lies in the grass beside the stack
    const cap = slab(0.3, 0.22, 977 + i);
    cap.position.set(1.1, 0.3, 0.25);
    cap.rotation.z = 0.5;
    cap.userData.top = h;
    root.add(cap);
    part = cap;
    staticCylinder(x, y + 0.6, z, 0.6, 0.6);
  }
  const glint = glowSprite(GLINT, 0.5);
  glint.position.set(kind === 'stone' ? 0.1 : 1.1, kind === 'stone' ? 1.0 : 0.55, 0.2);
  glint.material.opacity = 0;
  root.add(glint);
  scene.add(root);
  cullable(root, 70);
  const pos = new THREE.Vector3(x, y, z);
  const s: Secret = {
    kind,
    pos,
    root,
    part,
    glint,
    found: false,
    t: -1,
    phase: rnd() * 10,
    it: null as unknown as Interactable,
  };
  s.it = {
    pos,
    radius: 2.3,
    label: kind === 'stone' ? 'Lift the mossy stone' : 'Finish the cairn',
    enabled: true,
    use: () => reveal(s, i),
  };
  interactables.push(s.it);
  secrets.push(s);
}

/** Call before buildNature(), so trees and rocks keep clear of the spots. */
export function buildSecrets() {
  const rnd = mulberry(20261218);
  const taken: { x: number; z: number }[] = [];
  const near = (x: number, z: number, d: number) => taken.some((p) => Math.hypot(p.x - x, p.z - z) < d);
  for (let tries = 0; tries < 6000 && taken.length < SECRET_COUNT; tries++) {
    const x = (rnd() * 2 - 1) * 320,
      z = (rnd() * 2 - 1) * 320;
    if (!goodSpot(x, z) || near(x, z, 38)) continue;
    if (shards.some((sh) => Math.hypot(sh.pos.x - x, sh.pos.z - z) < 20)) continue;
    taken.push({ x, z });
    reserve(x, z, 2.5);
    buildOne(taken.length - 1, rnd() < 0.62 ? 'stone' : 'cairn', x, z, rnd);
  }
}

const foundCount = () => secrets.filter((s) => s.found).length;

function settle(s: Secret) {
  if (s.kind === 'stone') {
    s.part.rotation.z = -2.2;
    s.part.position.y = 0.05;
  } else {
    s.part.position.set(0, s.part.userData.top + 0.11, 0);
    s.part.rotation.set(0, 0.6, 0);
  }
  if (s.glint) s.glint.visible = false;
}

function reveal(s: Secret, i: number) {
  if (s.found) return;
  s.found = true;
  s.it.enabled = false;
  s.t = 0;
  quest.secrets |= 1 << i;
  sfx.pick();
}

/** Marks spirits already found in a loaded save (rewards were saved with the stats). */
export function restoreSecrets() {
  secrets.forEach((s, i) => {
    if (quest.secrets & (1 << i)) {
      s.found = true;
      s.it.enabled = false;
      settle(s);
    }
  });
}

const spirits: { g: THREE.Group; t: number; from: THREE.Vector3 }[] = [];
const MILESTONES: Record<number, [string, () => void]> = {
  10: [
    '+12 max health',
    () => {
      game.player.maxHp += 12;
      game.player.heal(12);
    },
  ],
  20: [
    '+12 max health',
    () => {
      game.player.maxHp += 12;
      game.player.heal(12);
    },
  ],
  30: [
    'Friend of the Emberlings · +400 gold',
    () => {
      addGold(400);
    },
  ],
};

function release(s: Secret) {
  const g = new THREE.Group();
  const core = glowSprite(SPIRIT, 0.9);
  const heart = glowSprite(new THREE.Color(4, 3.4, 2.2), 0.3);
  g.add(core, heart);
  const from = s.pos.clone().add(new THREE.Vector3(0, s.kind === 'stone' ? 0.3 : 0.9, 0));
  g.position.copy(from);
  scene.add(g);
  spirits.push({ g, t: 0, from });
  fx.burst(from, SPIRIT, 18, 3, 0.1, -1);
  sfx.chime();
  const n = foundCount();
  damageNumber(from.clone().add(new THREE.Vector3(0, 1.4, 0)), 'Emberling!', 'heal');
  addGold(15);
  gainXp(25);
  const m = MILESTONES[n];
  if (m) {
    m[1]();
    ui.banner(`${n} Emberlings found`, m[0]);
  } else ui.toast(`An Emberling! ${n} of ${SECRET_COUNT} found`);
}

let clock = 0;
export function updateSecrets(dt: number) {
  clock += dt;
  const p = game.player?.position;
  for (const s of secrets) {
    if (!s.found) {
      // a glint every few seconds, only when you're near enough to care
      if (s.glint && p && Math.abs(s.pos.x - p.x) < 45 && Math.abs(s.pos.z - p.z) < 45) {
        const c = (clock + s.phase) % 3.4;
        const k = c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
        s.glint.material.opacity = k;
        s.glint.scale.setScalar(0.25 + k * 0.45);
        s.glint.material.rotation = clock * 2;
      }
      continue;
    }
    if (s.t < 0) continue;
    s.t += dt;
    const k = Math.min(1, s.t / 0.55);
    const e = 1 - Math.pow(1 - k, 3);
    if (s.kind === 'stone') {
      s.part.rotation.z = -2.2 * e;
      s.part.position.y = Math.sin(k * Math.PI) * 0.25 + 0.05 * e;
    } else {
      const top = s.part.userData.top + 0.11;
      s.part.position.set(1.1 * (1 - e), 0.3 + (top - 0.3) * e + Math.sin(k * Math.PI) * 0.5, 0.25 * (1 - e));
      s.part.rotation.set(0, 0.6 * e, 0.5 * (1 - e));
    }
    if (s.glint) s.glint.visible = false;
    if (k >= 1) {
      s.t = -1;
      release(s);
    }
  }
  // freed spirits bob up, circle once, and wink out in a puff of embers
  for (let i = spirits.length - 1; i >= 0; i--) {
    const sp = spirits[i];
    sp.t += dt;
    const a = sp.t * 5;
    const rise = Math.min(1, sp.t / 1.6);
    sp.g.position.set(
      sp.from.x + Math.cos(a) * 0.5 * rise,
      sp.from.y + rise * 2.2 + Math.sin(sp.t * 9) * 0.08,
      sp.from.z + Math.sin(a) * 0.5 * rise,
    );
    sp.g.scale.setScalar(1 + Math.sin(sp.t * 14) * 0.08);
    if (Math.random() < dt * 20) fx.ember(sp.g.position.clone());
    if (sp.t > 2.1) {
      fx.burst(sp.g.position, SPIRIT, 26, 4, 0.12, -1);
      scene.remove(sp.g);
      spirits.splice(i, 1);
    }
  }
}

export const secretsFound = foundCount;
