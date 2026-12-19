import * as THREE from 'three';
import { scene } from '../core/engine';
import { RAPIER, world, isScenery } from '../core/physics';
import { sfx } from '../core/audio';
import { range, rng } from '../core/math';
import { fx, feel, shockwave, glowSprite, carryLight, FIRE, VENOM, ARCANE, FROST } from './fx';
import { game, type Hittable } from './state';
import { heightAt } from '../world/layout';

export type ProjKind = 'fire' | 'bolt' | 'arrow' | 'bone' | 'rock' | 'web' | 'seed' | 'arcane' | 'frost';

interface Proj {
  kind: ProjKind;
  owner: 'player' | 'enemy';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  radius: number;
  splash: number;
  gravity: number;
  life: number;
  obj: THREE.Object3D;
  spin: THREE.Vector3;
  homing: Hittable | null;
  source: unknown;
  stuck: number; // arrows stay stuck in the ground for a while
  dud: boolean; // knocked aside by a shield: tumbles away harmlessly
  quiver: THREE.Quaternion | null; // resting orientation of a stuck arrow (it shivers around it)
}
const ARROW_STREAK = new THREE.Color(1.1, 1.05, 0.95),
  DUST_STREAK = new THREE.Color(0.5, 0.45, 0.4);
const X_AXIS = new THREE.Vector3(1, 0, 0),
  _q = new THREE.Quaternion(),
  _w = new THREE.Vector3();

const projs: Proj[] = [];
const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

// ---------- Meshes ----------
const bone = (() => {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.7 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), m);
  g.add(shaft);
  for (const y of [-0.26, 0.26])
    for (const x of [-0.04, 0.04]) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), m);
      k.position.set(x, y, 0);
      g.add(k);
    }
  return g;
})();
const arrow = (() => {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.8, 4).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x6a4a2a }),
  );
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.03, 0.1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.44),
    new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.8, roughness: 0.4 }),
  );
  const fl = new THREE.MeshStandardMaterial({ color: 0xc0392b, side: THREE.DoubleSide });
  g.add(shaft, tip);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.14).translate(0.03, 0, -0.33), fl);
    f.rotation.z = (i / 3) * Math.PI * 2;
    g.add(f);
  }
  return g;
})();
const rockGeo = new THREE.DodecahedronGeometry(0.5, 1);
{
  const p = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    v.multiplyScalar(0.8 + Math.sin(v.x * 9) * 0.08 + Math.cos(v.y * 7 + v.z * 5) * 0.1);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  rockGeo.computeVertexNormals();
}
const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c7770, flatShading: true, roughness: 0.95 });

const PALETTE: Partial<Record<ProjKind, THREE.Color[]>> = {
  fire: FIRE,
  bolt: FIRE,
  web: [new THREE.Color(2.4, 2.4, 2.2)],
  seed: VENOM,
  arcane: ARCANE,
  frost: FROST,
};

function makeObj(kind: ProjKind, size: number) {
  if (kind === 'arrow') return arrow.clone();
  if (kind === 'bone') return bone.clone();
  if (kind === 'rock') {
    const m = new THREE.Mesh(rockGeo, rockMat);
    m.scale.setScalar(size);
    m.castShadow = true;
    return m;
  }
  const pal = PALETTE[kind]!;
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(size * 0.55, 1),
    new THREE.MeshBasicMaterial({ color: pal[pal.length - 1].clone(), toneMapped: false }),
  );
  g.add(core, glowSprite(pal[0].clone().multiplyScalar(0.35), size * 4.5));
  if (kind === 'web') core.scale.set(1.2, 1.2, 0.4);
  return g;
}

export interface ProjOpts {
  kind: ProjKind;
  owner: 'player' | 'enemy';
  from: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  radius?: number;
  splash?: number;
  gravity?: number;
  life?: number;
  size?: number;
  homing?: Hittable | null;
  source?: unknown;
}

export function spawnProjectile(o: ProjOpts) {
  const size = o.size ?? 0.35;
  const obj = makeObj(o.kind, size);
  obj.position.copy(o.from);
  scene.add(obj);
  projs.push({
    kind: o.kind,
    owner: o.owner,
    pos: o.from.clone(),
    vel: o.vel.clone(),
    damage: o.damage,
    radius: o.radius ?? size * 0.6,
    splash: o.splash ?? 0,
    gravity: o.gravity ?? 0,
    life: o.life ?? 4,
    obj,
    spin: new THREE.Vector3(range(-12, 12), range(-12, 12), range(-12, 12)),
    homing: o.homing ?? null,
    source: o.source,
    stuck: 0,
    dud: false,
    quiver: null,
  });
  if (o.kind === 'fire' || o.kind === 'bolt' || o.kind === 'arcane') sfx.fire();
  if (o.kind === 'arrow') sfx.arrow();
}

