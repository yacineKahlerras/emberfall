import * as THREE from 'three';
import { scene } from '../core/engine';
import { daylight } from '../world/atmosphere';
import { CITY, heightAt } from '../world/layout';
import { interiors } from '../world/interiors';
import { glowSprite } from './fx';
import { game } from './state';

/**
 * The town's day: when villagers go home, who drinks at the tavern, who warms their hands at the
 * plaza brazier, and the night watch. Also the small world-space props the routines need: hand lanterns,
 * speech bubbles ("barks") and the sleeper's "z z".
 *
 * Time is daylight.time (solar: 0.25 sunrise, 0.5 noon, 0.75 sunset).
 */

// ---------- clock ----------
export const clockNow = () => daylight.time;
/** t inside the window [a, b), which may wrap through midnight. */
export const inWindow = (t: number, a: number, b: number) => (a <= b ? t >= a && t < b : t >= a || t < b);
/** Evening and night: lanterns lit, braziers burning. */
export const lampsLit = (t = daylight.time) => inWindow(t, 0.742, 0.262);
/** Deep night: camps sleep. */
export const sleepTime = (t = daylight.time) => inWindow(t, 0.79, 0.235);

let lastT = -1,
  lastFrame = -1,
  jumped = false;
/** True on a frame where the clock jumped (setTime, loading a save): routines snap instead of walking. */
export function clockJumped() {
  if (game.time !== lastFrame) {
    lastFrame = game.time;
    const t = daylight.time;
    const d = Math.abs(t - lastT);
    jumped = lastT >= 0 && Math.min(d, 1 - d) > 0.004;
    lastT = t;
  }
  return jumped;
}

// ---------- routines ----------
export type Role = 'home' | 'tavern' | 'fire' | 'sitter' | 'watch' | 'lantern';
export type Plan = 'day' | 'home' | 'tavern' | 'fire' | 'seat' | 'patrol';
export interface Routine {
  role: Role;
  /** carries a lantern after dark */
  lantern: boolean;
  /** index into townDoors() */
  door: number;
  /** index among the tavern / fire group */
  slot: number;
  leave: number;
  back: number;
  fireEnd: number;
}
let rid = 0;
/** A villager's routine. Leave / return times are spread a little per person so the plaza empties gradually. */
export function routine(role: Role, opts: { lantern?: boolean; door?: number; slot?: number } = {}): Routine {
  const k = (rid++ * 0.618034) % 1;
  return {
    role,
    lantern: !!opts.lantern,
    door: opts.door ?? -1,
    slot: opts.slot ?? 0,
    leave: role === 'watch' ? 0.744 : 0.746 + k * 0.03,
    back: role === 'watch' ? 0.266 : 0.252 + ((k * 7.3) % 1) * 0.022,
    fireEnd: 0.792 + k * 0.014,
  };
}
export function planFor(r: Routine, t = daylight.time): Plan {
  switch (r.role) {
    case 'home':
      return inWindow(t, r.leave, r.back) ? 'home' : 'day';
    case 'tavern':
      return inWindow(t, r.leave, r.back) ? 'tavern' : 'day';
    case 'fire':
      return inWindow(t, r.leave, r.fireEnd) ? 'fire' : inWindow(t, r.fireEnd, r.back) ? 'home' : 'day';
    case 'sitter':
      return inWindow(t, r.leave, r.back) ? 'seat' : 'day';
    case 'watch':
      return inWindow(t, r.leave, r.back) ? 'patrol' : 'home';
    default:
      return 'day';
  }
}

// ---------- town anchors ----------
const C = CITY;
const V = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);
const polar = (a: number, r: number) => V(C.x + Math.cos(a) * r, C.z + Math.sin(a) * r);
export interface Door {
  a: number;
  /** in the street before the house */ street: THREE.Vector3;
  front: THREE.Vector3;
  /** behind the door, inside the walls */ inside: THREE.Vector3;
}
let doors: Door[] | null = null;
/**
 * The inner ring of plaza houses (same angles as town.ts buildTown): their doors face the fountain.
 * The radius varies a little per house, so "inside" is deep enough to be behind every wall.
 */
