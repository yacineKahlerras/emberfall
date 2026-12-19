import * as THREE from 'three';
import { waterDepthAt } from '../core/surface';
import { rumble } from '../core/input';
import { camera, scene } from '../core/engine';
import { RAPIER, world, charController, isScenery } from '../core/physics';
import { sfx, music } from '../core/audio';
import { angleDelta, clamp, damp, range, rng, pick } from '../core/math';
import { Humanoid, IDLE_POSE, SWINGS, samplePose, type Pose, type SwingName, type Look } from './humanoid';
import { WolfModel, SpiderModel, type BeastMode } from './beasts';
import {
  fx,
  damageNumber,
  feel,
  shockwave,
  telegraph,
  flashLight,
  glint,
  GLINT,
  GLINT_RED,
  FIRE,
  VENOM,
  ARCANE,
  FROST,
} from '../game/fx';
import { dropOrb, dropGold } from '../game/combat';
import { BOUNTY, gainXp } from '../game/progress';
import { spawnProjectile, lob, leadTarget } from '../game/projectiles';
import { game, type HitInfo, type Hittable } from '../game/state';
import { BANDITS, heightAt } from '../world/layout';
import { fireSpots, flame } from '../world/structures';
import { bark, clockJumped, mayBark, sleepTime, Snore, tickLife } from '../game/schedule';

export type Kind =
  | 'slime'
  | 'skeleton'
  | 'shieldSkel'
  | 'archer'
  | 'mage'
  | 'wolf'
  | 'spider'
  | 'spiderling'
  | 'golem'
  | 'treant'
  | 'brood'
  | 'bandit'
  | 'banditArcher'
  | 'chief'
  | 'ghoul'
  | 'wraith'
  | 'lich';

interface Def {
  hp: number;
  speed: number;
  aggro: number;
  leash: number;
  range: number;
  radius: number;
  halfH: number;
  height: number;
  respawn: number;
  poise: number; // chance to shrug off a flinch (bosses: 1)
  keep?: [number, number]; // ranged: preferred distance band
  boss?: [string, string]; // name, subtitle
}
const DEFS: Record<Kind, Def> = {
  slime: {
    hp: 34,
    speed: 3.4,
    aggro: 13,
    leash: 34,
    range: 2.4,
    radius: 0.55,
    halfH: 0.05,
    height: 1.1,
    respawn: 22,
    poise: 0,
  },
  skeleton: {
    hp: 62,
    speed: 3.9,
    aggro: 17,
    leash: 40,
    range: 2.3,
    radius: 0.38,
    halfH: 0.5,
    height: 1.9,
    respawn: 40,
    poise: 0,
  },
  shieldSkel: {
    hp: 80,
    speed: 3.4,
    aggro: 16,
    leash: 40,
    range: 2.3,
    radius: 0.42,
    halfH: 0.5,
    height: 1.9,
    respawn: 45,
    poise: 0.4,
  },
  archer: {
    hp: 44,
    speed: 3.6,
    aggro: 24,
    leash: 40,
    range: 20,
    radius: 0.36,
    halfH: 0.5,
    height: 1.9,
    respawn: 40,
    poise: 0,
    keep: [8, 17],
  },
  mage: {
    hp: 58,
    speed: 3.2,
    aggro: 22,
    leash: 36,
    range: 16,
    radius: 0.38,
    halfH: 0.5,
    height: 1.95,
    respawn: 50,
    poise: 0.2,
    keep: [7, 13],
  },
  wolf: {
    hp: 46,
    speed: 7.2,
    aggro: 20,
    leash: 45,
    range: 2.0,
    radius: 0.5,
    halfH: 0.12,
    height: 1.1,
    respawn: 35,
    poise: 0,
  },
  spider: {
    hp: 52,
    speed: 5.0,
    aggro: 16,
    leash: 34,
    range: 2.2,
    radius: 0.6,
    halfH: 0.08,
    height: 0.9,
    respawn: 35,
    poise: 0.1,
  },
  spiderling: {
    hp: 16,
    speed: 6.0,
    aggro: 30,
    leash: 60,
    range: 1.4,
    radius: 0.32,
    halfH: 0.02,
    height: 0.5,
    respawn: 0,
    poise: 0,
  },
  golem: {
    hp: 700,
    speed: 3.0,
    aggro: 18,
    leash: 45,
    range: 4.6,
    radius: 1.05,
    halfH: 1.25,
    height: 4.6,
    respawn: 0,
    poise: 1,
    boss: ['The Stone Warden', 'Guardian of Ravenhold'],
  },
  treant: {
    hp: 820,
    speed: 2.6,
    aggro: 20,
    leash: 40,
    range: 5.0,
    radius: 1.3,
    halfH: 1.5,
    height: 6.4,
    respawn: 0,
    poise: 1,
    boss: ['Old Mossroot', 'Heart of the Whispering Woods'],
  },
  bandit: {
    hp: 70,
    speed: 4.2,
    aggro: 15,
    leash: 38,
    range: 2.3,
    radius: 0.38,
    halfH: 0.5,
    height: 1.85,
    respawn: 1,
    poise: 0.1,
  },
  banditArcher: {
    hp: 48,
    speed: 3.8,
    aggro: 22,
    leash: 38,
    range: 20,
    radius: 0.36,
    halfH: 0.5,
    height: 1.85,
    respawn: 1,
    poise: 0,
    keep: [8, 16],
  },
  ghoul: {
    hp: 54,
    speed: 4.9,
    aggro: 14,
    leash: 36,
    range: 2.1,
    radius: 0.36,
    halfH: 0.45,
    height: 1.6,
    respawn: 1,
    poise: 0,
  },
  wraith: {
    hp: 64,
    speed: 3.6,
    aggro: 20,
    leash: 40,
    range: 15,
    radius: 0.38,
    halfH: 0.5,
    height: 2.0,
    respawn: 1,
    poise: 0.3,
    keep: [6, 12],
  },
  chief: {
    hp: 600,
    speed: 4.1,
    aggro: 16,
    leash: 34,
    range: 2.9,
    radius: 0.55,
    halfH: 0.62,
    height: 2.35,
    respawn: 0,
    poise: 1,
    boss: ['Varg Redcap', 'Chief of the Redcap Bandits'],
  },
  lich: {
    hp: 920,
    speed: 2.6,
    aggro: 18,
    leash: 30,
    range: 14,
    radius: 0.6,
    halfH: 0.7,
    height: 2.7,
    respawn: 0,
    poise: 1,
    keep: [5, 12],
    boss: ['The Hollow King', 'Lord of the Drowned Chapel'],
  },
  brood: {
    hp: 640,
    speed: 5.2,
    aggro: 20,
    leash: 40,
    range: 4.2,
    radius: 1.5,
    halfH: 0.4,
    height: 2.6,
    respawn: 0,
    poise: 1,
    boss: ['The Broodmother', 'Queen of Thornwood'],
  },
};

const CULL = 85;
let fightKills = 0; // kills in the current skirmish
/** Fallen enemies come back after this long, and only while the player is far from their post. */
const RESPAWN_AFTER = 600;
const RESPAWN_FAR = 80;
/** Praying at a shrine wakes the fallen: every camp refills once the player is away from it. */
/** Attack tokens: only a couple of melee foes swing at once; the rest circle and wait their turn. */
const MELEE_TOKENS = 2;
function meleeAttackers(except: Enemy) {
  let n = 0;
  for (const e of game.enemies)
    if (e !== except && e.alive && !e.isBoss && !e.def.keep && (e.state === 'windup' || e.state === 'strike')) n++;
  return n;
}

export function resetCamps() {
  for (const e of game.enemies) e.markReset();
}
type State =
  | 'idle'
  | 'alert'
  | 'intro'
  | 'rise'
  | 'chase'
  | 'windup'
  | 'strike'
  | 'recover'
  | 'hurt'
  | 'stagger'
  | 'search'
  | 'return'
  | 'dead'
  | 'dormant';

interface Atk {
  id: string;
  swing?: SwingName; // humanoid pose track
  min: number;
  max: number; // distance band where this attack is chosen
  weight: number;
  cd: number;
  windup: number;
  strike: number;
  recover: number;
  peak?: number;
  hitU?: number; // where in the swing the windup ends and the blade connects
  track?: number; // turn rate while winding up
  lunge?: number; // forward speed during the strike
  hop?: number; // vertical speed at strike start (pounces)
  phase2?: boolean; // only once the boss is enraged
  danger?: boolean; // can't be blocked or parried: a red glint instead of a gold one
  next?: string; // chain straight into another attack
  start?(e: Enemy): void; // windup begins
  hit?(e: Enemy): void; // the attack lands
  during?(e: Enemy, dt: number): void; // every strike frame
}

// ---------- helpers ----------
const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
/** True if nothing solid (walls, rocks, hills, trees) blocks the view between two points. */
export function lineOfSight(a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = d.length();
  if (len < 0.5) return true;
  d.divideScalar(len);
  ray.origin = { x: a.x, y: a.y, z: a.z };
  ray.dir = { x: d.x, y: d.y, z: d.z };
  const hit = world.castRay(ray, len - 0.4, true, undefined, undefined, undefined, undefined, isScenery);
  return !hit;
}

function melee(e: Enemy, dmg: number, reach: number, arc = 1.2, unblockable = false) {
  const p = game.player;
  const to = p.position.clone().sub(e.position).setY(0);
  const dist = to.length();
  if (dist > reach + e.radius) return false;
  const fwd = new THREE.Vector3(Math.sin(e.yaw), 0, Math.cos(e.yaw));
  const ang = Math.acos(clamp(fwd.dot(to.normalize()), -1, 1));
  if (ang > arc) return false;
  const res = p.takeDamage(Math.round(dmg * e.dmgMult), e.position, { attacker: e, unblockable });
  if (res === 'hit') sfx.hit(dmg > 18);
  return !!res;
}
function areaHit(center: THREE.Vector3, radius: number, dmg: number, e: Enemy | null, unblockable = true) {
  const p = game.player;
  if (
    Math.hypot(p.position.x - center.x, p.position.z - center.z) < radius + 0.3 &&
    p.position.y - heightAt(p.position.x, p.position.z) < 1.4
  ) {
    if (p.takeDamage(Math.round(dmg * (e?.dmgMult ?? 1)), center, { attacker: e ?? undefined, unblockable }) === 'hit')
      sfx.hit(true);
  }
}
const ahead = (e: Enemy, d: number) =>
  e.position.clone().add(new THREE.Vector3(Math.sin(e.yaw) * d, 0, Math.cos(e.yaw) * d));
const handPos = (e: Enemy, left = false) => {
  const h = e.humanoid!;
  h.root.updateMatrixWorld(true);
  return (left ? h.rig.handL : h.rig.handR).getWorldPosition(new THREE.Vector3());
};

/** Wooden spikes / stone spears that burst out of the ground. */
const spikeGeo = new THREE.ConeGeometry(0.22, 1.8, 5).translate(0, 0.9, 0);
const spikeMats = {
  wood: new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.9, flatShading: true }),
  stone: new THREE.MeshStandardMaterial({ color: 0x7c7770, roughness: 0.95, flatShading: true }),
  ice: new THREE.MeshStandardMaterial({
    color: 0xa8e4ff,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
    emissive: 0x2a8ab0,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.88,
  }),
};
const spikes: { g: THREE.Group; t: number }[] = [];
export function eruptSpikes(at: THREE.Vector3, radius: number, kind: 'wood' | 'stone' | 'ice') {
  const g = new THREE.Group();
  const n = Math.round(5 + radius * 3);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2,
      d = Math.sqrt(rng()) * radius;
    const m = new THREE.Mesh(spikeGeo, spikeMats[kind]);
    const x = at.x + Math.cos(a) * d,
      z = at.z + Math.sin(a) * d;
    m.position.set(x, heightAt(x, z) - 0.2, z);
    m.rotation.set(range(-0.35, 0.35), rng() * 6, range(-0.35, 0.35));
    m.scale.set(range(0.7, 1.3), range(0.6, 1.4) * (1 - (d / radius) * 0.4), range(0.7, 1.3));
    m.castShadow = true;
    g.add(m);
  }
  g.scale.y = 0.01;
  scene.add(g);
  spikes.push({ g, t: 0 });
  fx.debris(at, new THREE.Color(kind === 'wood' ? 0x5a4030 : kind === 'ice' ? 0xc8f0ff : 0x7c7770), 10, 7, 0.22);
  fx.dust(at, 10);
}
export function updateSpikes(dt: number) {
  for (let i = spikes.length - 1; i >= 0; i--) {
    const s = spikes[i];
    s.t += dt;
    s.g.scale.y = s.t < 0.12 ? s.t / 0.12 : s.t < 1.4 ? 1 : Math.max(0.01, 1 - (s.t - 1.4) / 0.5);
    if (s.t > 1.9) {
      scene.remove(s.g);
      spikes.splice(i, 1);
    }
  }
}

