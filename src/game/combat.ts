import * as THREE from 'three';
import { scene } from '../core/engine';
import { RAPIER, world, staticBody } from '../core/physics';
import { sfx } from '../core/audio';
import { range, rng } from '../core/math';
import { fx, feel } from './fx';
import { game, type Hittable, type HitInfo } from './state';
import { heightAt } from '../world/layout';
import { addGold, addPotion } from './progress';
import { damageNumber } from './fx';

export interface StrikeDef { damage: number; reach: number; arc: number; knock: number; heavy: boolean }

/** Resolve one sword swing against everything nearby. Returns number of things hit. */
export function playerStrike(origin: THREE.Vector3, facing: number, def: StrikeDef, mult: number) {
  const fwd = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  let hits = 0, best = 0, anyCrit = false;
  for (const t of game.targets) {
    if (!t.canBeHit()) continue;
    const to = new THREE.Vector3(t.position.x - origin.x, 0, t.position.z - origin.z);
    const d = to.length();
    if (d - t.radius > def.reach) continue;
    if (Math.abs(t.position.y - origin.y) > 2.5 + t.height) continue;
    to.normalize();
    const angle = Math.acos(THREE.MathUtils.clamp(fwd.dot(to), -1, 1));
    if (angle > def.arc && d > t.radius + 0.8) continue;
    const crit = rng() < 0.15;
    const dmg = Math.round(def.damage * mult * (crit ? 1.8 : 1) * range(0.9, 1.1));
    t.onHit({ damage: dmg, dir: to, knock: def.knock, crit, heavy: def.heavy });
    hits++;
    best = Math.max(best, dmg);
    anyCrit ||= crit;
  }
  if (hits) {
    // hit-stop grows with the blow: chip hits barely hitch, crits and heavies bite
    feel.freeze((def.heavy ? 0.11 : 0.055) + Math.min(0.04, best / 900) + (anyCrit ? 0.04 : 0) + Math.min(0.03, (hits - 1) * 0.012));
    feel.addShake((def.heavy ? 0.4 : 0.16) + (anyCrit ? 0.15 : 0));
    // the camera nudges along the swing, as if the blade pulled it
    feel.kick(fwd, (def.heavy ? 0.16 : 0.07) + (anyCrit ? 0.06 : 0));
  }
  return hits;
}