/** Velocity that lobs a projectile from a to b under gravity g, arriving after time t. */
export function lob(a: THREE.Vector3, b: THREE.Vector3, g: number, t: number) {
  return new THREE.Vector3((b.x - a.x) / t, (b.y - a.y) / t + 0.5 * g * t, (b.z - a.z) / t);
}

/** Where to aim at a moving player so a projectile of the given speed meets them. */
export function leadTarget(from: THREE.Vector3, speed: number, lead = 1) {
  const p = game.player;
  const target = p.position.clone().add(new THREE.Vector3(0, 1.1, 0));
  const t = from.distanceTo(target) / speed;
  return target.addScaledVector(p.vel, t * lead);
}

function impact(pr: Proj, where: THREE.Vector3, hitTarget: Hittable | null, hitChar = false) {
  const pal = PALETTE[pr.kind];
  switch (pr.kind) {
    case 'fire':
    case 'bolt':
    case 'arcane':
    case 'frost':
    case 'seed':
      fx.explosion(where, Math.max(1.2, pr.splash), pal);
      sfx.boom();
      break;
    case 'rock':
      fx.debris(where, new THREE.Color(0x7c7770), 14, 7, 0.3);
      fx.dust(where, 12);
      shockwave(where, 4, new THREE.Color(1.5, 1.3, 1));
      sfx.slam();
      break;
    case 'bone':
      fx.debris(where, new THREE.Color(0xe6dcc4), 6, 4, 0.12);
      sfx.clang();
      break;
    case 'web':
      fx.burst(where, new THREE.Color(2, 2, 1.9), 16, 3, 0.1, 4);
      break;
    case 'arrow':
      if (!hitTarget && !hitChar) {
        // thunk: bury the head a little, kick up dust, shiver
        pr.stuck = pr.dud ? 2.5 : 4;
        if (pr.vel.lengthSq() > 1) pr.obj.position.addScaledVector(_w.copy(pr.vel).normalize(), 0.12);
        pr.quiver = pr.obj.quaternion.clone();
        fx.dust(where, 3);
        return false;
      }
      break;
  }
  // splash damage
  if (pr.splash > 0) {
    if (pr.owner === 'player') {
      for (const t of game.targets) {
        if (!t.canBeHit() || t === hitTarget) continue;
        const d = Math.hypot(t.position.x - where.x, t.position.z - where.z) - t.radius;
        if (d < pr.splash && Math.abs(t.position.y + t.height * 0.5 - where.y) < pr.splash + t.height) {
          const dir = new THREE.Vector3(t.position.x - where.x, 0, t.position.z - where.z).normalize();
          t.onHit({ damage: Math.round(pr.damage * 0.6 * range(0.9, 1.1)), dir, knock: 7, crit: false, heavy: true });
        }
      }
    } else {
      const p = game.player;
      if (!hitChar && p.position.distanceTo(where) < pr.splash + 0.4)
        p.takeDamage(Math.round(pr.damage * 0.7), where, { ranged: true });
    }
  }
  const dc = game.player.position.distanceTo(where);
  if (dc < 25 && pr.splash > 0) feel.addShake(Math.max(0, 0.5 - dc * 0.02));
  return true;
}