export function townDoors() {
  if (doors) return doors;
  const gaps = [-Math.PI / 2, Math.PI / 2, Math.PI - 0.5, -0.3];
  const planters = [0.55, 2.6, 3.7, 5.3];
  const near = (a: number, b: number, w: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < w;
  doors = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + 0.1;
    if (gaps.some((g) => near(a, g, 0.3)) || i === 5 || i === 2 || planters.some((p) => near(a, p, 0.12))) continue;
    doors.push({ a, street: polar(a, 17.2), front: polar(a, 21.0), inside: polar(a, 24.4) });
  }
  return doors;
}
/** The door nearest a point (for picking a villager's home). */
export function nearestDoor(x: number, z: number, skip = -1) {
  const ds = townDoors();
  let best = 0,
    bd = Infinity;
  ds.forEach((d, i) => {
    if (i === skip) return;
    const dd = (d.front.x - x) ** 2 + (d.front.z - z) ** 2;
    if (dd < bd) {
      bd = dd;
      best = i;
    }
  });
  return best;
}

/** Ember & Anvil: the path in, and standing spots round the rug for an evening crowd. */
export function tavernAnchors() {
  const it = interiors.find((i) => i.name === 'The Ember & Anvil');
  if (!it) return null;
  const c = Math.cos(it.rot),
    s = Math.sin(it.rot);
  const W = (lx: number, lz: number) => {
    const x = it.x + lx * c + lz * s,
      z = it.z - lx * s + lz * c;
    return new THREE.Vector3(x, heightAt(x, z) + 0.12, z);
  };
  const out = W(0, it.hd + 1.7);
  out.y -= 0.12;
  const center = W(-0.15, 0.45);
  const spots = [
    [-0.95, 0.75],
    [0.6, 1.05],
    [0.45, -0.25],
    [-0.85, -0.2],
  ].map(([x, z]) => W(x, z));
  return {
    street: polar(Math.atan2(it.z - C.z, it.x - C.x), 17.2),
    out,
    door: W(0, it.hd - 0.7),
    mid: W(0.1, 2.4),
    center,
    spots,
    hw: it.hw,
    hd: it.hd,
    it,
  };
}

/** Indoor floors sit a little above the terrain. */
export function floorAt(x: number, z: number) {
  let y = heightAt(x, z);
  for (const it of interiors) {
    const dx = x - it.x,
      dz = z - it.z,
      c = Math.cos(it.rot),
      s = Math.sin(it.rot);
    const lx = dx * c - dz * s,
      lz = dx * s + dz * c;
    if (Math.abs(lx) < it.hw - 0.1 && Math.abs(lz) < it.hd - 0.1) {
      y += 0.12;
      break;
    }
  }
  return y;
}

/** Route around the fountain basin when a straight walk would cross it. */
export function detour(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3[]) {
  const ax = a.x - C.x,
    az = a.z - C.z,
    bx = b.x - C.x,
    bz = b.z - C.z;
  const dx = bx - ax,
    dz = bz - az,
    L2 = dx * dx + dz * dz;
  const u = L2 > 1e-6 ? Math.max(0, Math.min(1, -(ax * dx + az * dz) / L2)) : 0;
  const px = ax + dx * u,
    pz = az + dz * u,
    d = Math.hypot(px, pz);
  if (d > 6) return;
  let nx = px,
    nz = pz;
  if (d < 0.3) {
    nx = -dz;
    nz = dx;
  }
  const n = Math.hypot(nx, nz) || 1;
  // two points round the rim, so the walk curves rather than kinks
  const a0 = Math.atan2(nz / n, nx / n);
  const aa = Math.atan2(az, ax),
    ab = Math.atan2(bz, bx);
  const mid1 = a0 + Math.atan2(Math.sin(aa - a0), Math.cos(aa - a0)) * 0.45;
  const mid2 = a0 + Math.atan2(Math.sin(ab - a0), Math.cos(ab - a0)) * 0.45;
  out.push(polar(mid1, 7.2), polar(mid2, 7.2));
}