// ---------- Attack tables ----------
const SK_SLASH: Atk = {
  id: 'slash',
  swing: 'slashR',
  min: 0,
  max: 2.4,
  weight: 3,
  cd: 0,
  windup: 0.55,
  strike: 0.32,
  recover: 0.55,
  peak: 0.27,
  hitU: 0.45,
  hit: (e) => melee(e, 12, 2.5),
};
const SK_ATTACKS: Atk[] = [
  SK_SLASH,
  {
    id: 'over',
    swing: 'overhead',
    min: 0,
    max: 2.5,
    weight: 2,
    cd: 2,
    windup: 0.7,
    strike: 0.35,
    recover: 0.75,
    peak: 0.44,
    hitU: 0.6,
    hit: (e) => {
      melee(e, 18, 2.7, 1.0);
      fx.dust(ahead(e, 1.8), 6);
    },
  },
  {
    id: 'lunge',
    swing: 'lunge',
    min: 2.2,
    max: 5.5,
    weight: 2,
    cd: 4,
    windup: 0.6,
    strike: 0.35,
    recover: 0.6,
    peak: 0.45,
    hitU: 0.6,
    lunge: 11,
    hit: (e) => melee(e, 15, 2.2, 0.9),
  },
  {
    id: 'combo1',
    swing: 'slashR',
    min: 0,
    max: 2.3,
    weight: 1.5,
    cd: 6,
    windup: 0.5,
    strike: 0.26,
    recover: 0.08,
    peak: 0.27,
    hitU: 0.45,
    next: 'combo2',
    hit: (e) => melee(e, 9, 2.5),
  },
  {
    id: 'combo2',
    swing: 'slashL',
    min: 0,
    max: 99,
    weight: 0,
    cd: 0,
    windup: 0.14,
    strike: 0.26,
    recover: 0.08,
    peak: 0.24,
    hitU: 0.45,
    lunge: 4,
    next: 'combo3',
    hit: (e) => melee(e, 9, 2.5),
  },
  {
    id: 'combo3',
    swing: 'thrust',
    min: 0,
    max: 99,
    weight: 0,
    cd: 0,
    windup: 0.22,
    strike: 0.3,
    recover: 0.7,
    peak: 0.3,
    hitU: 0.5,
    lunge: 7,
    hit: (e) => melee(e, 14, 3.0, 0.7),
  },
  {
    id: 'throw',
    swing: 'throwR',
    min: 5.5,
    max: 14,
    weight: 2,
    cd: 4.5,
    windup: 0.65,
    strike: 0.3,
    recover: 0.5,
    peak: 0.55,
    hitU: 0.62,
    hit: (e) => {
      const from = handPos(e);
      spawnProjectile({
        kind: 'bone',
        owner: 'enemy',
        from,
        vel: lob(from, leadTarget(from, 14, 0.6), 14, from.distanceTo(game.player.position) / 14),
        gravity: 14,
        damage: 10,
        size: 0.3,
        source: e,
      });
    },
  },
];
const SHIELD_ATTACKS: Atk[] = [
  { ...SK_SLASH, weight: 2 },
  {
    id: 'bash',
    swing: 'bash',
    min: 0,
    max: 2.4,
    weight: 2,
    cd: 3,
    windup: 0.6,
    strike: 0.3,
    recover: 0.6,
    peak: 0.4,
    hitU: 0.55,
    lunge: 7,
    hit: (e) => {
      if (melee(e, 10, 2.3, 1.0))
        game.player.vel.addScaledVector(new THREE.Vector3(Math.sin(e.yaw), 0, Math.cos(e.yaw)), 9);
    },
  },
  {
    id: 'over',
    swing: 'overhead',
    min: 0,
    max: 2.5,
    weight: 1.5,
    cd: 3,
    windup: 0.75,
    strike: 0.35,
    recover: 0.8,
    peak: 0.44,
    hitU: 0.6,
    hit: (e) => melee(e, 20, 2.7, 1.0),
  },
];
const ARCHER_ATTACKS: Atk[] = [
  {
    id: 'shot',
    swing: 'bow',
    min: 3,
    max: 24,
    weight: 3,
    cd: 1.2,
    windup: 0.95,
    strike: 0.2,
    recover: 0.6,
    peak: 0.8,
    hitU: 0.82,
    track: 10,
    hit: (e) => {
      const from = handPos(e, true).add(new THREE.Vector3(0, 0.1, 0));
      const to = leadTarget(from, 30, 0.85);
      spawnProjectile({
        kind: 'arrow',
        owner: 'enemy',
        from,
        vel: to
          .sub(from)
          .normalize()
          .multiplyScalar(30)
          .add(new THREE.Vector3(0, 0.8, 0)),
        gravity: 3,
        damage: 11,
        radius: 0.15,
        source: e,
      });
    },
  },
  {
    id: 'volley',
    swing: 'bow',
    min: 5,
    max: 22,
    weight: 1,
    cd: 6,
    windup: 1.2,
    strike: 0.2,
    recover: 0.8,
    peak: 0.8,
    hitU: 0.82,
    track: 6,
    hit: (e) => {
      const from = handPos(e, true).add(new THREE.Vector3(0, 0.1, 0));
      const base = leadTarget(from, 28, 0.7).sub(from).normalize();
      for (const a of [-0.14, 0, 0.14])
        spawnProjectile({
          kind: 'arrow',
          owner: 'enemy',
          from,
          vel: base
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), a)
            .multiplyScalar(28)
            .add(new THREE.Vector3(0, 0.8, 0)),
          gravity: 3,
          damage: 9,
          radius: 0.15,
          source: e,
        });
    },
  },
  {
    id: 'smack',
    swing: 'slashL',
    min: 0,
    max: 2.2,
    weight: 2,
    cd: 1.5,
    windup: 0.4,
    strike: 0.25,
    recover: 0.6,
    peak: 0.24,
    hitU: 0.45,
    hit: (e) => melee(e, 8, 2.2),
  },
];
const MAGE_ATTACKS: Atk[] = [
  {
    id: 'fireball',
    swing: 'staff',
    min: 3,
    max: 20,
    weight: 3,
    cd: 2.2,
    windup: 0.75,
    strike: 0.25,
    recover: 0.6,
    peak: 0.6,
    hitU: 0.72,
    track: 8,
    start: (e) => flashLight(e.position.clone().setY(e.position.y + 2), FIRE[1], 6, 0.75),
    during: (e) => {
      if (e.humanoid?.staffOrb) fx.fire(e.humanoid.staffOrb.getWorldPosition(new THREE.Vector3()), 1, 0.05, 0.12);
    },
    hit: (e) => {
      const from = e.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3());
      const to = leadTarget(from, 17, 0.7);
      spawnProjectile({
        kind: 'fire',
        owner: 'enemy',
        from,
        vel: to.sub(from).normalize().multiplyScalar(17),
        damage: 16,
        splash: 2.2,
        size: 0.4,
        source: e,
      });
    },
  },
  {
    id: 'triple',
    swing: 'staff',
    min: 4,
    max: 18,
    weight: 1.2,
    cd: 7,
    windup: 1.0,
    strike: 0.25,
    recover: 0.8,
    peak: 0.6,
    hitU: 0.72,
    track: 6,
    hit: (e) => {
      const from = e.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3());
      const base = leadTarget(from, 15, 0.5).sub(from).normalize();
      for (const a of [-0.25, 0, 0.25])
        spawnProjectile({
          kind: 'fire',
          owner: 'enemy',
          from,
          vel: base
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), a)
            .multiplyScalar(15),
          damage: 13,
          splash: 2,
          size: 0.35,
          source: e,
        });
    },
  },
  {
    id: 'pillar',
    danger: true,
    swing: 'staffSlam',
    min: 0,
    max: 14,
    weight: 1.5,
    cd: 6,
    windup: 1.1,
    strike: 0.25,
    recover: 0.7,
    peak: 0.55,
    hitU: 0.68,
    start: (e) => {
      e.mark = game.player.position.clone();
      telegraph(e.mark, 2.6, 1.15, FIRE[2].clone().multiplyScalar(0.6));
    },
    hit: (e) => {
      const at = e.mark!;
      fx.explosion(at.clone().setY(heightAt(at.x, at.z) + 0.3), 2.6);
      for (let i = 0; i < 20; i++)
        fx.fire(at.clone().add(new THREE.Vector3(range(-1.5, 1.5), 0.3, range(-1.5, 1.5))), 2, 0.2, 0.35);
      sfx.boom();
      areaHit(at, 2.6, 20, e);
    },
  },
];
const WOLF_ATTACKS: Atk[] = [
  {
    id: 'bite',
    min: 0,
    max: 2.0,
    weight: 3,
    cd: 0.6,
    windup: 0.35,
    strike: 0.25,
    recover: 0.5,
    lunge: 5,
    hit: (e) => {
      if (melee(e, 9, 1.8, 1.0)) sfx.bark();
    },
  },
  {
    id: 'pounce',
    min: 3,
    max: 9,
    weight: 3,
    cd: 3.5,
    windup: 0.6,
    strike: 0.6,
    recover: 0.6,
    lunge: 13,
    hop: 6.5,
    track: 10,
    start: () => sfx.bark(),
    during: (e) => {
      if (!e.hitDone && e.distToPlayer < 1.6) {
        e.hitDone = true;
        melee(e, 14, 2.2, Math.PI);
      }
    },
  },
];
const SPIDER_ATTACKS: Atk[] = [
  {
    id: 'fangs',
    min: 0,
    max: 2.2,
    weight: 3,
    cd: 0.8,
    windup: 0.45,
    strike: 0.25,
    recover: 0.5,
    lunge: 4,
    hit: (e) => melee(e, 10, 2.0, 1.0),
  },
  {
    id: 'leap',
    min: 3.5,
    max: 9,
    weight: 2,
    cd: 4,
    windup: 0.55,
    strike: 0.6,
    recover: 0.6,
    lunge: 11,
    hop: 7,
    track: 10,
    start: () => sfx.hiss(),
    during: (e) => {
      if (!e.hitDone && e.distToPlayer < 1.8) {
        e.hitDone = true;
        melee(e, 14, 2.4, Math.PI);
      }
    },
  },
  {
    id: 'web',
    min: 4,
    max: 15,
    weight: 2,
    cd: 5,
    windup: 0.6,
    strike: 0.2,
    recover: 0.5,
    track: 8,
    hit: (e) => {
      const from = e.position
        .clone()
        .add(new THREE.Vector3(0, 0.6 * e.scale, 0))
        .add(new THREE.Vector3(Math.sin(e.yaw) * 0.5, 0, Math.cos(e.yaw) * 0.5));
      const to = leadTarget(from, 16, 0.8);
      spawnProjectile({
        kind: 'web',
        owner: 'enemy',
        from,
        vel: to.sub(from).normalize().multiplyScalar(16),
        damage: 4,
        size: 0.35,
        source: e,
      });
    },
  },
];
const SPIDERLING_ATTACKS: Atk[] = [
  {
    id: 'nip',
    min: 0,
    max: 1.6,
    weight: 1,
    cd: 0.6,
    windup: 0.3,
    strike: 0.2,
    recover: 0.4,
    lunge: 5,
    hit: (e) => melee(e, 5, 1.5, 1.2),
  },
];
const GOLEM_ATTACKS: Atk[] = [
  {
    id: 'slam',
    swing: 'slam',
    min: 0,
    max: 5,
    weight: 3,
    cd: 2,
    windup: 1.0,
    strike: 0.4,
    recover: 0.9,
    peak: 0.6,
    hitU: 0.75,
    track: 3,
    start: (e) => telegraph(ahead(e, 3), 4.8, 1.05),
    hit: (e) => {
      const c = ahead(e, 3);
      shockwave(c, 9);
      fx.debris(c, new THREE.Color(0x8a7f70), 18, 8, 0.35);
      fx.dust(c, 16);
      feel.addShake(0.9);
      sfx.slam();
      areaHit(c, 4.8, e.enraged ? 30 : 24, e, false);
    },
  },
  {
    id: 'sweep',
    swing: 'sweep',
    min: 0,
    max: 5.5,
    weight: 2,
    cd: 3,
    windup: 0.8,
    strike: 0.4,
    recover: 0.8,
    peak: 0.55,
    hitU: 0.8,
    track: 4,
    hit: (e) => {
      shockwave(e.position, 11, new THREE.Color(2, 2, 3));
      feel.addShake(0.5);
      melee(e, e.enraged ? 22 : 17, 5.4, Math.PI * 0.75);
    },
  },
  {
    id: 'hurl',
    swing: 'throwR',
    min: 7,
    max: 26,
    weight: 2,
    cd: 5,
    windup: 1.0,
    strike: 0.3,
    recover: 0.7,
    peak: 0.55,
    hitU: 0.62,
    track: 5,
    start: (e) => {
      e.mark = leadTarget(e.position, 16, 0.6).setY(0);
      telegraph(e.mark, 2.6, 1.0 + e.position.distanceTo(e.mark) / 16);
    },
    hit: (e) => {
      const from = handPos(e).add(new THREE.Vector3(0, 0.6, 0));
      const to = e.mark!.clone().setY(heightAt(e.mark!.x, e.mark!.z));
      const t = Math.max(0.7, from.distanceTo(to) / 16);
      spawnProjectile({
        kind: 'rock',
        owner: 'enemy',
        from,
        vel: lob(from, to, 18, t),
        gravity: 18,
        damage: 22,
        splash: 2.6,
        size: 0.9,
        radius: 0.8,
        source: e,
      });
    },
  },
  {
    id: 'quake',
    danger: true,
    swing: 'slam',
    min: 0,
    max: 9,
    weight: 1.5,
    cd: 9,
    windup: 1.3,
    strike: 0.4,
    recover: 1.0,
    peak: 0.6,
    hitU: 0.75,
    start: (e) => telegraph(e.position, 8, 1.35, new THREE.Color(2.4, 1.0, 0.2)),
    hit: (e) => {
      for (let i = 0; i < 3; i++)
        setTimeout(() => shockwave(e.position, 10 + i * 3, new THREE.Color(3, 1.5, 0.5)), i * 120);
      fx.debris(e.position, new THREE.Color(0x8a7f70), 30, 10, 0.4);
      feel.addShake(1.1);
      sfx.slam();
      areaHit(e.position, 8, 26, e);
    },
  },
  {
    id: 'meteor',
    danger: true,
    swing: 'roar',
    min: 0,
    max: 30,
    weight: 2,
    cd: 10,
    windup: 1.2,
    strike: 0.6,
    recover: 0.6,
    peak: 0.4,
    hitU: 0.5,
    phase2: true,
    start: (e) => {
      e.marks = Array.from({ length: 5 }, (_, i) => {
        const p = game.player.position.clone().add(new THREE.Vector3(range(-5, 5), 0, range(-5, 5)));
        if (i === 0) p.copy(game.player.position);
        telegraph(p, 2.4, 1.7);
        return p;
      });
      (sfx.roar(), rumble(0.6, 0.2, 600));
    },
    hit: (e) => {
      for (const m of e.marks) {
        const from = m.clone().add(new THREE.Vector3(range(-4, 4), 22, range(-4, 4)));
        spawnProjectile({
          kind: 'rock',
          owner: 'enemy',
          from,
          vel: m
            .clone()
            .setY(heightAt(m.x, m.z))
            .sub(from)
            .multiplyScalar(1 / 0.55),
          damage: 20,
          splash: 2.4,
          size: 0.8,
          radius: 0.7,
          source: e,
        });
      }
    },
  },
];
const TREANT_ATTACKS: Atk[] = [
  {
    id: 'sweep',
    swing: 'sweep',
    min: 0,
    max: 6,
    weight: 3,
    cd: 2,
    windup: 0.9,
    strike: 0.4,
    recover: 0.8,
    peak: 0.55,
    hitU: 0.8,
    track: 4,
    hit: (e) => {
      shockwave(e.position, 12, VENOM[1].clone());
      feel.addShake(0.5);
      fx.burst(ahead(e, 3), new THREE.Color(0.4, 1.4, 0.3), 20, 6, 0.12, 6);
      melee(e, e.enraged ? 22 : 17, 6.2, Math.PI * 0.75);
    },
  },
  {
    id: 'smash',
    swing: 'grab',
    min: 0,
    max: 6,
    weight: 2,
    cd: 3,
    windup: 1.0,
    strike: 0.4,
    recover: 0.9,
    peak: 0.6,
    hitU: 0.7,
    track: 3,
    start: (e) => telegraph(ahead(e, 3.5), 3.8, 1.0),
    hit: (e) => {
      const c = ahead(e, 3.5);
      shockwave(c, 8);
      fx.debris(c, new THREE.Color(0x5a4030), 16, 8, 0.3);
      feel.addShake(0.8);
      sfx.slam();
      areaHit(c, 3.8, 26, e, false);
    },
  },
  {
    id: 'roots',
    danger: true,
    swing: 'staffSlam',
    min: 0,
    max: 22,
    weight: 3,
    cd: 5,
    windup: 1.0,
    strike: 0.3,
    recover: 0.6,
    peak: 0.55,
    hitU: 0.68,
    start: (e) => {
      const n = e.enraged ? 5 : 3;
      e.marks = Array.from({ length: n }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-4.5, 4.5), 0, range(-4.5, 4.5))),
      );
      for (const m of e.marks) telegraph(m, 2.1, 1.25, new THREE.Color(1.2, 2.4, 0.3));
    },
    hit: (e) => {
      for (const m of e.marks) {
        eruptSpikes(m, 2.1, 'wood');
        areaHit(m, 2.1, 18, e);
      }
      sfx.slam();
      feel.addShake(0.5);
    },
  },
  {
    id: 'seeds',
    swing: 'throwR',
    min: 6,
    max: 24,
    weight: 2,
    cd: 6,
    windup: 0.9,
    strike: 0.3,
    recover: 0.6,
    peak: 0.55,
    hitU: 0.62,
    track: 5,
    hit: (e) => {
      const from = handPos(e).add(new THREE.Vector3(0, 0.5, 0));
      for (let i = 0; i < (e.enraged ? 5 : 3); i++) {
        const to = game.player.position.clone().add(new THREE.Vector3(range(-3, 3), 0, range(-3, 3)));
        to.y = heightAt(to.x, to.z);
        const t = Math.max(0.8, from.distanceTo(to) / 13) * range(0.9, 1.15);
        spawnProjectile({
          kind: 'seed',
          owner: 'enemy',
          from,
          vel: lob(from, to, 16, t),
          gravity: 16,
          damage: 14,
          splash: 2.2,
          size: 0.38,
          source: e,
        });
      }
    },
  },
  {
    id: 'thorns',
    danger: true,
    swing: 'roar',
    min: 0,
    max: 10,
    weight: 2,
    cd: 11,
    windup: 1.3,
    strike: 0.6,
    recover: 0.6,
    peak: 0.4,
    hitU: 0.5,
    phase2: true,
    start: (e) => {
      telegraph(e.position, 7.5, 1.35, new THREE.Color(1.2, 2.4, 0.3));
      (sfx.roar(), rumble(0.6, 0.2, 600));
    },
    hit: (e) => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        eruptSpikes(e.position.clone().add(new THREE.Vector3(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5)), 1.8, 'wood');
      }
      areaHit(e.position, 7.5, 24, e);
      feel.addShake(0.9);
      sfx.slam();
    },
  },
];
const BROOD_ATTACKS: Atk[] = [
  {
    id: 'fangs',
    min: 0,
    max: 4.5,
    weight: 3,
    cd: 1.2,
    windup: 0.6,
    strike: 0.3,
    recover: 0.6,
    lunge: 6,
    hit: (e) => melee(e, 18, 4.2, 1.0),
  },
  {
    id: 'leap',
    min: 5,
    max: 18,
    weight: 2,
    cd: 5,
    windup: 0.8,
    strike: 0.75,
    recover: 0.8,
    lunge: 14,
    hop: 9,
    track: 8,
    start: (e) => {
      e.mark = game.player.position.clone();
      telegraph(e.mark, 4, 1.4, VENOM[1].clone());
      sfx.hiss();
    },
    during: (e) => {
      if (!e.hitDone && e.state === 'strike' && e.st > 0.3 && e.grounded) {
        e.hitDone = true;
        shockwave(e.position, 9, VENOM[1].clone());
        fx.dust(e.position, 20);
        feel.addShake(0.9);
        sfx.slam();
        areaHit(e.position, 4, 24, e, false);
      }
    },
  },
  {
    id: 'webs',
    min: 4,
    max: 20,
    weight: 2,
    cd: 4.5,
    windup: 0.7,
    strike: 0.3,
    recover: 0.6,
    track: 8,
    hit: (e) => {
      const from = e.position.clone().add(new THREE.Vector3(Math.sin(e.yaw) * 1.6, 1.4, Math.cos(e.yaw) * 1.6));
      const base = leadTarget(from, 17, 0.6).sub(from).normalize();
      for (const a of e.enraged ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.25, 0, 0.25])
        spawnProjectile({
          kind: 'web',
          owner: 'enemy',
          from,
          vel: base
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), a)
            .multiplyScalar(17),
          damage: 6,
          size: 0.4,
          source: e,
        });
    },
  },
  {
    id: 'venom',
    min: 3,
    max: 20,
    weight: 2,
    cd: 6,
    windup: 0.8,
    strike: 0.3,
    recover: 0.6,
    track: 6,
    hit: (e) => {
      const from = e.position.clone().add(new THREE.Vector3(0, 1.8, 0));
      for (let i = 0; i < 4; i++) {
        const to = game.player.position.clone().add(new THREE.Vector3(range(-3.5, 3.5), 0, range(-3.5, 3.5)));
        to.y = heightAt(to.x, to.z);
        spawnProjectile({
          kind: 'seed',
          owner: 'enemy',
          from,
          vel: lob(from, to, 16, Math.max(0.8, from.distanceTo(to) / 12)),
          gravity: 16,
          damage: 14,
          splash: 2.2,
          size: 0.36,
          source: e,
        });
      }
    },
  },
  {
    id: 'brood',
    min: 0,
    max: 30,
    weight: 1.5,
    cd: 14,
    windup: 1.2,
    strike: 0.4,
    recover: 0.6,
    phase2: true,
    start: () => sfx.hiss(),
    hit: (e) => {
      for (let i = 0; i < 4; i++) {
        const a = e.yaw + Math.PI + range(-1.2, 1.2);
        const s = spawnEnemy('spiderling', e.position.x + Math.sin(a) * 2.5, e.position.z + Math.cos(a) * 2.5);
        s.state = 'chase';
        fx.burst(s.position.clone().setY(s.position.y + 0.4), VENOM[0], 10, 3, 0.1);
      }
    },
  },
];
// ---------- Bandits ----------
const bomb = (e: Enemy, to: THREE.Vector3, dmg = 14) => {
  const from = handPos(e).add(new THREE.Vector3(0, 0.3, 0));
  to.y = heightAt(to.x, to.z);
  const t = Math.max(0.7, from.distanceTo(to) / 13);
  spawnProjectile({
    kind: 'fire',
    owner: 'enemy',
    from,
    vel: lob(from, to, 16, t),
    gravity: 16,
    damage: dmg,
    splash: 2.4,
    size: 0.3,
    source: e,
  });
};
const BANDIT_ATTACKS: Atk[] = [
  ...SK_ATTACKS.filter((a) => a.id !== 'throw'),
  {
    id: 'bomb',
    swing: 'throwR',
    min: 5,
    max: 13,
    weight: 1.5,
    cd: 7,
    windup: 0.7,
    strike: 0.3,
    recover: 0.5,
    peak: 0.55,
    hitU: 0.62,
    start: (e) => {
      e.mark = leadTarget(e.position, 13, 0.7);
      telegraph(e.mark.clone().setY(heightAt(e.mark.x, e.mark.z)), 2.4, 1.3, FIRE[2].clone().multiplyScalar(0.6));
    },
    during: (e) => {
      if (rng() < 0.5) fx.fire(handPos(e), 1, 0.03, 0.06);
    },
    hit: (e) => bomb(e, e.mark!.clone()),
  },
];
const CHIEF_ATTACKS: Atk[] = [
  {
    id: 'cleave',
    swing: 'slashR',
    min: 0,
    max: 3.4,
    weight: 3,
    cd: 0,
    windup: 0.6,
    strike: 0.32,
    recover: 0.5,
    peak: 0.27,
    hitU: 0.45,
    next: 'cleave2',
    hit: (e) => {
      melee(e, e.enraged ? 20 : 16, 3.4, 1.4);
      fx.dust(ahead(e, 2), 5);
    },
  },
  {
    id: 'cleave2',
    swing: 'slashL',
    min: 0,
    max: 99,
    weight: 0,
    cd: 0,
    windup: 0.2,
    strike: 0.3,
    recover: 0.7,
    peak: 0.24,
    hitU: 0.45,
    lunge: 5,
    hit: (e) => melee(e, e.enraged ? 20 : 16, 3.4, 1.4),
  },
  {
    id: 'crush',
    swing: 'overhead',
    min: 0,
    max: 4,
    weight: 2,
    cd: 4,
    windup: 0.95,
    strike: 0.35,
    recover: 0.9,
    peak: 0.44,
    hitU: 0.6,
    track: 4,
    start: (e) => telegraph(ahead(e, 2.4), 3.2, 1.05),
    hit: (e) => {
      const c = ahead(e, 2.4);
      shockwave(c, 7);
      fx.debris(c, new THREE.Color(0x6a5a48), 14, 7, 0.25);
      fx.dust(c, 12);
      feel.addShake(0.7);
      sfx.slam();
      areaHit(c, 3.2, 26, e, false);
    },
  },
  {
    id: 'rush',
    swing: 'lunge',
    min: 4,
    max: 14,
    weight: 2,
    cd: 5,
    windup: 0.8,
    strike: 0.7,
    recover: 0.8,
    peak: 0.45,
    hitU: 0.6,
    lunge: 16,
    track: 8,
    start: () => (sfx.roar(), rumble(0.6, 0.2, 600)),
    during: (e) => {
      if (!e.hitDone && e.state === 'strike' && e.distToPlayer < 2.2) {
        e.hitDone = true;
        melee(e, 22, 2.6, Math.PI);
        feel.addShake(0.5);
      }
      if (rng() < 0.6) fx.dust(e.position, 2);
    },
  },
  {
    id: 'bombs',
    swing: 'throwR',
    min: 4,
    max: 20,
    weight: 2,
    cd: 7,
    windup: 0.9,
    strike: 0.3,
    recover: 0.6,
    peak: 0.55,
    hitU: 0.62,
    start: (e) => {
      e.marks = Array.from({ length: e.enraged ? 5 : 3 }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-4, 4), 0, range(-4, 4))),
      );
      for (const m of e.marks)
        telegraph(m.clone().setY(heightAt(m.x, m.z)), 2.4, 1.4, FIRE[2].clone().multiplyScalar(0.6));
    },
    hit: (e) => {
      for (const m of e.marks) bomb(e, m.clone(), 16);
    },
  },
  {
    id: 'warcry',
    danger: true,
    swing: 'roar',
    min: 0,
    max: 30,
    weight: 1.5,
    cd: 16,
    windup: 0.5,
    strike: 1.0,
    recover: 0.4,
    peak: 0.3,
    hitU: 0.4,
    phase2: true,
    start: () => (sfx.roar(), rumble(0.6, 0.2, 600)),
    hit: (e) => {
      shockwave(e.position, 10, FIRE[1].clone());
      areaHit(e.position, 4, 10, e);
      for (let i = 0; i < 2; i++) {
        const a = e.yaw + Math.PI + (i ? 0.7 : -0.7);
        const s = spawnEnemy('bandit', e.position.x + Math.sin(a) * 3, e.position.z + Math.cos(a) * 3, {
          elite: false,
        });
        s.summoned = true;
        s.state = 'chase';
        fx.dust(s.position, 10);
      }
    },
  },
];
// ---------- The restless dead of Gloamfen ----------
const GHOUL_ATTACKS: Atk[] = [
  {
    id: 'claw',
    swing: 'slashR',
    min: 0,
    max: 2.2,
    weight: 3,
    cd: 0,
    windup: 0.38,
    strike: 0.25,
    recover: 0.45,
    peak: 0.27,
    hitU: 0.45,
    hit: (e) => melee(e, 9, 2.2),
  },
  {
    id: 'frenzy',
    swing: 'slashL',
    min: 0,
    max: 2.2,
    weight: 2,
    cd: 4,
    windup: 0.4,
    strike: 0.22,
    recover: 0.05,
    peak: 0.24,
    hitU: 0.45,
    lunge: 3,
    next: 'frenzy2',
    hit: (e) => melee(e, 7, 2.2),
  },
  {
    id: 'frenzy2',
    swing: 'slashR',
    min: 0,
    max: 99,
    weight: 0,
    cd: 0,
    windup: 0.12,
    strike: 0.22,
    recover: 0.05,
    peak: 0.27,
    hitU: 0.45,
    lunge: 3,
    next: 'frenzy3',
    hit: (e) => melee(e, 7, 2.2),
  },
  {
    id: 'frenzy3',
    swing: 'slashL',
    min: 0,
    max: 99,
    weight: 0,
    cd: 0,
    windup: 0.12,
    strike: 0.25,
    recover: 0.7,
    peak: 0.24,
    hitU: 0.45,
    lunge: 4,
    hit: (e) => melee(e, 10, 2.3),
  },
  {
    id: 'pounce',
    swing: 'lunge',
    min: 3,
    max: 8,
    weight: 2,
    cd: 4,
    windup: 0.55,
    strike: 0.6,
    recover: 0.6,
    peak: 0.45,
    hitU: 0.6,
    lunge: 12,
    hop: 6,
    track: 10,
    during: (e) => {
      if (!e.hitDone && e.state === 'strike' && e.distToPlayer < 1.7) {
        e.hitDone = true;
        melee(e, 13, 2.2, Math.PI);
      }
    },
  },
];
const frostBolt = (e: Enemy, from: THREE.Vector3, spread: number[], speed: number, dmg: number) => {
  const base = leadTarget(from, speed, 0.6).sub(from).normalize();
  for (const a of spread)
    spawnProjectile({
      kind: 'frost',
      owner: 'enemy',
      from,
      vel: base
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), a)
        .multiplyScalar(speed),
      damage: dmg,
      splash: 1.6,
      size: 0.34,
      source: e,
    });
};
const WRAITH_ATTACKS: Atk[] = [
  {
    id: 'bolt',
    swing: 'cast',
    min: 2,
    max: 18,
    weight: 3,
    cd: 2,
    windup: 0.75,
    strike: 0.25,
    recover: 0.6,
    peak: 0.42,
    hitU: 0.5,
    track: 8,
    during: (e) => {
      if (rng() < 0.5) fx.fire(handPos(e, true), 1, 0.04, 0.1, FROST);
    },
    hit: (e) => frostBolt(e, handPos(e, true), [0], 16, 13),
  },
  {
    id: 'fan',
    swing: 'cast',
    min: 3,
    max: 14,
    weight: 1.2,
    cd: 6,
    windup: 1.0,
    strike: 0.25,
    recover: 0.8,
    peak: 0.42,
    hitU: 0.5,
    track: 6,
    hit: (e) => frostBolt(e, handPos(e, true), [-0.3, -0.1, 0.1, 0.3], 14, 10),
  },
  {
    id: 'wail',
    danger: true,
    swing: 'roar',
    min: 0,
    max: 4,
    weight: 2,
    cd: 5,
    windup: 0.8,
    strike: 0.6,
    recover: 0.6,
    peak: 0.3,
    hitU: 0.4,
    start: (e) => telegraph(e.position, 4, 0.85, FROST[1].clone()),
    hit: (e) => {
      shockwave(e.position, 7, FROST[0].clone());
      fx.burst(e.position.clone().setY(e.position.y + 1.2), FROST[2], 40, 6, 0.12);
      areaHit(e.position, 4, 14, e);
      sfx.hiss();
    },
  },
];
const LICH_ATTACKS: Atk[] = [
  {
    id: 'volley',
    swing: 'staff',
    min: 0,
    max: 22,
    weight: 3,
    cd: 2.4,
    windup: 0.8,
    strike: 0.25,
    recover: 0.6,
    peak: 0.6,
    hitU: 0.72,
    track: 6,
    during: (e) => {
      if (e.humanoid?.staffOrb)
        fx.fire(e.humanoid.staffOrb.getWorldPosition(new THREE.Vector3()), 1, 0.06, 0.14, FROST);
    },
    hit: (e) =>
      frostBolt(
        e,
        e.humanoid!.staffOrb!.getWorldPosition(new THREE.Vector3()),
        e.enraged ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.22, 0, 0.22],
        17,
        15,
      ),
  },
  {
    id: 'frostNova',
    danger: true,
    swing: 'nova',
    min: 0,
    max: 6,
    weight: 2.5,
    cd: 5,
    windup: 1.0,
    strike: 0.4,
    recover: 0.8,
    peak: 0.45,
    hitU: 0.55,
    start: (e) => telegraph(e.position, 6, 1.05, FROST[1].clone()),
    hit: (e) => {
      shockwave(e.position, 12, FROST[0].clone());
      shockwave(e.position, 8, FROST[2].clone());
      fx.burst(e.position.clone().setY(e.position.y + 1), FROST[2], 80, 10, 0.14);
      flashLight(e.position.clone().setY(e.position.y + 2), FROST[1], 20, 0.5);
      feel.addShake(0.6);
      sfx.boom();
      areaHit(e.position, 6, 24, e);
    },
  },
  {
    id: 'spikes',
    danger: true,
    swing: 'staffSlam',
    min: 0,
    max: 24,
    weight: 2.5,
    cd: 5,
    windup: 1.0,
    strike: 0.3,
    recover: 0.6,
    peak: 0.55,
    hitU: 0.68,
    start: (e) => {
      const n = e.enraged ? 6 : 4;
      e.marks = Array.from({ length: n }, (_, i) =>
        i === 0
          ? game.player.position.clone()
          : game.player.position.clone().add(new THREE.Vector3(range(-5, 5), 0, range(-5, 5))),
      );
      for (const m of e.marks) telegraph(m, 2, 1.2, FROST[1].clone());
    },
    hit: (e) => {
      for (const m of e.marks) {
        eruptSpikes(m, 2, 'ice');
        areaHit(m, 2, 18, e);
      }
      sfx.slam();
      feel.addShake(0.5);
    },
  },
  {
    id: 'raise',
    swing: 'roar',
    min: 0,
    max: 30,
    weight: 1.5,
    cd: 15,
    windup: 1.0,
    strike: 0.6,
    recover: 0.6,
    peak: 0.3,
    hitU: 0.4,
    start: () => (sfx.roar(), rumble(0.6, 0.2, 600)),
    hit: (e) => {
      for (let i = 0; i < (e.enraged ? 3 : 2); i++) {
        const a = rng() * Math.PI * 2;
        const s = spawnEnemy('ghoul', e.position.x + Math.sin(a) * 4, e.position.z + Math.cos(a) * 4, {
          elite: false,
          buried: true,
        });
        s.summoned = true;
        s.rise();
      }
    },
  },
  {
    id: 'blinkStrike',
    swing: 'cast',
    min: 0,
    max: 30,
    weight: 1.5,
    cd: 9,
    windup: 0.5,
    strike: 0.25,
    recover: 0.5,
    peak: 0.42,
    hitU: 0.5,
    phase2: true,
    start: (e) => e.blinkBehind(),
    hit: (e) => frostBolt(e, handPos(e, true), [-0.15, 0.15], 20, 14),
  },
];
const SLIME_ATTACK: Atk = {
  id: 'hop',
  min: 0,
  max: 2.4,
  weight: 1,
  cd: 0.5,
  windup: 0.55,
  strike: 0.45,
  recover: 0.8,
  hit: () => {},
};