// ---------- Pickups: health orbs, gold coins, flask charges ----------
type PickKind = 'heal' | 'gold' | 'potion';
const orbs: { mesh: THREE.Object3D; vel: THREE.Vector3; life: number; kind: PickKind; value: number; t: number; pull: number; bounces: number }[] = [];
const orbGeo = new THREE.OctahedronGeometry(0.16, 0);
const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 4, 1.6), toneMapped: false });
const coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.035, 14).rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc83a, metalness: 0.9, roughness: 0.25, emissive: 0x7a4a00, emissiveIntensity: 0.6 });
const flaskGlass = new THREE.MeshStandardMaterial({ color: 0xff3a3a, emissive: 0xff1a1a, emissiveIntensity: 1.4, roughness: 0.15, transparent: true, opacity: 0.92 });
const flaskCork = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 });
/** A small red healing flask (also used in the hero's hand while drinking). */
export function flaskMesh(s = 1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 12, 10), flaskGlass);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.045 * s, 0.1 * s, 8), flaskGlass);
  neck.position.y = 0.12 * s;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.035 * s, 0.05 * s, 8), flaskCork);
  cork.position.y = 0.19 * s;
  g.add(body, neck, cork);
  return g;
}
export function dropOrb(pos: THREE.Vector3, kind: PickKind = 'heal', value = 15, spread = 1) {
  const mesh = kind === 'heal' ? new THREE.Mesh(orbGeo, orbMat) : kind === 'gold' ? new THREE.Mesh(coinGeo, coinMat) : flaskMesh(1.4);
  mesh.position.copy(pos).add(new THREE.Vector3(0, 1, 0));
  scene.add(mesh);
  const a = rng() * Math.PI * 2, r = range(0.6, 2.2) * spread;
  orbs.push({ mesh, vel: new THREE.Vector3(Math.cos(a) * r, 5 + (kind === 'gold' ? range(0, 2.5) : 0) + (spread - 1) * 1.5, Math.sin(a) * r), life: kind === 'heal' ? 20 : 90, kind, value, t: 0, pull: 0, bounces: 0 });
}
/** Scatter a pile of coins worth `total` gold; `spread` > 1 flings them wider (elites, bosses). */
export function dropGold(pos: THREE.Vector3, total: number, spread = 1) {
  if (total <= 0) return;
  const n = Math.min(spread > 1 ? 14 : 8, Math.max(1, Math.ceil(total / 5)));
  let left = total;
  for (let i = 0; i < n; i++) {
    const v = i === n - 1 ? left : Math.max(1, Math.round(total / n));
    left -= v;
    if (v > 0) dropOrb(pos, 'gold', v, spread);
  }
}
let coinTally = 0, coinTallyT = 0, coinChain = 0, coinChainT = 0;
const _t = new THREE.Vector3(), _d = new THREE.Vector3();
const GOLD_BURST = new THREE.Color(4, 2.8, 0.6), GOLD_SPARK = new THREE.Color(5, 3.6, 1.2), HEAL_BURST = new THREE.Color(1, 4, 1.6), FLASK_BURST = new THREE.Color(4, 0.6, 0.5);
export function updateOrbs(dt: number) {
  const p = game.player;
  // coins picked up in a burst show one combined number
  if (coinTallyT > 0 && (coinTallyT -= dt) <= 0) {
    damageNumber(p.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `+${coinTally} gold`, 'gold');
    coinTally = 0;
  }
  if (coinChainT > 0 && (coinChainT -= dt) <= 0) coinChain = 0;
  _t.copy(p.position).y += 1;
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.life -= dt;
    o.t += dt;
    const target = _t;
    const d = o.mesh.position.distanceTo(target);
    const gold = o.kind === 'gold';
    // let the loot land and settle a beat before it flies to you
    if (d < (o.kind === 'heal' ? 5 : 7) && p.alive && o.t > (gold ? 0.75 : 0.6)) {
      // magnet: accelerates the longer it pulls, curving in rather than snapping
      o.pull = Math.min(1, o.pull + dt * 2.2);
      _d.copy(target).sub(o.mesh.position).normalize().multiplyScalar(6 + o.pull * 18);
      o.vel.lerp(_d, Math.min(1, dt * (6 + o.pull * 14)));
    } else {
      o.pull = 0;
      if (o.bounces >= 0) o.vel.y -= 14 * dt;
    }
    o.mesh.position.addScaledVector(o.vel, dt);
    const g = heightAt(o.mesh.position.x, o.mesh.position.z) + (gold ? 0.16 : 0.35);
    if (o.mesh.position.y < g) {
      o.mesh.position.y = g;
      // bounce a couple of times, then rest
      if (o.vel.y < -2.5 && o.bounces < 3) { o.vel.y *= -0.42; o.vel.x *= 0.6; o.vel.z *= 0.6; o.bounces++; }
      else { o.vel.set(0, 0, 0); o.bounces = -1; } // resting
    }
    if (gold) {
      // spin fast in the air, idle slowly on the ground
      o.mesh.rotation.y += dt * (o.vel.lengthSq() > 1 ? 14 : 4);
      if (rng() < dt * 2.5) fx.twinkle(_d.copy(o.mesh.position).add(_t.set(range(-0.1, 0.1), range(0.05, 0.2), range(-0.1, 0.1))), GOLD_SPARK);
      _t.copy(p.position).y += 1;
    } else o.mesh.rotation.y += dt * 3;
    if (o.bounces < 0 && o.pull === 0) o.mesh.position.y = g + 0.06 + Math.sin(game.time * 4 + i) * 0.05; // hover-bob at rest
    else if (o.pull > 0) o.bounces = 3;
    if (d < 0.9 && p.alive) {
      if (o.kind === 'heal') {
        p.heal(o.value);
        fx.burst(o.mesh.position, HEAL_BURST, 14, 3, 0.08, 0);
      } else if (gold) {
        addGold(o.value);
        sfx.coin();
        fx.burst(o.mesh.position, GOLD_BURST, 6 + Math.min(6, coinChain), 2, 0.06, 0);
        coinTally += o.value;
        coinTallyT = 0.35;
        coinChain++;
        coinChainT = 0.5;
      } else {
        sfx.pick();
        if (addPotion(1)) damageNumber(p.position.clone().add(new THREE.Vector3(0, 2.3, 0)), '+1 Potion', 'heal');
        else p.heal(30);
        fx.burst(o.mesh.position, FLASK_BURST, 14, 3, 0.08, 0);
      }
      o.life = 0;
    }
    if (o.life <= 0) { scene.remove(o.mesh); orbs.splice(i, 1); }
  }
}

// ---------- Breakable barrels & crates ----------
export function spawnBreakable(x: number, z: number, kind: 'barrel' | 'crate', rotY = rng() * 6) {
  const y = heightAt(x, z);
  const mat = new THREE.MeshStandardMaterial({ color: kind === 'barrel' ? 0x8b5a2b : 0xb58a4f, flatShading: true, roughness: 0.85 });
  const band = new THREE.MeshStandardMaterial({ color: 0x3b3b40, metalness: 0.6, roughness: 0.5 });
  const g = new THREE.Group();
  if (kind === 'barrel') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10), mat);
    b.position.y = 0.5;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.6, 10), mat);
    b2.position.y = 0.5;
    const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.06, 10), band);
    r1.position.y = 0.22;
    const r2 = r1.clone();
    r2.position.y = 0.78;
    g.add(b, b2, r1, r2);
  } else {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat);
    b.position.y = 0.45;
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.95), new THREE.MeshStandardMaterial({ color: 0x7a5636, flatShading: true }));
    s1.position.y = 0.45;
    g.add(b, s1);
  }
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  scene.add(g);
  const collider = world.createCollider(RAPIER.ColliderDesc.cylinder(0.5, 0.5).setTranslation(x, y + 0.5, z), staticBody);
  let broken = false;
  const target: Hittable = {
    position: new THREE.Vector3(x, y, z),
    radius: 0.5,
    height: 1,
    canBeHit: () => !broken,
    onHit(info: HitInfo) {
      broken = true;
      scene.remove(g);
      world.removeCollider(collider, false);
      sfx.break();
      fx.debris(target.position.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Color(kind === 'barrel' ? 0x8b5a2b : 0xb58a4f), 14, 6 + info.knock * 0.3, 0.28);
      if (rng() < 0.5) dropOrb(target.position);
    },
  };
  game.targets.push(target);
}