// ---------- plaza brazier ----------
export const BRAZIER = V(C.x - 2.9, C.z - 6.9);
/** Where the evening crowd stands round the brazier, facing it. */
export const fireSpots = [0.0, 1.25, -1.25, 2.25, -2.3].map((a) =>
  V(BRAZIER.x + Math.cos(a) * 1.9, BRAZIER.z + Math.sin(a) * 1.9),
);
/** A log seat west of the brazier, facing it. */
export const FIRE_LOG = { x: BRAZIER.x - 1.75, z: BRAZIER.z, yaw: Math.PI / 2 };
/** The night watch: round the plaza ring and up the north street. */
export function watchRoute() {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) pts.push(polar(-Math.PI / 2 + 0.35 + (i / 10) * Math.PI * 2, 17));
  pts.push(polar(-Math.PI / 2, 18), polar(-Math.PI / 2, 31), polar(-Math.PI / 2 + 0.06, 19));
  return pts;
}

let brazier: { flame: THREE.Group; glow: THREE.Sprite; light: THREE.PointLight; k: number } | null = null;
export function buildBrazier() {
  const { x, z } = BRAZIER,
    y = heightAt(x, z);
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2a2a, roughness: 0.7, metalness: 0.5, flatShading: true });
  const g = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.35, 10, 1, true), iron);
  bowl.position.y = 0.95;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), iron);
  base.position.y = 0.78;
  g.add(bowl, base);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.95, 5), iron);
    leg.position.set(Math.cos(a) * 0.36, 0.45, Math.sin(a) * 0.36);
    leg.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
    g.add(leg);
  }
  const coals = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.4, 0.08, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.45, 0.1), toneMapped: false }),
  );
  coals.position.y = 1.06;
  g.add(coals);
  for (const m of g.children) {
    m.castShadow = true;
  }
  g.position.set(x, y, z);
  scene.add(g);
  // the fire itself, lit after dark
  const flame = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.34, 0.95, 7),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.55, 0.12), toneMapped: false }),
  );
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.6, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.05, 0.3), toneMapped: false }),
  );
  outer.position.y = 0.47;
  inner.position.y = 0.32;
  flame.add(outer, inner);
  flame.position.set(x, y + 1.08, z);
  scene.add(flame);
  const glow = glowSprite(new THREE.Color(0.8, 0.36, 0.12), 2.2);
  glow.position.set(x, y + 1.5, z);
  scene.add(glow);
  const light = new THREE.PointLight(0xff9a48, 0, 14, 1.6);
  light.position.set(x, y + 1.9, z);
  scene.add(light);
  // log seat
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 1.7, 8).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95, flatShading: true }),
  );
  log.position.set(FIRE_LOG.x, heightAt(FIRE_LOG.x, FIRE_LOG.z) + 0.2, FIRE_LOG.z);
  log.castShadow = log.receiveShadow = true;
  scene.add(log);
  brazier = { flame, glow, light, k: lampsLit() ? 1 : 0 };
}