const ATTACKS: Record<Kind, Atk[]> = {
  slime: [SLIME_ATTACK],
  skeleton: SK_ATTACKS,
  shieldSkel: SHIELD_ATTACKS,
  archer: ARCHER_ATTACKS,
  mage: MAGE_ATTACKS,
  wolf: WOLF_ATTACKS,
  spider: SPIDER_ATTACKS,
  spiderling: SPIDERLING_ATTACKS,
  golem: GOLEM_ATTACKS,
  treant: TREANT_ATTACKS,
  brood: BROOD_ATTACKS,
  bandit: BANDIT_ATTACKS,
  banditArcher: ARCHER_ATTACKS,
  chief: CHIEF_ATTACKS,
  ghoul: GHOUL_ATTACKS,
  wraith: WRAITH_ATTACKS,
  lich: LICH_ATTACKS,
};
const BANDIT_SKINS = [0xe0ac8a, 0xc58c6a, 0xf0c8a8, 0x9a6a4a, 0x6e4a32];
const BANDIT_CLOTH = [0x7a2a22, 0x5a3a2a, 0x4a4a3a, 0x8a3a2a, 0x3a3a44];

const SLIME_COLORS = [0x5fd35f, 0x4fb8e8, 0xb76fe0];

// ---------- Camp life: before they notice you, bandits live round their fire ----------
interface CampSeat {
  x: number;
  z: number;
  yaw: number;
  y: number;
  taken: Enemy | null;
}
interface Camp {
  fire: THREE.Vector3;
  seats: CampSeat[];
  members: Enemy[];
  barkT: number;
  seed: number;
}
const camps: Camp[] = [];
type CampAct = 'sit' | 'sharpen' | 'warm' | 'stretch' | 'patrol' | 'sleep' | 'wake';
const CAMP_KINDS: Kind[] = ['bandit', 'banditArcher'];
const LINES_DAY = [
  'Pass the ale.',
  'Who took my whetstone?',
  'Varg wants double watch tonight.',
  'My feet are killing me.',
  "That boar's burnt again.",
  'Smells like rain.',
  "Next cart's mine. I called it.",
  "Heard there's a knight about.",
  'Quit hogging the fire!',
];
const LINES_NIGHT = [
  '*yawn*',
  'Quiet out there...',
  'Your turn on watch soon.',
  "Keep it down, they're sleeping.",
  'Was that a wolf?',
];
const LINES_ALERT = ['Intruder!', "Get 'em, lads!", 'Steel out!', 'Who goes there?!'];
const LINES_WAKE = ["Wha-? Who's there?!", 'Hnn... huh?!', 'Up! Up, you dogs!'];
/** A relaxed pose to build camp actions on (all channels; arms down, feet together). */
const REST: Pose = {
  sx: 0,
  sy: 0,
  sz: 0,
  el: 0,
  wr: 0,
  wt: 0,
  lx: 0,
  ly: 0,
  lz: 0,
  lel: 0,
  ty: 0,
  tp: 0,
  tr: 0,
  hy: 0,
  crouch: 0,
  stance: 0,
};
const STRETCH = [
  { t: 0, p: {} },
  {
    t: 0.3,
    p: {
      sx: -2.85,
      sy: 0.1,
      sz: 0.18,
      el: -0.55,
      wr: 0.3,
      lx: -2.85,
      ly: -0.1,
      lz: -0.18,
      lel: -0.55,
      tp: -0.2,
      crouch: -0.04,
    },
  },
  {
    t: 0.65,
    p: { sx: -2.95, sz: 0.1, el: -0.35, lx: -2.95, lz: -0.1, lel: -0.35, tp: -0.26, tr: 0.08, crouch: -0.05 },
  },
  { t: 1, p: {} },
];
const campLogMat = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95, flatShading: true });
const campStoneMat = new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.9, flatShading: true });