export function updateProjectiles(dt: number) {
  const p = game.player;
  for (let i = projs.length - 1; i >= 0; i--) {
    const pr = projs[i];
    if (pr.stuck > 0) {
      pr.stuck -= dt;
      if (pr.quiver) {
        const age = (pr.dud ? 2.5 : 4) - pr.stuck;
        const amp = age < 0.5 ? 0.12 * (1 - age / 0.5) : 0;
        pr.obj.quaternion.copy(pr.quiver).multiply(_q.setFromAxisAngle(X_AXIS, Math.sin(age * 55) * amp));
        if (pr.stuck < 0.3) pr.obj.scale.setScalar(Math.max(0.01, pr.stuck / 0.3));
      }
      if (pr.stuck <= 0) {
        scene.remove(pr.obj);
        projs.splice(i, 1);
      }
      continue;
    }
    pr.life -= dt;
    // gentle homing for the player's fire bolts
    if (pr.homing && pr.homing.canBeHit()) {
      const t = pr.homing;
      const want = new THREE.Vector3(t.position.x, t.position.y + t.height * 0.55, t.position.z)
        .sub(pr.pos)
        .normalize()
        .multiplyScalar(pr.vel.length());
      pr.vel.lerp(want, Math.min(1, dt * 4));
    }
    pr.vel.y -= pr.gravity * dt;
    const step = pr.vel.clone().multiplyScalar(dt);
    const len = step.length();
    let done = false;
    let hitT: Hittable | null = null;
    let hitChar = false;
    let where = pr.pos.clone().add(step);

    // scenery along the path
    if (len > 1e-5) {
      ray.origin = { x: pr.pos.x, y: pr.pos.y, z: pr.pos.z };
      const d = step.clone().divideScalar(len);
      ray.dir = { x: d.x, y: d.y, z: d.z };
      const hit = world.castRay(ray, len, true, undefined, undefined, undefined, undefined, isScenery);
      if (hit) {
        where = pr.pos.clone().addScaledVector(d, hit.timeOfImpact);
        done = true;
      }
    }
    if (!done && where.y < heightAt(where.x, where.z)) {
      where.y = heightAt(where.x, where.z) + 0.05;
      done = true;
    }

    // characters
    if (pr.dud) {
      /* harmless */
    } else if (pr.owner === 'enemy' && p.alive) {
      const c = new THREE.Vector3(
        p.position.x,
        THREE.MathUtils.clamp(where.y, p.position.y + 0.2, p.position.y + 1.7),
        p.position.z,
      );
      if (c.distanceTo(where) < pr.radius + 0.42) {
        const res = p.takeDamage(pr.damage, pr.pos, { ranged: true, projectile: pr.kind });
        if (res === 'parried' && pr.kind !== 'rock' && pr.kind !== 'web') {
          // perfect parry: knock it straight back at whoever threw it
          pr.owner = 'player';
          pr.vel.negate().multiplyScalar(1.4);
          pr.vel.y = Math.max(pr.vel.y, 1);
          pr.damage *= 2;
          pr.homing = (pr.source as Hittable) ?? null;
          pr.life = 3;
          continue;
        }
        if (res === 'blocked') {
          fx.sparks(where, undefined, 14, 6);
          if (pr.kind === 'arrow' || pr.kind === 'bone') {
            // glances off the shield and clatters away
            pr.dud = true;
            pr.vel.multiplyScalar(-0.18).add(_w.set((rng() - 0.5) * 4, 4.5, (rng() - 0.5) * 4));
            pr.gravity = 16;
            pr.life = 2;
            continue;
          }
          if (pr.kind !== 'fire' && pr.kind !== 'arcane') {
            scene.remove(pr.obj);
            projs.splice(i, 1);
            continue;
          }
        }
        if (pr.kind === 'web' && res === 'hit') p.slow(3);
        hitChar = true;
        done = true;
      }
    } else if (pr.owner === 'player') {
      for (const t of game.targets) {
        if (!t.canBeHit()) continue;
        const cy = THREE.MathUtils.clamp(where.y, t.position.y, t.position.y + t.height);
        if (Math.hypot(t.position.x - where.x, cy - where.y, t.position.z - where.z) < pr.radius + t.radius) {
          const dir = new THREE.Vector3(t.position.x - pr.pos.x, 0, t.position.z - pr.pos.z).normalize();
          t.onHit({ damage: Math.round(pr.damage * range(0.9, 1.1)), dir, knock: 8, crit: rng() < 0.1, heavy: true });
          hitT = t;
          done = true;
          break;
        }
      }
    }

    pr.pos.copy(where);
    pr.obj.position.copy(where);
    // orientation and trails
    if (pr.kind === 'arrow' && pr.dud)
      pr.obj.rotation.set(pr.obj.rotation.x + 14 * dt, pr.obj.rotation.y + 3 * dt, pr.obj.rotation.z);
    else if (pr.kind === 'arrow') {
      pr.obj.lookAt(_w.copy(where).add(pr.vel));
      // a thin pale streak behind the shaft so you can see it coming
      fx.streak(_w.copy(where).addScaledVector(pr.vel, -0.012), ARROW_STREAK, 0.022, 0.14);
    } else if (pr.kind === 'rock' && rng() < 0.5) fx.streak(where, DUST_STREAK, 0.12 * pr.obj.scale.x, 0.3);
    else if (pr.kind === 'bone' || pr.kind === 'rock')
      pr.obj.rotation.set(
        pr.obj.rotation.x + pr.spin.x * dt,
        pr.obj.rotation.y + pr.spin.y * dt,
        pr.obj.rotation.z + pr.spin.z * dt,
      );
    const pal = PALETTE[pr.kind];
    if (pal) {
      fx.fire(where, pr.kind === 'web' ? 1 : 2, 0.1, pr.kind === 'web' ? 0.05 : 0.14, pal);
      if (pr.kind !== 'web') carryLight(pr.obj, pal[1], 4);
    }

    if (done) {
      if (pr.dud && pr.kind !== 'arrow') {
        fx.debris(where, new THREE.Color(0xe6dcc4), 4, 3, 0.1);
        scene.remove(pr.obj);
        projs.splice(i, 1);
        continue;
      }
      if (!impact(pr, where, hitT, hitChar || !!hitT)) continue; // arrow stuck in the ground
      scene.remove(pr.obj);
      projs.splice(i, 1);
    } else if (pr.life <= 0) {
      scene.remove(pr.obj);
      projs.splice(i, 1);
    }
  }
}