// ---------- once-a-frame upkeep (driven from Npc / Enemy updates, so main.ts needn't know) ----------
let tickFrame = -1;
export function tickLife(dt: number) {
  if (game.time === tickFrame) return;
  tickFrame = game.time;
  if (brazier) {
    const want = lampsLit() ? 1 : 0;
    brazier.k += (want - brazier.k) * Math.min(1, dt * (clockJumped() ? 99 : 0.8));
    const k = brazier.k,
      f = 0.85 + Math.sin(game.time * 13) * 0.08 + Math.sin(game.time * 7.7) * 0.07;
    brazier.flame.visible = k > 0.02;
    brazier.flame.scale.set(k, k * f, k);
    brazier.flame.rotation.y = game.time * 2;
    brazier.glow.visible = k > 0.02;
    brazier.glow.material.opacity = k * (0.35 + f * 0.15);
    brazier.light.intensity = k * 7 * f;
  }
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    b.life -= dt;
    const age = b.max - b.life;
    if (b.life <= 0 || !b.follow.parent) {
      scene.remove(b.sprite);
      bubbles.splice(i, 1);
      continue;
    }
    b.follow.getWorldPosition(b.sprite.position);
    b.sprite.position.y += b.y + Math.min(1, age * 4) * 0.12;
    const a = Math.min(1, age * 5, b.life * 2.5);
    b.sprite.material.opacity = a;
    const pop = age < 0.25 ? 0.75 + (age / 0.25) * 0.25 : 1;
    b.sprite.scale.set(b.w * pop, b.h * pop, 1);
  }
}

// ---------- speech bubbles ----------
const texCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();
function textTexture(text: string, style: 'bubble' | 'zz') {
  const key = style + text;
  const hit = texCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d')!;
  const font = style === 'zz' ? 'italic 700 56px Georgia, serif' : '600 34px Georgia, "Times New Roman", serif';
  ctx.font = font;
  const tw = Math.ceil(ctx.measureText(text).width);
  const padX = style === 'zz' ? 8 : 26,
    h = style === 'zz' ? 72 : 76;
  cv.width = tw + padX * 2;
  cv.height = h + (style === 'bubble' ? 16 : 0);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (style === 'bubble') {
    const w = cv.width,
      r = 22;
    ctx.fillStyle = 'rgba(246, 236, 212, 0.94)';
    ctx.strokeStyle = 'rgba(70, 48, 30, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r, 2);
    ctx.lineTo(w - r, 2);
    ctx.quadraticCurveTo(w - 2, 2, w - 2, r);
    ctx.lineTo(w - 2, h - r);
    ctx.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
    ctx.lineTo(w / 2 + 12, h - 2);
    ctx.lineTo(w / 2, h + 13);
    ctx.lineTo(w / 2 - 10, h - 2);
    ctx.lineTo(r, h - 2);
    ctx.quadraticCurveTo(2, h - 2, 2, h - r);
    ctx.lineTo(2, r);
    ctx.quadraticCurveTo(2, 2, r, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a2616';
    ctx.fillText(text, w / 2, h / 2 + 1);
  } else {
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(20, 24, 40, 0.55)';
    ctx.strokeText(text, cv.width / 2, h / 2);
    ctx.fillStyle = '#e8eeff';
    ctx.fillText(text, cv.width / 2, h / 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const out = { tex, aspect: cv.width / cv.height };
  texCache.set(key, out);
  return out;
}

/** ---- a11y hook (pause menu): speech-bubble size; bigger bubbles also stay up a little longer. */
export const barkStyle = { scale: 1 };
interface Bubble {
  sprite: THREE.Sprite;
  follow: THREE.Object3D;
  y: number;
  life: number;
  max: number;
  w: number;
  h: number;
}
const bubbles: Bubble[] = [];
/** A short line of speech over someone's head (world space; faces the camera). */
export function bark(follow: THREE.Object3D, text: string, y = 2.25, life = 3.2) {
  for (const b of bubbles) if (b.follow === follow) b.life = Math.min(b.life, 0.2); // replace their last line
  const { tex, aspect } = textTexture(text, 'bubble');
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
  );
  sprite.renderOrder = 12;
  const h = 0.46 * barkStyle.scale; // ---- a11y hook
  life *= 1 + (barkStyle.scale - 1) * 0.6;
  sprite.center.set(0.5, 0);
  scene.add(sprite);
  bubbles.push({ sprite, follow, y, life, max: life, w: h * aspect, h });
  tickFrame = -1;
}
let lastBark = -99;
/** Global pacing so barks never pile up: true if someone may speak now. */
export function mayBark(gap = 4) {
  if (game.time - lastBark < gap) return false;
  lastBark = game.time;
  return true;
}

/** A floating "z z" for a sleeper: call update(visible) each frame. */
export class Snore {
  private sprites: THREE.Sprite[] = [];
  private t = Math.random() * 3;
  constructor() {
    const { tex, aspect } = textTexture('z', 'zz');
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
      );
      s.scale.set(0.22 * aspect, 0.22, 1);
      s.renderOrder = 11;
      s.visible = false;
      this.sprites.push(s);
    }
  }
  update(dt: number, at: THREE.Vector3 | null) {
    this.t += dt;
    this.sprites.forEach((s, i) => {
      if (!at) {
        if (s.parent) s.removeFromParent();
        return;
      }
      if (!s.parent) scene.add(s);
      // each z drifts up and sideways, growing, then fades; staggered
      const u = (this.t * 0.42 + i / 3) % 1;
      s.visible = true;
      s.position.set(at.x + Math.sin(u * 5 + i) * 0.12 + u * 0.28, at.y + u * 0.75, at.z);
      const sc = 0.16 + u * 0.2;
      const tex = s.material.map!.image as HTMLCanvasElement;
      s.scale.set(sc * (tex.width / tex.height), sc, 1);
      s.material.opacity = Math.min(1, u * 5, (1 - u) * 2.5) * 0.9;
    });
  }
}