/** Find (or, for a fireless band, lay) the campfire an idle bandit belongs to. */
function campFor(e: Enemy): Camp | null {
  const h = e.home;
  for (const c of camps) if (Math.hypot(c.fire.x - h.x, c.fire.z - h.z) < 20) return c;
  let best: THREE.Vector3 | null = null,
    bd = 20;
  for (const f of fireSpots) {
    if (f.y - heightAt(f.x, f.z) > 1.0) continue; // torches and lamps, not campfires
    const d = Math.hypot(f.x - h.x, f.z - h.z);
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  if (best) return makeCamp(best.clone().setY(heightAt(best.x, best.z)), false);
  // a band camped by the road with no fire: they've built one in their midst
  const band = game.enemies.filter((o) => o.campable && o.home.distanceTo(h) < 12);
  if (band.length < 2) return null;
  const c = new THREE.Vector3();
  for (const o of band) c.add(o.home);
  c.divideScalar(band.length);
  c.y = heightAt(c.x, c.z);
  return makeCamp(c, true);
}

function makeCamp(fire: THREE.Vector3, build: boolean): Camp {
  const camp: Camp = { fire, seats: [], members: [], barkT: range(4, 10), seed: rng() * 100 };
  const seat = (x: number, z: number, top: number) =>
    camp.seats.push({ x, z, yaw: Math.atan2(fire.x - x, fire.z - z), y: top, taken: null });
  if (Math.hypot(fire.x - BANDITS.x, fire.z - BANDITS.z) < 3) {
    // Redcap Hollow: four seat logs at 3.3 m round the fire (as laid out in frontier/bandits.ts)
    const G = Math.atan2(150 - BANDITS.z, -142 - BANDITS.x);
    for (let i = 0; i < 4; i++) {
      const a = G + Math.PI / 4 + (i * Math.PI) / 2;
      const cx = fire.x + Math.cos(a) * 3.3,
        cz = fire.z + Math.sin(a) * 3.3;
      for (const s of [-0.5, 0.5]) {
        const x = cx - Math.sin(a) * s,
          z = cz + Math.cos(a) * s;
        seat(x, z, heightAt(x, z) + 0.44);
      }
    }
  } else {
    // our own logs (no colliders: purely somewhere to sit)
    const a0 = rng() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i / 3) * Math.PI * 2;
      const cx = fire.x + Math.cos(a) * 2.3,
        cz = fire.z + Math.sin(a) * 2.3;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.5, 7).rotateZ(Math.PI / 2), campLogMat);
      log.position.set(cx, heightAt(cx, cz) + 0.18, cz);
      log.rotation.y = -a + Math.PI / 2 + Math.PI / 2;
      log.castShadow = log.receiveShadow = true;
      scene.add(log);
      for (const s of [-0.38, 0.38]) {
        const x = cx - Math.sin(a) * s,
          z = cz + Math.cos(a) * s;
        seat(x, z, heightAt(x, z) + 0.38);
      }
    }
    if (build) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), campStoneMat);
        st.position.set(fire.x + Math.cos(a) * 0.55, fire.y + 0.08, fire.z + Math.sin(a) * 0.55);
        scene.add(st);
      }
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateZ(Math.PI / 2), campLogMat);
        l.position.set(fire.x, fire.y + 0.12, fire.z);
        l.rotation.y = (i * Math.PI) / 3;
        scene.add(l);
      }
      flame(fire.x, fire.y + 0.1, fire.z, false, 1.1);
    }
  }
  camps.push(camp);
  return camp;
}