// ---------- hand lantern ----------
const lanternGeo = {
  frame: new THREE.BoxGeometry(0.17, 0.05, 0.17),
  glass: new THREE.BoxGeometry(0.12, 0.17, 0.12),
  ring: new THREE.TorusGeometry(0.045, 0.012, 4, 8),
};
const lanternMats = {
  frame: new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.6, metalness: 0.6 }),
  glass: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.5, 0.9), toneMapped: false }),
};
/** A small lantern carried in a hand (positioned each frame; hangs straight down). */
export class Lantern {
  root = new THREE.Group();
  private glow: THREE.Sprite;
  private sway = 0;
  private swayV = 0;
  private last = new THREE.Vector3();
  constructor() {
    const top = new THREE.Mesh(lanternGeo.frame, lanternMats.frame);
    top.position.y = -0.1;
    const bottom = new THREE.Mesh(lanternGeo.frame, lanternMats.frame);
    bottom.position.y = -0.32;
    const glass = new THREE.Mesh(lanternGeo.glass, lanternMats.glass);
    glass.position.y = -0.21;
    const ring = new THREE.Mesh(lanternGeo.ring, lanternMats.frame);
    ring.position.y = -0.04;
    this.glow = glowSprite(new THREE.Color(1.5, 0.85, 0.35), 1.5);
    this.glow.position.y = -0.21;
    this.root.add(top, bottom, glass, ring, this.glow);
  }
  /** Hang from `hand` (or hide with null). */
  update(dt: number, hand: THREE.Object3D | null, lit: boolean) {
    if (!hand || !lit) {
      if (this.root.parent) this.root.removeFromParent();
      return;
    }
    if (!this.root.parent) {
      scene.add(this.root);
      hand.getWorldPosition(this.last);
    }
    hand.getWorldPosition(this.root.position);
    this.root.position.y -= 0.06;
    // a pendulum pushed by the hand's motion
    const vx = (this.root.position.x - this.last.x) / Math.max(dt, 1e-3);
    this.last.copy(this.root.position);
    this.swayV += (-this.sway * 40 - this.swayV * 5 - vx * 0.6) * Math.min(dt, 0.05);
    this.sway += this.swayV * Math.min(dt, 0.05);
    this.root.rotation.z = Math.max(-0.5, Math.min(0.5, this.sway));
    this.glow.material.opacity = 0.75 + Math.sin(game.time * 11 + this.root.id) * 0.08;
  }
}