export class Enemy implements Hittable {
  def: Def;
  hp: number;
  maxHp: number;
  elite = false;
  dmgMult = 1;
  summoned = false; // raised mid-fight: gone for good once killed
  private patrol: THREE.Vector3[] | null = null; // walks a loop of waypoints when idle
  private patrolI = 0;
  private spawnPos = new THREE.Vector3();
  buried = false; // ghouls wait under the graves
  private reset = false;
  position: THREE.Vector3;
  home: THREE.Vector3;
  radius: number;
  height: number;
  scale = 1;
  yaw = rng() * Math.PI * 2;
  state: State = 'idle';
  st = 0;
  grounded = false;
  hitDone = false;
  enraged = false;
  mark: THREE.Vector3 | null = null;
  marks: THREE.Vector3[] = [];
  distToPlayer = 99;
  sentry = false; // archers on walls: turn and shoot, never walk
  humanoid: Humanoid | null = null;
  private beast: WolfModel | SpiderModel | null = null;
  private vy = 0;
  private knock = new THREE.Vector3();
  private wanderTarget: THREE.Vector3 | null = null;
  private wanderT = range(1, 4);
  private attack: Atk | null = null;
  private cds = new Map<string, number>();
  private atkGap = range(0.3, 1);
  private hopT = 0;
  private flashT = 0;
  private hurtAnim = 0;
  private deadT = 0;
  private staggerT = 0;
  private riposte = false; // parried: the next blow lands as a riposte
  private losT = 0;
  private canSee = false;
  private unseenT = 0;
  private lastSeen = new THREE.Vector3();
  private strafeDir = rng() < 0.5 ? 1 : -1;
  private strafeT = 0;
  private introDone = false;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private root = new THREE.Group();
  private slime: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; core: THREE.Mesh; color: THREE.Color } | null =
    null;
  private bar: THREE.Group;
  private barFill: THREE.Mesh;
  private speedNow = 0;
  private stars: THREE.Group | null = null;
  private glinted = false;
  // hit recoil: a damped spring that squashes the body and leans it away from the blow
  private punch = 0;
  private punchV = 0;
  private leanX = 0;
  private leanZ = 0;
  private barGhost!: THREE.Mesh;
  private ghostK = 1;
  private chipDelay = 0;
  private barPop = 0;
  private dissolving = false;
  // --- camp life (idle bandits round a fire) ---
  camp: Camp | null | undefined = undefined; // undefined: not looked for yet
  campAct: CampAct | null = null;
  private campT = 0;
  private campSeat: CampSeat | null = null;
  private campGuard = false;
  private sitK = 0;
  private rouse = 0;
  private visOff = new THREE.Vector3();
  private snore: Snore | null = null;
  /** an idle bandit that can sit about a camp (not a road patrol, a sentry or a boss) */
  get campable() {
    return CAMP_KINDS.includes(this.kind) && !this.patrol && !this.sentry && !this.isBoss && !this.summoned;
  }

  constructor(
    public kind: Kind,
    x: number,
    z: number,
    opts: SpawnOpts = {},
  ) {
    this.def = DEFS[kind];
    this.maxHp = this.hp = this.def.hp;
    this.radius = this.def.radius;
    this.height = this.def.height;
    this.position = new THREE.Vector3(x, opts.y ?? heightAt(x, z), z);
    this.home = this.position.clone();
    this.sentry = !!opts.sentry;
    if (opts.dormant) this.state = 'dormant';
    if (opts.buried) {
      this.buried = true;
      this.state = 'dormant';
    }
    this.spawnPos.copy(this.position);
    if (opts.patrol?.length) this.patrol = opts.patrol.map((p) => p.clone());

    const skel = (extra: Partial<Look>): Look => ({
      skin: 0xe6dcc4,
      shirt: 0x5a2626,
      pants: 0x4a4038,
      boots: 0x3a3028,
      eyes: 0xff3a1a,
      sword: 'rusty',
      bony: true,
      helmet: rng() < 0.5 ? 0x6a6a70 : undefined,
      armor: rng() < 0.4 ? 0x5e5a55 : undefined,
      ...extra,
    });
    switch (kind) {
      case 'slime':
        this.buildSlime();
        break;
      case 'skeleton':
        this.humanoid = new Humanoid(skel({}));
        break;
      case 'shieldSkel':
        this.humanoid = new Humanoid(
          skel({ helmet: 0x5a5a60, armor: 0x5e5a55, shield: 0x6a4a2e, shieldRim: 0x4a4440 }),
        );
        break;
      case 'archer':
        this.humanoid = new Humanoid(skel({ sword: 'bow', helmet: undefined, hood: 0x3a2a30, eyes: 0x6affb0 }));
        break;
      case 'mage':
        this.humanoid = new Humanoid(
          skel({
            sword: 'staff',
            helmet: undefined,
            armor: undefined,
            hood: 0x4a1a1a,
            dress: 0x5a1a1a,
            dressLength: 0.95,
            eyes: 0xff7a1a,
            belt: 0xd4af37,
          }),
        );
        break;
      case 'golem':
        this.humanoid = new Humanoid(
          {
            skin: 0x8a847a,
            shirt: 0x77726a,
            pants: 0x65615b,
            boots: 0x5a5650,
            eyes: 0xff8a1a,
            sword: 'none',
            bulky: true,
          },
          2.3,
        );
        break;
      case 'treant':
        this.humanoid = new Humanoid(
          {
            skin: 0x5a4232,
            shirt: 0x6b5038,
            pants: 0x3a2a1e,
            boots: 0x3a2a1e,
            eyes: 0xb8ff6a,
            sword: 'none',
            bulky: true,
            treant: true,
          },
          2.9,
        );
        break;
      case 'wolf':
        this.beast = new WolfModel(range(0.95, 1.1), rng() < 0.3 ? 0x4a4644 : 0x77706a);
        break;
      case 'spider':
        this.beast = new SpiderModel(range(1.0, 1.25));
        break;
      case 'spiderling':
        this.beast = new SpiderModel(0.5, 0x3a2a2a, new THREE.Color(1.6, 4, 0.6));
        break;
      case 'brood':
        this.beast = new SpiderModel(3.4, 0x2a1a2e, new THREE.Color(1.8, 4.5, 0.6), true);
        break;
      case 'bandit':
      case 'banditArcher': {
        const cloth = pick(BANDIT_CLOTH);
        this.humanoid = new Humanoid({
          skin: pick(BANDIT_SKINS),
          shirt: cloth,
          pants: 0x3a3027,
          boots: 0x2a1f18,
          hair: pick([0x2a1a10, 0x6a4a2a, 0x1a1a1a, 0x8a4a20]),
          hood: rng() < 0.6 ? 0x8a1a16 : undefined,
          beard: rng() < 0.5 ? 0x3a2a1a : undefined,
          belt: 0x4a3020,
          armor: kind === 'bandit' && rng() < 0.4 ? 0x6a5040 : undefined,
          sword: kind === 'bandit' ? 'iron' : 'bow',
          eyeColor: 0x2a1a10,
          hairStyle: pick(['short', 'spiky', 'bald'] as const),
        });
        break;
      }
      case 'chief':
        this.humanoid = new Humanoid(
          {
            skin: 0xd09a78,
            shirt: 0x6a1a14,
            pants: 0x3a2a20,
            boots: 0x2a1a12,
            beard: 0xb0401a,
            hair: 0xb0401a,
            hood: 0xa01a12,
            armor: 0x5a4a3a,
            belt: 0xd4af37,
            cape: 0x8a1a12,
            sword: 'iron',
            shield: 0x7a1a12,
            shieldRim: 0x5a4a3a,
            eyeColor: 0x2a1a10,
          },
          1.28,
        );
        break;
      case 'ghoul':
        this.humanoid = new Humanoid(
          {
            skin: 0x6f9a52,
            shirt: 0x3e3a30,
            pants: 0x34302a,
            boots: 0x2a2620,
            eyes: 0xc8ff4a,
            sword: 'none',
            bony: true,
            hairStyle: 'long',
            hair: 0x2a2a24,
          },
          1.02,
        );
        break;
      case 'wraith':
        this.humanoid = new Humanoid({
          skin: 0x9ad0e0,
          shirt: 0x2a4a5a,
          pants: 0x2a4a5a,
          boots: 0x2a4a5a,
          hood: 0x1a3444,
          dress: 0x2a4a5a,
          dressLength: 1.0,
          eyes: 0x8af0ff,
          sword: 'none',
          bony: true,
        });
        this.humanoid.ghostly(0x2a8aa0, 0.55);
        break;
      case 'lich':
        this.humanoid = new Humanoid(
          {
            skin: 0xd8d0bc,
            shirt: 0x2a1a3a,
            pants: 0x2a1a3a,
            boots: 0x1a1020,
            dress: 0x2a1a3a,
            dressLength: 1.0,
            hood: 0x1a1024,
            cape: 0x3a1a4a,
            eyes: 0x8af0ff,
            belt: 0xd4af37,
            sword: 'staff',
            bony: true,
            armor: 0x8a8070,
          },
          1.45,
        );
        break;
    }
    this.root.rotation.order = 'YXZ';
    this.humanoid?.mergeSkin(); // skin + metal in one draw call (render only)
    if (this.humanoid) this.root.add(this.humanoid.root);
    if (this.beast) {
      this.root.add(this.beast.root);
      this.scale = this.beast.scale;
    }
    // elites: bigger, tougher, hit harder, wreathed in embers; they always carry loot
    if (opts.elite) {
      this.elite = true;
      this.maxHp = this.hp = Math.round(this.maxHp * 2.5);
      this.dmgMult = 1.3;
      this.grow(1.18);
    }
    if (opts.dormant) this.humanoid?.setGlow(0.05);
    scene.add(this.root);

    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        x,
        this.position.y + this.def.halfH + this.def.radius,
        z,
      ),
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(this.def.halfH, this.def.radius), this.body);

    // floating health bar
    this.bar = new THREE.Group();
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.13),
      new THREE.MeshBasicMaterial({ color: 0x110808, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    this.barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.09),
      new THREE.MeshBasicMaterial({
        color: this.elite ? new THREE.Color(2.6, 1.6, 0.3) : new THREE.Color(2.2, 0.35, 0.25),
        toneMapped: false,
        depthWrite: false,
      }),
    );
    // white "chip" bar: shows the damage just taken, then drains down to the real value
    this.barGhost = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.09).translate(0.53, 0, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2, 1.8), toneMapped: false, depthWrite: false }),
    );
    this.barGhost.position.set(-0.53, 0, 0.0005);
    this.barFill.position.z = 0.001;
    this.barFill.geometry.translate(0.53, 0, 0);
    this.barFill.position.x = -0.53;
    if (this.elite) {
      // elites: gilded frame
      const frame = new THREE.Mesh(
        new THREE.PlaneGeometry(1.16, 0.19),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.6, 1.1, 0.35),
          toneMapped: false,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      frame.position.z = -0.001;
      this.bar.add(frame);
    }
    this.bar.add(bg, this.barGhost, this.barFill);
    this.bar.renderOrder = 10;
    this.bar.visible = false;
    if (!this.def.boss) scene.add(this.bar);
    this.sync();
  }

  private buildSlime() {
    const color = new THREE.Color(SLIME_COLORS[Math.floor(rng() * SLIME_COLORS.length)]);
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.15,
      metalness: 0.0,
      transparent: true,
      opacity: 0.85,
      emissive: color,
      emissiveIntensity: 0.25,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), mat);
    mesh.scale.set(1, 0.8, 1);
    mesh.castShadow = true;
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.2, 0),
      new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(3), toneMapped: false }),
    );
    mesh.add(core);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMat);
      eye.scale.set(0.8, 1.2, 0.5);
      eye.position.set(sx * 0.18, 0.12, 0.55);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), shine);
      glint.position.set(0.02, 0.03, 0.06);
      eye.add(glint);
      mesh.add(eye);
    }
    const holder = new THREE.Group();
    holder.add(mesh);
    mesh.position.y = 0.5;
    this.root.add(holder);
    this.slime = { mesh, mat, core, color };
  }

  get alive() {
    return this.state !== 'dead';
  }
  canBeHit() {
    return this.state !== 'dead' && this.state !== 'intro';
  } // the roar is a cutscene beat: no free hits
  get isBoss() {
    return !!this.def.boss;
  }
  get engaged() {
    return this.alive && !['dormant', 'idle', 'return'].includes(this.state);
  }

  awaken() {
    if (this.state !== 'dormant') return;
    // only bosses have a roar intro; a struck sleeper simply gets up and fights
    if (!this.def.boss) {
      if (this.buried) this.rise();
      else this.setState('alert');
      return;
    }
    this.humanoid?.setGlow(1);
    this.setState('intro');
  }

  /** Reel after a parry or a heavy blow: wide open. */
  stagger(t: number, riposte = false) {
    if (!this.alive || this.state === 'dormant') return;
    if (this.isBoss) t *= 0.5;
    this.staggerT = t;
    this.riposte = riposte;
    this.setState('stagger');
    this.attack = null;
    this.humanoid?.flash(0, 0);
    damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.4, 0)), 'Staggered', 'info');
  }

  onHit(info: HitInfo) {
    if (!this.canBeHit()) return;
    if (this.state === 'dormant') {
      this.awaken();
      return;
    }
    let dmg = info.damage;
    // caught asleep: the first blow lands as a sneak attack
    const sneak = this.state === 'idle' && (this.campAct === 'sleep' || this.campAct === 'wake');
    if (sneak) {
      dmg = Math.round(dmg * 2.5);
      this.campAct = null;
      feel.freeze(0.12);
      damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.9, 0)), 'SNEAK ATTACK', 'crit');
    }
    const hitPos = this.position
      .clone()
      .add(new THREE.Vector3(0, this.height * 0.55, 0))
      .addScaledVector(info.dir, -this.radius * 0.8);
    // shield skeletons block frontal blows unless they are mid-swing or the hit is heavy
    if (
      this.kind === 'shieldSkel' &&
      !info.heavy &&
      this.state !== 'windup' &&
      this.state !== 'strike' &&
      this.state !== 'stagger'
    ) {
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (fwd.dot(info.dir) < -0.35) {
        dmg = Math.round(dmg * 0.15);
        fx.sparks(hitPos, undefined, 14, 6);
        sfx.block();
        damageNumber(hitPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 'Blocked', 'info');
        this.hp -= dmg;
        this.humanoid && (this.flashT = 0.05);
        this.recoil(info.dir, 0.35);
        if (this.state === 'idle' || this.state === 'return') this.setState('chase');
        return;
      }
    }
    // the first blow after a parry is a riposte: a big, crunchy payoff for timing the shield
    const riposte = this.state === 'stagger' && this.riposte;
    if (riposte) {
      this.riposte = false;
      dmg = Math.round(dmg * 2.6);
      feel.freeze(0.2);
      feel.addShake(0.5);
      fx.sparks(hitPos, new THREE.Color(6, 3.5, 1.2), 30, 11);
      flashLight(hitPos, new THREE.Color(1, 0.7, 0.35), 10, 0.2);
      damageNumber(hitPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 'RIPOSTE', 'crit');
    } else if (this.state === 'stagger') dmg = Math.round(dmg * 1.5);
    this.hp -= dmg;
    this.flashT = info.crit || riposte || sneak ? 0.16 : 0.1;
    this.recoil(info.dir, (info.crit || riposte || sneak ? 1.5 : 1) * (info.heavy ? 1.3 : 1));
    this.chipDelay = 0.45;
    this.barPop = 1;
    damageNumber(
      hitPos.clone().add(new THREE.Vector3(0, 0.6, 0)),
      info.crit || riposte || sneak ? `${dmg}!` : `${dmg}`,
      info.crit || riposte || sneak ? 'crit' : 'hit',
      this,
    );
    const k = this.kind;
    if (k === 'slime') {
      fx.burst(hitPos, this.slime!.color.clone().multiplyScalar(2.5), 14, 4, 0.12);
      sfx.squish();
      this.knock.addScaledVector(info.dir, info.knock * 1.3);
      this.vy = 4;
    } else if (k === 'bandit' || k === 'banditArcher' || k === 'chief') {
      fx.burst(hitPos, new THREE.Color(1.5, 0.15, 0.1), 12, 4, 0.09, 10);
      if (k === 'chief') {
        fx.sparks(hitPos, undefined, 10);
        sfx.clang();
      } else sfx.hit();
      this.knock.addScaledVector(info.dir, info.knock * (k === 'chief' ? 0.1 : 1));
    } else if (k === 'ghoul') {
      fx.burst(hitPos, new THREE.Color(0.6, 1.0, 0.25), 12, 4, 0.1, 10);
      fx.debris(hitPos, new THREE.Color(0x7d8a6a), 3, 4, 0.1);
      sfx.squish();
      this.knock.addScaledVector(info.dir, info.knock * 1.1);
    } else if (k === 'wraith' || k === 'lich') {
      fx.burst(hitPos, FROST[2], 16, 5, 0.12, -1);
      sfx.clang();
      this.knock.addScaledVector(info.dir, info.knock * (k === 'lich' ? 0.06 : 0.8));
    } else if (k === 'skeleton' || k === 'shieldSkel' || k === 'archer' || k === 'mage') {
      fx.sparks(hitPos, undefined, 16);
      fx.debris(hitPos, new THREE.Color(0xe8e2d0), 3, 4, 0.12);
      sfx.impact('bone', !!info.heavy);
      this.knock.addScaledVector(info.dir, info.knock);
    } else if (k === 'wolf' || k === 'spider' || k === 'spiderling') {
      fx.burst(
        hitPos,
        k === 'wolf' ? new THREE.Color(1.6, 0.2, 0.15) : VENOM[1].clone().multiplyScalar(0.6),
        12,
        4,
        0.1,
        10,
      );
      sfx.hit();
      this.knock.addScaledVector(info.dir, info.knock * 1.1);
    } else if (k === 'treant') {
      fx.debris(hitPos, new THREE.Color(0x5a4030), 5, 5, 0.18);
      fx.burst(hitPos, new THREE.Color(0.5, 1.6, 0.3), 10, 4, 0.1, 6);
      sfx.impact('wood', true);
      this.knock.addScaledVector(info.dir, info.knock * 0.06);
    } else {
      fx.sparks(hitPos, k === 'brood' ? VENOM[0] : new THREE.Color(5, 2.5, 0.8), 22, 10);
      fx.debris(hitPos, new THREE.Color(k === 'brood' ? 0x2a1a2e : 0x7c7770), 4, 5, 0.25);
      sfx.clang();
      this.knock.addScaledVector(info.dir, info.knock * 0.08);
    }
    if (this.hp <= 0) {
      this.die(info);
      return;
    }
    if (this.state === 'stagger') return;
    if (rng() >= this.def.poise && this.state !== 'strike') {
      this.setState('hurt');
      this.hurtAnim = 1;
      this.attack = null;
      this.humanoid?.flash(0, 0);
    } else if (this.state === 'idle' || this.state === 'return' || this.state === 'search') {
      this.setState('chase');
    }
    this.lastSeen.copy(game.player.position);
    this.unseenT = 0;
    if (this.isBoss && !this.enraged && this.hp < this.maxHp * 0.5) this.enrage();
  }

  private enrage() {
    this.enraged = true;
    damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.6, 0)), 'ENRAGED', 'crit');
    const c = this.bossColor()[1];
    fx.burst(this.position.clone().add(new THREE.Vector3(0, this.height * 0.6, 0)), c, 70, 9, 0.2);
    shockwave(this.position, 14, c.clone());
    flashLight(this.position.clone().setY(this.position.y + 3), c, 30, 0.8);
    feel.addShake(0.8);
    (sfx.roar(), rumble(0.6, 0.2, 600));
    if (this.humanoid) this.humanoid.setGlow(1.8);
    // roar before going all out
    this.attack = {
      id: 'roar',
      danger: true,
      swing: 'roar',
      min: 0,
      max: 99,
      weight: 0,
      cd: 0,
      windup: 0.3,
      strike: 0.9,
      recover: 0.4,
      peak: 0.25,
      hitU: 0.4,
      hit: (e) => areaHit(e.position, 4.5, 10, e),
    };
    this.setState('windup');
  }

  private die(info: HitInfo) {
    this.setState('dead');
    this.leaveSeat();
    this.campAct = null;
    this.deadT = 0;
    this.bar.visible = false;
    world.removeCollider(this.collider, false);
    const center = this.position.clone().add(new THREE.Vector3(0, this.height * 0.5, 0));
    const k = this.kind;
    if (k === 'slime') {
      fx.burst(center, this.slime!.color.clone().multiplyScalar(3), 40, 7, 0.2);
      sfx.squish();
    } else if (k === 'bandit' || k === 'banditArcher') {
      fx.burst(center, new THREE.Color(1.5, 0.15, 0.1), 20, 5, 0.1, 10);
      sfx.death();
    } else if (k === 'ghoul') {
      fx.burst(center, new THREE.Color(0.6, 1.0, 0.25), 26, 5, 0.12, 8);
      fx.debris(center, new THREE.Color(0x7d8a6a), 10, 5, 0.16);
    } else if (k === 'wraith') {
      fx.burst(center, FROST[2], 50, 6, 0.14, -2);
      shockwave(this.position, 5, FROST[0].clone());
      sfx.hiss();
    } else if (this.humanoid && !this.isBoss) {
      fx.debris(center, new THREE.Color(0xe8e2d0), 16, 6, 0.22);
      fx.burst(center, new THREE.Color(3, 0.6, 0.3), 16, 4, 0.1);
    } else if (!this.isBoss) {
      fx.burst(center, k === 'wolf' ? new THREE.Color(1.6, 0.2, 0.15) : VENOM[0], 24, 5, 0.12, 8);
      if (k === 'wolf') sfx.howl();
    } else {
      const c = this.bossColor();
      fx.debris(center, new THREE.Color(k === 'treant' ? 0x5a4030 : k === 'chief' ? 0x6a4a30 : 0x7c7770), 40, 10, 0.6);
      fx.burst(center, c[0], 140, 12, 0.25);
      fx.explosion(center, 4, c);
      shockwave(this.position, 18, c[1].clone());
      flashLight(center, c[1], 40, 1.2);
      feel.addShake(1.2);
      sfx.slam();
      (sfx.roar(), rumble(0.6, 0.2, 600));
    }
    // killing blow: knocked back along the hit and falls away from it
    this.knock.addScaledVector(info.dir, Math.min(6, info.knock * 0.6) + 2);
    this.deathYaw = Math.atan2(-info.dir.x, -info.dir.z);
    this.root.scale.set(1, 1, 1);
    this.root.rotation.x = this.root.rotation.z = 0;
    this.punch = this.punchV = 0;
    if (this.elite) {
      // elites go down with a moment of their own
      feel.slowmo(0.5);
      feel.addShake(0.6);
      shockwave(this.position, 7, new THREE.Color(3.2, 2, 0.5));
      flashLight(center, new THREE.Color(1, 0.7, 0.3), 16, 0.5);
      fx.burst(center, new THREE.Color(4, 2.6, 0.6), 50, 7, 0.12);
      sfx.slam();
    }
    feel.freeze(this.isBoss ? 0.45 : this.elite ? 0.16 : info.crit ? 0.12 : 0.09);
    // the last foe of a fight falls in slow motion
    fightKills++;
    if (!game.enemies.some((o) => o !== this && o.engaged && o.position.distanceTo(this.position) < 25)) {
      if (fightKills >= 3 && !this.isBoss) feel.slowmo(0.45);
      fightKills = 0;
    }
    if (this.isBoss) {
      feel.slowmo(1.4);
      music.stinger('victory');
    }
    if (rng() < (k === 'slime' ? 0.3 : 0.45)) dropOrb(this.position);
    if (this.isBoss) for (let i = 0; i < 6; i++) dropOrb(this.position);
    // bounty: experience straight away, gold and the odd flask charge on the ground
    const [xp, [g0, g1]] = BOUNTY[k] ?? [10, [1, 3]];
    const xpGain = Math.round(xp * (this.elite ? 3 : 1));
    gainXp(xpGain);
    damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.9, 0)), `+${xpGain} xp`, 'xp');
    dropGold(
      this.position,
      Math.round(range(g0, g1 + 0.99) * (this.elite ? 4 : 1)) | 0,
      this.isBoss ? 2.6 : this.elite ? 1.8 : 1,
    );
    if (this.elite || this.isBoss || (k !== 'spiderling' && rng() < 0.08)) dropOrb(this.position, 'potion');
    this.stars && (this.stars.visible = false);
    onKill?.(this.kind, this);
  }

  markReset() {
    if (this.state === 'dead' && this.def.respawn) this.reset = true;
  }
  /** Scale the model up (elites, bounty targets). */
  grow(s: number) {
    (this.humanoid?.root ?? this.beast?.root ?? this.root.children[0]).scale.multiplyScalar(s);
    this.radius *= s;
    this.height *= s;
  }

  private readyToRespawn() {
    if (!this.def.respawn || this.deadT < 5) return false;
    if (this.deadT < RESPAWN_AFTER && !this.reset) return false;
    return this.home.distanceTo(game.player.position) > RESPAWN_FAR;
  }

  private respawn() {
    this.reset = false;
    if (this.patrol) {
      this.home.copy(this.spawnPos);
      this.patrolI = 0;
    }
    this.hp = this.maxHp;
    this.position.copy(this.home);
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(this.def.halfH, this.def.radius), this.body);
    this.body.setTranslation(
      { x: this.home.x, y: this.home.y + this.def.halfH + this.def.radius, z: this.home.z },
      true,
    );
    this.root.visible = true;
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    this.punch = this.punchV = 0;
    this.ghostK = 1;
    this.dissolving = false;
    this.knock.set(0, 0, 0);
    this.leaveSeat();
    this.campAct = null;
    this.sitK = 0;
    this.rouse = 0;
    this.setState(this.buried ? 'dormant' : 'idle');
    fx.burst(this.position.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Color(1.5, 1.5, 3), 20, 3, 0.1);
  }

  private setState(s: State) {
    this.state = s;
    this.st = 0;
  }
  private bossColor() {
    const k = this.kind;
    return k === 'golem' || k === 'chief' ? FIRE : k === 'treant' ? VENOM : k === 'lich' ? FROST : ARCANE;
  }

  private eye() {
    return this.position.clone().add(new THREE.Vector3(0, this.height * 0.85, 0));
  }

  private pickAttack(dist: number): Atk | null {
    const list = ATTACKS[this.kind].filter(
      (a) =>
        a.weight > 0 && dist >= a.min && dist <= a.max && (this.cds.get(a.id) ?? 0) <= 0 && (!a.phase2 || this.enraged),
    );
    if (!list.length) return null;
    let r = rng() * list.reduce((s, a) => s + a.weight, 0);
    for (const a of list) if ((r -= a.weight) <= 0) return a;
    return list[0];
  }

  private startAttack(a: Atk) {
    this.attack = a;
    this.cds.set(a.id, a.cd * (this.enraged ? 0.7 : 1));
    this.hitDone = false;
    this.glinted = false;
    this.setState('windup');
    a.start?.(this);
    if (this.kind === 'slime') this.attack = { ...a };
  }

  update(dt: number) {
    // far from the player and not fighting: detach from the scene graph and sleep
    // (three.js walks every attached node each frame, visible or not)
    const pp = game.player.position;
    if ((Math.abs(this.position.x - pp.x) > CULL || Math.abs(this.position.z - pp.z) > CULL) && !this.engaged) {
      if (this.root.parent) this.root.removeFromParent();
      if (this.state === 'dead') {
        this.deadT += dt;
        if (this.readyToRespawn()) this.respawn();
      }
      return;
    }
    if (!this.root.parent) scene.add(this.root);
    tickLife(dt);
    this.st += dt;
    this.flashT -= dt;
    this.hurtAnim = Math.max(0, this.hurtAnim - dt * 3);
    for (const [k, v] of this.cds) this.cds.set(k, v - dt);
    this.atkGap -= dt;
    const p = game.player;
    const toPlayer = p.position.clone().sub(this.position).setY(0);
    const dist = (this.distToPlayer = toPlayer.length());
    const playerOk = p.alive && game.mode !== 'dead';
    const speedMul = this.enraged ? 1.3 : 1;
    let move = new THREE.Vector3();
    let moveSpeed = 0;
    let campMoved = false;
    const faceToward = (dir: THREE.Vector3, rate: number) => {
      if (dir.lengthSq() > 1e-6) this.yaw += angleDelta(this.yaw, Math.atan2(dir.x, dir.z)) * damp(rate, dt);
    };

    // line of sight, refreshed a few times a second
    this.losT -= dt;
    if (this.losT <= 0 && this.state !== 'dead' && dist < Math.max(this.def.aggro, 30) + 5) {
      this.losT = range(0.2, 0.35);
      this.canSee = lineOfSight(this.eye(), p.position.clone().add(new THREE.Vector3(0, 1.3, 0)));
    }
    if (this.canSee && playerOk) {
      this.lastSeen.copy(p.position);
      this.unseenT = 0;
    } else this.unseenT += dt;

    switch (this.state) {
      case 'dormant':
        if (this.buried) {
          this.root.visible = false;
          if (playerOk && dist < 9) this.rise();
          break;
        }
        if (playerOk && dist < 16 && this.canSee) this.awaken();
        break;
      case 'rise': {
        // clawing up out of the grave
        const k = Math.min(1, this.st / 1.3);
        this.root.visible = true;
        if (rng() < 0.5) fx.dust(this.position, 2);
        if (this.st > 0.1 && this.st - dt <= 0.1) {
          fx.debris(this.position.clone().setY(this.position.y + 0.3), new THREE.Color(0x4a3a2a), 14, 5, 0.18);
          sfx.hiss();
        }
        faceToward(toPlayer, 4);
        this.riseK = k;
        if (k >= 1) {
          this.riseK = 1;
          this.setState('chase');
        }
        break;
      }
      case 'idle':
        if (this.campable && this.camp === undefined) {
          this.camp = campFor(this);
          if (this.camp) this.joinCamp();
        }
        if (this.camp) {
          campMoved = true;
          if (this.campLife(dt, dist, playerOk)) break;
        } else if (this.patrol) {
          // march the route; the current waypoint becomes "home" so a chase returns to the road
          const wp = this.patrol[this.patrolI];
          const d = wp.clone().sub(this.position).setY(0);
          if (d.length() < 1.2) {
            this.home.copy(wp).setY(heightAt(wp.x, wp.z));
            this.patrolI = (this.patrolI + 1) % this.patrol.length;
            this.wanderT = range(1.5, 3.5);
          } else if ((this.wanderT -= dt) <= 0) {
            move = d.normalize();
            moveSpeed = this.def.speed * 0.36;
          }
        } else {
          this.wanderT -= dt;
          if (this.wanderT <= 0) {
            this.wanderT = range(2, 5);
            this.wanderTarget =
              this.isBoss || this.sentry
                ? null
                : this.home.clone().add(new THREE.Vector3(range(-7, 7), 0, range(-7, 7)));
          }
          if (this.wanderTarget) {
            const d = this.wanderTarget.clone().sub(this.position).setY(0);
            if (d.length() < 0.6) this.wanderTarget = null;
            else {
              move = d.normalize();
              moveSpeed = this.def.speed * 0.3;
            }
          }
        }
        // spots you only if it can actually see you (or you're right on top of it)
        if (playerOk && ((dist < this.def.aggro && this.canSee) || dist < 2.5)) this.alert();
        break;
      case 'alert':
        faceToward(toPlayer, 8);
        if (this.st > 0.45) this.setState('chase');
        break;
      case 'intro': {
        // boss entrance: rise, roar, shockwave
        faceToward(toPlayer, 3);
        if (!this.introDone && this.st > 0.5) {
          this.introDone = true;
          const [name, sub] = this.def.boss!;
          damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.5, 0)), `${name}!`, 'crit');
          onBossIntro?.(name, sub);
          shockwave(this.position, 12, new THREE.Color(4, 1.4, 0.4));
          fx.burst(
            this.position.clone().add(new THREE.Vector3(0, this.height * 0.5, 0)),
            this.bossColor()[1],
            60,
            8,
            0.18,
          );
          feel.addShake(0.9);
          (sfx.roar(), rumble(0.6, 0.2, 600));
        }
        if (this.st > 2.4) this.setState('chase');
        break;
      }
      case 'chase':
      case 'search': {
        if (!playerOk || this.position.distanceTo(this.home) > this.def.leash) {
          this.setState('return');
          break;
        }
        // lose interest if hidden for a while: walk to where you were last seen, then give up
        if (this.unseenT > 1.2 && !this.isBoss) {
          if (this.unseenT - dt <= 1.2)
            damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.4, 0)), '?', 'alert');
          const d = this.lastSeen.clone().sub(this.position).setY(0);
          if (d.length() < 1.5 || this.unseenT > 7) {
            this.setState('return');
            break;
          }
          move = d.normalize();
          moveSpeed = this.def.speed * 0.7;
          break;
        }
        const keep = this.def.keep;
        if (this.sentry) {
          faceToward(toPlayer, 6);
        } else if (keep) {
          // ranged: hold a comfortable distance and sidestep
          this.strafeT -= dt;
          if (this.strafeT <= 0) {
            this.strafeT = range(1.2, 2.5);
            this.strafeDir *= -1;
          }
          const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(this.strafeDir);
          if (dist < keep[0]) move = toPlayer.clone().normalize().negate().add(side.multiplyScalar(0.4)).normalize();
          else if (dist > keep[1]) move = toPlayer.clone().normalize();
          else move = side;
          moveSpeed = this.def.speed * (dist < keep[0] ? 1 : 0.55);
          faceToward(toPlayer, 6);
          // mages blink away when cornered
          if (this.kind === 'mage' && dist < 3 && (this.cds.get('blink') ?? 0) <= 0) this.blink();
        } else if ((this.kind === 'wolf' || this.kind === 'spider') && dist < 6.5 && this.atkGap > 0) {
          // pack hunters circle their prey between lunges
          const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(this.strafeDir);
          move = side.addScaledVector(toPlayer.clone().normalize(), dist > 4.5 ? 0.6 : -0.3).normalize();
          moveSpeed = this.def.speed * 0.55;
        } else if (
          !this.isBoss &&
          !this.sentry &&
          dist < this.def.range + 2.5 &&
          meleeAttackers(this) >= MELEE_TOKENS
        ) {
          // others are already swinging: circle just out of reach, feinting in and out
          this.strafeT -= dt;
          if (this.strafeT <= 0) {
            this.strafeT = range(1.0, 2.2);
            this.strafeDir *= -1;
          }
          const side = new THREE.Vector3(toPlayer.z, 0, -toPlayer.x).normalize().multiplyScalar(this.strafeDir);
          const want = this.def.range + 1.2;
          move = side.addScaledVector(toPlayer.clone().normalize(), dist > want ? 0.7 : -0.6).normalize();
          moveSpeed = this.def.speed * 0.45;
          faceToward(toPlayer, 6);
          break;
        } else {
          move = toPlayer.clone().normalize();
          moveSpeed = this.def.speed * speedMul * (dist < this.def.range ? 0 : 1);
        }
        if (
          this.atkGap <= 0 &&
          this.st > 0.25 &&
          this.canSee &&
          (this.isBoss || this.sentry || !!this.def.keep || meleeAttackers(this) < MELEE_TOKENS)
        ) {
          const a = this.pickAttack(dist);
          if (a) this.startAttack(a);
        }
        break;
      }
      case 'windup': {
        const a = this.attack!;
        const k = Math.min(1, this.st / a.windup);
        faceToward(toPlayer, a.track ?? (this.isBoss ? 3 : 6));
        // telegraph: glow red as the attack charges
        if (this.humanoid) this.humanoid.flash(0xff2a10, k * k * (this.isBoss ? 0.8 : 1.6));
        if (this.slime) this.slime.mat.emissiveIntensity = 0.25 + k * 1.5;
        a.during?.(this, dt);
        // a beat before the blow: a star flares on the weapon (gold = parry it, red = get out)
        if (!this.glinted && this.st >= a.windup / speedMul - Math.min(0.3, a.windup * 0.45)) {
          this.glinted = true;
          this.glintCue(a);
        }
        if (this.st >= a.windup / speedMul) {
          this.setState('strike');
          this.hitDone = false;
          if (this.kind === 'slime') {
            this.vy = 6;
            this.knock.copy(toPlayer.clone().normalize().multiplyScalar(9));
            sfx.squish();
          } else if (a.swing || this.beast) sfx.swoosh(this.isBoss ? 0.5 : 0.85);
          if (a.hop) {
            this.vy = a.hop;
            this.grounded = false;
          }
          this.humanoid?.flash(0, 0);
          if (this.slime) this.slime.mat.emissiveIntensity = 0.25;
        }
        break;
      }
      case 'strike': {
        const a = this.attack!;
        if (a.lunge) {
          move = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
          moveSpeed = a.lunge * (1 - (this.st / a.strike) * 0.5);
        }
        a.during?.(this, dt);
        if (this.kind === 'slime') {
          if (!this.hitDone && dist < 1.4) {
            this.hitDone = true;
            if (p.takeDamage(8, this.position, { attacker: this }) === 'hit') sfx.hit();
          }
          if (this.st > 0.45) this.setState('recover');
        } else {
          const u = this.st / a.strike;
          const peak = a.peak ?? 0.4,
            hitU = a.hitU ?? 0.6;
          const hitAt = a.swing ? (hitU - peak) / (1 - peak) : 0.3;
          if (!this.hitDone && u >= hitAt && a.hit) {
            this.hitDone = true;
            a.hit(this);
          }
          if (u >= 1) this.setState('recover');
        }
        break;
      }
      case 'recover': {
        const a = this.attack;
        if (this.st > (a?.recover ?? 0.7) / speedMul) {
          const next = a?.next ? ATTACKS[this.kind].find((x) => x.id === a.next) : null;
          if (next && playerOk && dist < 4) {
            this.startAttack(next);
            break;
          }
          this.atkGap = this.isBoss ? range(0.2, 0.8) : range(0.4, 1.4);
          this.strafeDir = rng() < 0.5 ? 1 : -1;
          this.setState(playerOk ? 'chase' : 'return');
        }
        break;
      }
      case 'hurt':
        if (this.st > 0.35) this.setState('chase');
        break;
      case 'stagger':
        if (this.st > this.staggerT) this.setState('chase');
        break;
      case 'return': {
        const d = this.home.clone().sub(this.position).setY(0);
        if (d.length() < 1.5) {
          this.setState('idle');
          this.hp = this.maxHp;
          break;
        }
        move = d.normalize();
        moveSpeed = this.def.speed * 0.8;
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.2 * dt);
        if (playerOk && dist < this.def.aggro * 0.6 && this.canSee) this.setState('chase');
        break;
      }
      case 'dead':
        this.deadT += dt;
        this.corpse(dt);
        if (this.readyToRespawn()) this.respawn();
        if ((this.summoned || (!this.def.respawn && this.kind === 'spiderling')) && this.deadT > 4) this.cleanup();
        break;
    }

    // Slimes move in hops
    if (
      this.kind === 'slime' &&
      (this.state === 'chase' || this.state === 'idle' || this.state === 'return' || this.state === 'search') &&
      moveSpeed > 0
    ) {
      this.hopT -= dt;
      if (this.grounded && this.hopT <= 0) {
        this.vy = 5.5;
        this.hopT = range(0.5, 0.8);
      }
      if (this.grounded) moveSpeed *= 0.15;
    }
    if (this.sentry) moveSpeed = 0;

    if (this.state !== 'dead' && !campMoved) this.move(dt, move.multiplyScalar(moveSpeed));
    if (
      moveSpeed > 0 &&
      this.state !== 'windup' &&
      this.state !== 'strike' &&
      !this.def.keep &&
      !(this.kind === 'wolf' && this.state === 'chase' && dist < 6.5)
    )
      faceToward(move, 8);
    else if (moveSpeed > 0 && this.state === 'strike' && this.attack?.lunge) {
      /* keep heading */
    } else if ((this.kind === 'wolf' || this.kind === 'spider') && this.state === 'chase') faceToward(toPlayer, 6);
    this.animate(dt);
  }

  private alert() {
    this.setState('alert');
    damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.4, 0)), '!', 'alert');
    if (this.kind === 'wolf' && rng() < 0.6) sfx.howl();
    else if (this.distToPlayer < 30) onAlert?.(this);
    if (this.humanoid && CAMP_KINDS.includes(this.kind) && this.distToPlayer < 30 && mayBark(1.5))
      bark(this.humanoid.head, pick(LINES_ALERT), 0.5, 2.2);
    this.campAct = null;
    // call nearby friends of the same kind (or camp) that can see this one; sleepers take a moment to wake
    for (const e of game.enemies) {
      if (e === this || e.state !== 'idle' || (e.kind !== this.kind && (!this.camp || e.camp !== this.camp))) continue;
      if (e.position.distanceTo(this.position) < 12) {
        if (e.campAct === 'sleep') e.wake(range(1.3, 2.4));
        else if (e.campAct !== 'wake') {
          e.setState('alert');
          e.st = -range(0.1, 0.5);
        }
      }
    }
  }

  private blink() {
    this.cds.set('blink', 7);
    const from = this.position.clone();
    fx.burst(from.clone().setY(from.y + 1), ARCANE[0], 30, 4, 0.14);
    const away = this.position.clone().sub(game.player.position).setY(0).normalize();
    const a = Math.atan2(away.x, away.z) + range(-0.8, 0.8);
    const to = new THREE.Vector3(this.position.x + Math.sin(a) * 9, 0, this.position.z + Math.cos(a) * 9);
    to.y = heightAt(to.x, to.z);
    if (!lineOfSight(from.clone().setY(from.y + 1), to.clone().setY(to.y + 1))) return;
    this.position.copy(to);
    this.body.setTranslation({ x: to.x, y: to.y + this.def.halfH + this.def.radius, z: to.z }, true);
    fx.burst(to.clone().setY(to.y + 1), ARCANE[0], 30, 4, 0.14);
    sfx.fire();
  }

  /** Already defeated in a saved game: gone without a trace or a reward. */
  vanish() {
    if (this.state === 'dead') return;
    this.setState('dead');
    this.deadT = 999;
    this.hp = 0;
    this.root.visible = false;
    this.bar.visible = false;
    world.removeCollider(this.collider, false);
  }

  private cleanup() {
    scene.remove(this.root, this.bar);
    const i = game.enemies.indexOf(this);
    if (i >= 0) game.enemies.splice(i, 1);
    const j = game.targets.indexOf(this);
    if (j >= 0) game.targets.splice(j, 1);
  }

  private move(dt: number, v: THREE.Vector3) {
    this.vy -= 25 * dt;
    this.knock.multiplyScalar(Math.max(0, 1 - 6 * dt));
    // enemies don't swim: stop at the edge of water too deep to wade (knockback can still shove them in)
    if (v.x !== 0 || v.z !== 0) {
      const sp = Math.hypot(v.x, v.z) || 1;
      const ahead = waterDepthAt(this.position.x + (v.x / sp) * 1.2, this.position.z + (v.z / sp) * 1.2);
      if (ahead > 1.2 && ahead > waterDepthAt(this.position.x, this.position.z)) {
        v.x = 0;
        v.z = 0;
      }
    }
    const desired = { x: (v.x + this.knock.x) * dt, y: this.vy * dt, z: (v.z + this.knock.z) * dt };
    charController.computeColliderMovement(this.collider, desired);
    const mv = charController.computedMovement();
    const was = this.grounded;
    this.grounded = charController.computedGrounded();
    if (this.grounded && this.vy < 0) {
      if (!was && this.slime) this.slime.mesh.scale.set(1.3, 0.55, 1.3); // squash on landing
      this.vy = -1;
    }
    const t = this.body.translation();
    const next = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z };
    const ground = heightAt(next.x, next.z);
    if (next.y < ground - 2) next.y = ground + this.def.halfH + this.def.radius;
    this.body.setNextKinematicTranslation(next);
    this.position.set(next.x, next.y - this.def.halfH - this.def.radius, next.z);
    this.speedNow = Math.hypot(mv.x, mv.z) / Math.max(dt, 1e-4);
  }

  private animate(dt: number) {
    this.sync();
    if (this.elite && this.alive && rng() < 0.35) {
      const a = rng() * Math.PI * 2,
        r = this.radius * 1.1;
      fx.fire(
        this.position.clone().add(new THREE.Vector3(Math.cos(a) * r, range(0.1, this.height * 0.9), Math.sin(a) * r)),
        1,
        0.04,
        0.07,
      );
    }
    const a = this.attack;
    if (this.humanoid) {
      let action: Pose | null = null;
      let w = 0;
      if (a && a.swing && (this.state === 'windup' || this.state === 'strike' || this.state === 'recover')) {
        const peak = a.peak ?? 0.4;
        let u = 0;
        if (this.state === 'windup') u = Math.min(1, this.st / a.windup) * peak;
        else if (this.state === 'strike') u = peak + Math.min(1, this.st / a.strike) * (1 - peak) * 0.9;
        else u = 0.9 + Math.min(1, this.st / a.recover) * 0.1;
        action = samplePose(SWINGS[a.swing], u, IDLE_POSE);
        w = 1;
      } else if (this.state === 'intro') {
        action = samplePose(SWINGS.roar, Math.min(1, this.st / 2.4), IDLE_POSE);
        w = 1;
      } else if (this.state === 'rise') {
        action = samplePose(SWINGS.roar, 0.3 + this.riseK * 0.5, IDLE_POSE);
        w = 1 - this.riseK * 0.6;
      }
      const ranged = this.kind === 'archer';
      let nod = 0,
        talk = 0;
      if (this.state !== 'idle') {
        this.sitK = Math.max(0, this.sitK - dt * 4);
        if (this.campAct) this.campAct = null;
      }
      if (!action && this.sitK + (this.campAct ? 1 : 0) > 0) {
        const c = this.campPose(dt);
        if (c) {
          action = c.pose;
          w = c.w;
          nod = c.nod;
          talk = c.talk;
        }
      }
      this.humanoid.update(dt, {
        sit: this.sitK,
        sitY: this.campSeat ? this.campSeat.y - this.position.y : 0.44,
        nod,
        talk,
        speak: talk * 0.7,
        speed: this.state === 'dead' ? 0 : Math.min(this.speedNow, 8),
        grounded: true,
        action,
        actionWeight: w,
        hurt: this.state === 'stagger' ? 0.8 + Math.sin(this.st * 8) * 0.2 : this.hurtAnim,
        dead: this.state === 'dead' ? this.deadT : undefined,
        combat: !ranged && !this.isBoss && this.state !== 'idle',
        block: this.kind === 'shieldSkel' && (this.state === 'chase' || this.state === 'alert') ? 1 : 0,
      });
      // a sleeper's "z z"
      if (this.campAct === 'sleep' && this.sitK > 0.7 && this.state === 'idle') {
        this.snore ??= new Snore();
        this.snore.update(dt, this.humanoid.head.getWorldPosition(_snoreAt).add(_barUp.set(0.15, 0.35, 0)));
      } else this.snore?.update(dt, null);
      // spirits float above the ground and sway
      if (this.kind === 'wraith' || this.kind === 'lich') {
        const t = game.time * 1.6 + this.home.x;
        this.humanoid.root.position.y = (this.kind === 'wraith' ? 0.45 : 0.25) + Math.sin(t) * 0.12;
        if (this.alive && rng() < 0.3)
          fx.fire(
            this.position.clone().add(new THREE.Vector3(range(-0.3, 0.3), range(0.1, 0.6), range(-0.3, 0.3))),
            1,
            0.05,
            0.12,
            FROST,
          );
      }
      if (this.flashT > 0) this.humanoid.flash(0xffffff, 2.5);
      else if (this.state !== 'windup' && this.state !== 'dormant') this.humanoid.flash(0, 0);
      if (this.kind === 'golem' && this.enraged) {
        if (rng() < 0.3)
          fx.fire(
            this.position.clone().add(new THREE.Vector3(range(-0.8, 0.8), range(1.5, 4), range(-0.8, 0.8))),
            1,
            0.1,
            0.2,
          );
      }
      if (this.kind === 'treant' && this.state !== 'dead' && rng() < 0.08)
        fx.fire(
          this.position.clone().add(new THREE.Vector3(range(-1.5, 1.5), range(3, 6), range(-1.5, 1.5))),
          1,
          0.2,
          0.12,
          VENOM,
        );
    }
    if (this.beast) {
      let mode: BeastMode = 'idle';
      let k = 0;
      if (this.state === 'windup' && a) {
        mode = a.id === 'web' || a.id === 'webs' || a.id === 'venom' ? 'spit' : a.id === 'brood' ? 'rear' : 'windup';
        k = Math.min(1, this.st / a.windup);
      } else if (this.state === 'strike' && a) {
        mode = 'strike';
        k = Math.min(1, this.st / a.strike);
      } else if (this.state === 'recover') {
        mode = 'recover';
        k = 1;
      } else if (this.state === 'hurt' || this.state === 'stagger') {
        mode = 'hurt';
        k = this.state === 'stagger' ? 1 : this.hurtAnim;
      } else if (this.state === 'dead') mode = 'dead';
      else if (this.state === 'alert' && this.kind === 'wolf') {
        mode = 'howl';
        k = Math.sin(Math.min(1, this.st / 0.45) * Math.PI);
      } else if (this.state === 'intro') {
        mode = 'rear';
        k = Math.sin(Math.min(1, this.st / 2.4) * Math.PI);
      }
      const flash = this.flashT > 0 ? 2 : this.state === 'windup' && a ? Math.min(1, this.st / a.windup) ** 2 * 0.8 : 0;
      this.beast.update(dt, {
        speed: this.state === 'dead' ? 0 : this.speedNow,
        mode,
        k,
        deadT: this.deadT,
        flash,
        flashColor: this.flashT > 0 ? 0xffffff : 0xff2a10,
      });
    }
    if (this.slime) {
      const s = this.slime.mesh.scale;
      s.lerp(new THREE.Vector3(1, this.grounded ? 0.8 : 1.15, 1), damp(10, dt));
      if (this.state === 'windup') s.set(1.25, 0.6 + Math.sin(this.st * 40) * 0.04, 1.25);
      if (this.state === 'dead') s.multiplyScalar(Math.max(0, 1 - dt * 6));
      this.slime.mat.emissive.set(this.flashT > 0 ? 0xffffff : this.slime.color);
      this.slime.core.rotation.y += dt * 2;
    }
    // dizzy stars while staggered
    if (this.state === 'stagger') {
      if (!this.stars) {
        this.stars = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const s = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.09, 0),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4, 1.2), toneMapped: false }),
          );
          s.position.set(Math.cos(i * 2.1) * 0.4, 0, Math.sin(i * 2.1) * 0.4);
          this.stars.add(s);
        }
        scene.add(this.stars);
      }
      this.stars.visible = true;
      this.stars.position.copy(this.position).setY(this.position.y + this.height + 0.25);
      this.stars.rotation.y += dt * 5;
    } else if (this.stars) this.stars.visible = false;
    // hit recoil spring: squash on impact, lean away from the blow, wobble back
    this.punchV += (-this.punch * 420 - this.punchV * 22) * Math.min(dt, 1 / 30);
    this.punch += this.punchV * Math.min(dt, 1 / 30);
    if (Math.abs(this.punch) > 1e-4 || Math.abs(this.punchV) > 1e-3) {
      const q = this.punch;
      if (this.state !== 'dead') {
        this.root.scale.set(1 + q * 0.5, 1 - q * 0.6, 1 + q * 0.5);
        this.root.rotation.x = this.leanZ * q * 2.2;
        this.root.rotation.z = -this.leanX * q * 2.2;
      }
    } else if (this.state !== 'dead' && this.root.scale.y !== 1) {
      this.root.scale.set(1, 1, 1);
      this.root.rotation.x = this.root.rotation.z = 0;
    }
    // health bar
    const showBar =
      !this.isBoss && this.alive && this.hp < this.maxHp && camera.position.distanceTo(this.position) < 30;
    this.bar.visible = showBar;
    const k = Math.max(0.001, this.hp / this.maxHp);
    if ((this.chipDelay -= dt) <= 0) this.ghostK = Math.max(k, this.ghostK - dt * 0.9);
    if (showBar) {
      this.bar.position.copy(this.position).add(_barUp.set(0, this.height + 0.35, 0));
      this.bar.quaternion.copy(camera.quaternion);
      this.barFill.scale.x = k;
      this.barGhost.scale.x = Math.max(k, this.ghostK);
      this.barPop = Math.max(0, this.barPop - dt * 6);
      const s = (this.elite ? 1.3 : 1) * (1 + this.barPop * 0.18);
      this.bar.scale.set(s, s * (1 + this.barPop * 0.25), 1);
    }
  }

  private deathYaw = 0;
  /** Kick the recoil spring; `dir` is the direction the blow travels. */
  private recoil(dir: THREE.Vector3, amount: number) {
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    // the blow's direction in the body's own frame (x right, z forward)
    this.leanX = dir.x * cy - dir.z * sy;
    this.leanZ = dir.x * sy + dir.z * cy;
    const heft = this.isBoss ? 0.25 : this.elite ? 0.7 : 1;
    this.punchV += 3.2 * amount * heft;
  }

  /** The flare that tells you when to parry (gold) or to get away (red). */
  private glintCue(a: Atk) {
    const k = this.kind;
    if (k === 'slime' || k === 'spiderling') return;
    if (a.windup < 0.3 && !a.danger) return; // quick follow-ups in a chain: the opener already warned you
    const color = a.danger ? feel.glintDanger : feel.glintParry; // [a11y] palette: fx.ts setGlintPalette
    if (this.distToPlayer < 25) sfx.glint(!!a.danger);
    const size = (a.danger ? 1.6 : 1.05) * (this.isBoss ? 1.9 : this.elite ? 1.25 : 1);
    const h = this.humanoid;
    if (h) {
      const anchor = a.danger
        ? h.head
        : h.blade
          ? h.bladeTip
          : (h.staffOrb ?? (k === 'archer' || k === 'banditArcher' ? h.rig.handL : h.head));
      h.root.updateMatrixWorld(true);
      glint(anchor.getWorldPosition(_glintAt), color, size, a.danger ? 0.45 : 0.32, anchor);
    } else {
      // beasts: a flash in the eyes
      _glintAt
        .set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
        .multiplyScalar(this.radius * 1.05)
        .add(this.position);
      _glintAt.y += this.height * 0.6;
      glint(_glintAt, color, size, 0.3);
    }
  }

  /** Death: slide back with the blow, lie still, then crumble into embers and ash. */
  private corpse(dt: number) {
    const t = this.deadT;
    if (t < 0.7 && this.knock.lengthSq() > 0.01) {
      const outdoors = Math.abs(this.position.y - heightAt(this.position.x, this.position.z)) < 0.4;
      this.position.addScaledVector(this.knock, dt);
      this.knock.multiplyScalar(Math.max(0, 1 - 7 * dt));
      if (outdoors) {
        this.position.y = heightAt(this.position.x, this.position.z);
        this.root.position.y = this.position.y;
      }
      this.root.position.x = this.position.x;
      this.root.position.z = this.position.z;
    }
    if (t < 0.4 && !this.slime) this.yaw += angleDelta(this.yaw, this.deathYaw) * damp(14, dt);
    if (this.slime) {
      if (t > 0.6) this.root.visible = false;
      return;
    }
    const lie = this.isBoss ? 3 : 1.1,
      melt = this.isBoss ? 2.2 : 1.1;
    if (t < lie || !this.root.visible) return;
    const k = (t - lie) / melt;
    const sz = this.isBoss ? 2.2 : this.scale * (this.elite ? 1.2 : 1);
    if (!this.dissolving) {
      this.dissolving = true;
      if (this.distToPlayer < 18) sfx.dissolve();
    }
    if (k < 1) {
      // embers lift off the body as it sinks
      const n = (this.isBoss ? 120 : 45) * dt * (1 - k * 0.5);
      const hot = this.emberColor();
      for (let i = 0; i < n + (rng() < n % 1 ? 1 : 0) - (n % 1); i++) {
        const a = rng() * Math.PI * 2,
          r = Math.sqrt(rng()) * this.radius * (this.humanoid ? 1.6 : 1.2);
        _glintAt.set(
          this.position.x + Math.cos(a) * r,
          this.root.position.y + range(0.05, 0.35) * sz,
          this.position.z + Math.sin(a) * r,
        );
        fx.ash(_glintAt, hot, sz);
      }
      this.root.position.y -= dt * (this.isBoss ? 0.5 : 0.35);
      if (k > 0.7) {
        const f = 1 - (k - 0.7) / 0.3;
        this.root.scale.set(1, Math.max(0.05, f), 1);
      }
    } else {
      this.root.visible = false;
      _glintAt.copy(this.position).setY(this.root.position.y + 0.1);
      fx.ashPuff(_glintAt, this.emberColor(), this.isBoss ? 14 : 5, sz);
    }
  }
  private emberColor() {
    const k = this.kind;
    return k === 'wraith' || k === 'lich'
      ? FROST[2]
      : k === 'ghoul' || k === 'treant' || k === 'brood' || k === 'spider'
        ? VENOM[0]
        : FIRE[0];
  }

  riseK = 1;
  /** Ghouls: burst out of the ground and attack. */
  rise() {
    if (this.state !== 'dormant') return;
    this.riseK = 0;
    this.setState('rise');
    this.root.visible = true;
  }
  /** The Hollow King vanishes and reappears behind the player. */
  blinkBehind() {
    const p = game.player;
    fx.burst(this.position.clone().setY(this.position.y + 1.5), FROST[2], 40, 5, 0.14);
    const back = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(5);
    const to = p.position.clone().add(back);
    if (
      to.distanceTo(this.home) > this.def.leash - 4 ||
      !lineOfSight(p.position.clone().setY(p.position.y + 1), to.clone().setY(heightAt(to.x, to.z) + 1))
    )
      return;
    to.y = heightAt(to.x, to.z);
    this.position.copy(to);
    this.body.setTranslation({ x: to.x, y: to.y + this.def.halfH + this.def.radius, z: to.z }, true);
    this.yaw = Math.atan2(p.position.x - to.x, p.position.z - to.z);
    fx.burst(to.clone().setY(to.y + 1.5), FROST[2], 40, 5, 0.14);
    sfx.fire();
  }

  // ---------- camp life ----------
  private talkT = 0;
  private campW = 0;
  private campLast: Pose | null = null;

  private joinCamp() {
    const c = this.camp!;
    c.members.push(this);
    this.campGuard = Math.hypot(this.home.x - c.fire.x, this.home.z - c.fire.z) > 8;
    this.campT = range(0, 2);
  }
  private leaveSeat() {
    if (this.campSeat) this.campSeat.taken = null;
    this.campSeat = null;
    this.visOff.set(0, 0, 0);
  }
  /** Roused: blink awake, get up, then raise the alarm. */
  wake(delay: number) {
    if (this.campAct !== 'sleep') return;
    this.campAct = 'wake';
    this.campT = delay;
    if (this.humanoid && this.distToPlayer < 25 && mayBark(1)) bark(this.humanoid.head, pick(LINES_WAKE), 0.5, 2);
  }
  /** The other half of a gate pair, if they're still about. */
  private guardPartner(): Enemy | null {
    let best: Enemy | null = null,
      bd = 14;
    for (const m of this.camp!.members) {
      if (m === this || !m.campGuard || !m.alive) continue;
      const d = m.home.distanceTo(this.home);
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    return best;
  }
  private watcher() {
    return this.camp!.members.find((m) => m.alive && !m.campGuard && m.state === 'idle') ?? null;
  }

  private pickCampAct(night: boolean) {
    const prev = this.campAct;
    let act: CampAct;
    if (this.campGuard && this.guardPartner()) act = 'patrol';
    else if (night) act = this.watcher() === this ? (rng() < 0.6 ? 'sit' : 'warm') : 'sleep';
    else if (prev === 'sleep') act = 'stretch';
    else {
      const r = rng(),
        melee = this.kind === 'bandit';
      act = r < 0.36 ? 'sit' : r < 0.62 ? (melee ? 'sharpen' : 'sit') : r < 0.84 ? 'warm' : 'stretch';
      if (act === prev && act !== 'sit') act = 'sit';
    }
    if (act === 'sit' || act === 'sharpen' || act === 'sleep') {
      if (!this.campSeat) {
        let best: CampSeat | null = null,
          bd = Infinity;
        for (const s of this.camp!.seats) {
          if (s.taken) continue;
          const d = Math.hypot(s.x - this.position.x, s.z - this.position.z);
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        if (best) {
          best.taken = this;
          this.campSeat = best;
        } else act = night ? 'warm' : 'stretch';
      }
    }
    this.campAct = act;
    this.campT = act === 'stretch' ? 3.3 : act === 'sleep' || act === 'patrol' ? 1e9 : range(10, 24);
  }

  /** Where the current activity wants us standing (for seats: just in front, the body then slides back onto it). */
  private campTarget(out: THREE.Vector3) {
    const c = this.camp!,
      act = this.campAct;
    if (this.campSeat && (act === 'sit' || act === 'sharpen' || act === 'sleep')) {
      const s = this.campSeat;
      return out.set(s.x + Math.sin(s.yaw) * 0.7, 0, s.z + Math.cos(s.yaw) * 0.7);
    }
    if (act === 'warm') {
      const a = Math.atan2(this.home.z - c.fire.z, this.home.x - c.fire.x) + ((c.members.indexOf(this) % 3) - 1) * 0.5;
      return out.set(c.fire.x + Math.cos(a) * 2.0, 0, c.fire.z + Math.sin(a) * 2.0);
    }
    if (act === 'patrol') {
      const m = this.guardPartner();
      if (m) {
        const ax = (this.home.x + m.home.x) / 2,
          az = (this.home.z + m.home.z) / 2;
        const bx = ax + (c.fire.x - ax) * 0.45,
          bz = az + (c.fire.z - az) * 0.45;
        const far = Math.floor((game.time + c.seed) / 13) % 2 === 1;
        const L = Math.hypot(bx - ax, bz - az) || 1,
          side = c.members.indexOf(this) < c.members.indexOf(m) ? 0.75 : -0.75;
        const px = (-(bz - az) / L) * side,
          pz = ((bx - ax) / L) * side;
        return far ? out.set(bx + px, 0, bz + pz) : out.set(ax + px, 0, az + pz);
      }
    }
    return out.copy(this.position);
  }

  /** Idle round the fire. Returns true when it has dealt with spotting the player itself (asleep / waking). */
  private campLife(dt: number, dist: number, playerOk: boolean): boolean {
    const c = this.camp!;
    const night = sleepTime();
    this.talkT -= dt;
    // camp chatter, paced by the first member still standing
    if (c.members.find((m) => m.alive) === this && (c.barkT -= dt) <= 0) {
      c.barkT = range(7, 15);
      const awake = c.members.filter((m) => m.alive && m.state === 'idle' && m.campAct !== 'sleep' && m.humanoid);
      const who = awake.length ? pick(awake) : null;
      if (who && who.distToPlayer < 28 && mayBark(4)) {
        bark(who.humanoid!.head, pick(night ? LINES_NIGHT : LINES_DAY), 0.5);
        who.talkT = 2.2;
      }
    }
    if (this.campAct === 'wake') {
      this.sitK = Math.max(0, this.sitK - dt * 1.4);
      this.yaw +=
        angleDelta(
          this.yaw,
          Math.atan2(game.player.position.x - this.position.x, game.player.position.z - this.position.z),
        ) * damp(2, dt);
      this.speedNow = 0;
      this.placeCamp();
      if ((this.campT -= dt) <= 0) {
        this.campAct = null;
        this.rouse = 0;
        if (playerOk) this.alert();
      }
      return true;
    }
    if (this.campAct === 'sleep' && this.sitK > 0.5 && night) {
      // asleep: only noise close by wakes them, and slowly; sprinting is loud, creeping is quiet
      const p = game.player,
        sp = Math.hypot(p.vel.x, p.vel.z);
      const loud = p.sprinting ? 2.6 : sp > 0.6 ? 0.9 : 0.25;
      if (playerOk && dist < 10) this.rouse += dt * loud * (1.25 - dist / 10) * 1.3;
      else this.rouse = Math.max(0, this.rouse - dt * 0.1);
      this.placeCamp();
      if (this.rouse >= 1) this.wake(range(0.9, 1.4));
      return true;
    }
    const wantSleep = night && !this.campGuard && this.watcher() !== this;
    this.campT -= dt;
    // joining (the player is still far off) or the clock jumped: be there already
    const snap = (this.campAct === null && this.st < 0.1 && this.distToPlayer > 60) || clockJumped();
    if (!this.campAct || this.campT <= 0 || wantSleep !== (this.campAct === 'sleep') || snap) this.pickCampAct(night);
    const act = this.campAct!;
    const seated = act === 'sit' || act === 'sharpen' || act === 'sleep';
    const tgt = this.campTarget(_campTgt);
    if (snap) {
      this.position.x = tgt.x;
      this.position.z = tgt.z;
      if (this.campSeat && (act === 'sit' || act === 'sharpen' || act === 'sleep')) {
        this.yaw = this.campSeat.yaw;
        this.sitK = 1;
      }
    }
    const dx = tgt.x - this.position.x,
      dz = tgt.z - this.position.z,
      d = Math.hypot(dx, dz);
    if (d > 0.15) {
      if (this.sitK > 0) {
        this.sitK = Math.max(0, this.sitK - dt * 2);
        this.speedNow = 0;
      } else {
        if (this.campSeat && !seated) this.leaveSeat();
        const v = this.def.speed * (act === 'patrol' ? 0.36 : 0.32),
          step = Math.min(d, v * dt);
        this.position.x += (dx / d) * step;
        this.position.z += (dz / d) * step;
        this.yaw += angleDelta(this.yaw, Math.atan2(dx, dz)) * damp(6, dt);
        this.speedNow = v;
      }
    } else {
      this.speedNow = 0;
      if (!seated && this.sitK > 0) this.sitK = Math.max(0, this.sitK - dt * 2);
      if (this.campSeat && !seated && this.sitK <= 0) this.leaveSeat();
      let face = this.yaw;
      if (seated && this.campSeat) face = this.campSeat.yaw;
      else if (act === 'warm') face = Math.atan2(c.fire.x - this.position.x, c.fire.z - this.position.z);
      else if (act === 'patrol')
        face =
          Math.floor((game.time + c.seed) / 13) % 2
            ? Math.atan2(c.fire.x - this.position.x, c.fire.z - this.position.z)
            : Math.atan2(this.position.x - c.fire.x, this.position.z - c.fire.z);
      this.yaw += angleDelta(this.yaw, face) * damp(act === 'patrol' ? 2 : 5, dt);
      if (seated && Math.abs(angleDelta(this.yaw, face)) < 0.3) this.sitK = Math.min(1, this.sitK + dt * 1.4);
    }
    this.placeCamp();
    return false;
  }

  /** Move the body kinematically (camp idling ignores the character controller) and set the seat slide. */
  private placeCamp() {
    this.position.y = heightAt(this.position.x, this.position.z);
    this.grounded = true;
    this.vy = 0;
    this.body.setNextKinematicTranslation({
      x: this.position.x,
      y: this.position.y + this.def.halfH + this.def.radius,
      z: this.position.z,
    });
  }

  /** The upper-body pose for what they're doing at camp (blended in over the idle pose). */
  private campPose(dt: number): { pose: Pose; w: number; nod: number; talk: number } | null {
    const t = game.time * 1 + this.home.x;
    const act = this.state === 'idle' ? this.campAct : null;
    const still = this.speedNow < 0.2;
    let want: Pose | null = null,
      w = 0,
      nod = 0;
    if (act === 'sharpen' && this.sitK > 0.3) {
      const k = Math.sin(t * 5.5);
      want = {
        ...REST,
        sx: -0.8,
        sy: 0.4,
        sz: -0.05,
        el: -1.2,
        wr: 1.4,
        wt: 0.15,
        lx: -1.0 + k * 0.12,
        ly: -0.5,
        lz: 0.05,
        lel: -1.3 + k * 0.22,
        tp: 0.22,
        ty: 0.12,
      };
      w = this.sitK;
      nod = 0.32;
    } else if ((act === 'sleep' || act === 'wake') && this.sitK > 0.05) {
      const br = Math.sin(t * 1.4) * 0.025;
      // slumped forward, blade laid across the lap, the free arm folded over it
      want = {
        ...REST,
        sx: -0.7,
        sy: 0.4,
        sz: 0.05,
        el: -1.1,
        wr: 1.45,
        wt: 0.1,
        lx: -0.75,
        ly: -0.6,
        lz: -0.2,
        lel: -1.6,
        tp: 0.4 + br,
        ty: 0.05,
      };
      w = this.sitK;
      nod = act === 'sleep' ? 0.55 : 0.2;
    } else if (act === 'warm' && still) {
      const k = Math.sin(t * 0.8) * 0.06;
      want = { ...REST, sx: -1.15 + k, sz: -0.14, el: -0.55, wr: 0.15, lx: -1.15 - k, lz: 0.14, lel: -0.55, tp: 0.07 };
      w = 1;
    } else if (act === 'stretch' && still) {
      want = samplePose(STRETCH, clamp(1 - this.campT / 3.3, 0, 1), REST);
      w = 1;
    }
    if (want) this.campLast = want;
    this.campW += (w - this.campW) * damp(5, dt);
    const talk = this.talkT > 0 && act !== 'sleep' ? 1 : 0;
    if (!this.campLast || this.campW < 0.01) return talk ? { pose: REST, w: 0, nod, talk } : null;
    return { pose: this.campLast, w: this.campW, nod, talk };
  }

  private sync() {
    this.root.position.set(
      this.position.x,
      this.state === 'dead' ? this.root.position.y : this.position.y,
      this.position.z,
    );
    if (this.state !== 'dead') this.root.position.y = this.position.y - (1 - this.riseK) * 1.7;
    this.root.rotation.y = this.yaw;
    // seated at camp: the body slides back from where it stands onto the log
    if (this.campSeat && this.sitK > 0) {
      const s = this.campSeat,
        e = this.sitK * this.sitK * (3 - 2 * this.sitK);
      this.root.position.x += (s.x + Math.sin(s.yaw) * 0.06 - this.position.x) * e;
      this.root.position.z += (s.z + Math.cos(s.yaw) * 0.06 - this.position.z) * e;
    }
  }
}

const _glintAt = new THREE.Vector3(),
  _barUp = new THREE.Vector3(),
  _campTgt = new THREE.Vector3(),
  _snoreAt = new THREE.Vector3();
let onKill: ((k: Kind, e: Enemy) => void) | null = null;
/** An enemy just spotted the player (hook for an alert sting in audio). */
let onAlert: ((e: Enemy) => void) | null = () => sfx.alert();
export function setAlertHandler(fn: (e: Enemy) => void) {
  onAlert = fn;
}
export function setKillHandler(fn: (k: Kind, e: Enemy) => void) {
  onKill = fn;
}
let onBossIntro: ((name: string, sub: string) => void) | null = null;
export function setBossIntroHandler(fn: (name: string, sub: string) => void) {
  onBossIntro = fn;
}

export interface SpawnOpts {
  dormant?: boolean;
  y?: number;
  sentry?: boolean;
  elite?: boolean;
  buried?: boolean;
  patrol?: THREE.Vector3[];
}
export function spawnEnemy(kind: Kind, x: number, z: number, opts: SpawnOpts = {}) {
  if (opts.elite === undefined) opts.elite = !DEFS[kind].boss && kind !== 'spiderling' && !opts.sentry && rng() < 0.1;
  const e = new Enemy(kind, x, z, opts);
  game.enemies.push(e);
  game.targets.push(e);
  return e;
}
