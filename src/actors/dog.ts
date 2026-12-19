import * as THREE from 'three';
import { scene } from '../core/engine';
import { RAPIER, world, isScenery } from '../core/physics';
import { sfx } from '../core/audio';
import { angleDelta, clamp, damp, lerp, range, rng } from '../core/math';
import { game } from '../game/state';
import { fx } from '../game/fx';
import { heightAt } from '../world/layout';
import type { Enemy } from './enemies';
import { skinMerge } from './merge';
import { emitStep } from './humanoid';

const _paw = new THREE.Vector3();

/**
 * Biscuit, the town dog who adopts you: a golden retriever with a real gait (walk, trot, gallop),
 * poses (sit, lie down, play bow), panting, sniffing, zoomies, and a brave streak in a fight.
 */

const M = {
  coat: new THREE.MeshStandardMaterial({ color: 0xcf8f4c, roughness: 0.9, flatShading: true }),
  light: new THREE.MeshStandardMaterial({ color: 0xf2d6a6, roughness: 0.95, flatShading: true }),
  dark: new THREE.MeshStandardMaterial({ color: 0x9a5f2c, roughness: 0.9, flatShading: true }),
  nose: new THREE.MeshStandardMaterial({ color: 0x1b1414, roughness: 0.35 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.15 }),
  shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  mouth: new THREE.MeshStandardMaterial({ color: 0x5a2a2a, roughness: 0.8 }),
  tongue: new THREE.MeshStandardMaterial({ color: 0xe8768a, roughness: 0.5 }),
  collar: new THREE.MeshStandardMaterial({ color: 0xb3302a, roughness: 0.6 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe2b448, metalness: 0.8, roughness: 0.3 }),
};
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 3, 8);
function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

interface Leg {
  upper: THREE.Group;
  lower: THREE.Group;
  paw: THREE.Group;
  front: boolean;
  side: number;
}

const HIP_Y = 0.5;
const LEG_U = 0.2,
  LEG_L = 0.2;

type State = 'follow' | 'idle' | 'explore' | 'zoom' | 'bow' | 'fight';

export class Dog {
  root = new THREE.Group();
  body = new THREE.Group();
  neck = new THREE.Group();
  head = new THREE.Group();
  jaw = new THREE.Group();
  tongue!: THREE.Mesh;
  ears: THREE.Group[] = [];
  legs: Leg[] = [];
  tail: THREE.Group[] = [];
  pos: THREE.Vector3;
  yaw = 0;
  private vel = new THREE.Vector3();
  private vy = 0;
  private grounded = true;
  private speed = 0;
  private phase = 0;
  private t = 0;
  private state: State = 'idle';
  private st = 0; // time in state
  private stillT = 0; // time spent resting
  private goal = new THREE.Vector3();
  private target: Enemy | null = null;
  private biteCd = 0;
  private backT = 0;
  private barkT = 0;
  private sniff = 0;
  private pant = 0;
  private happy = 0.6;
  private earSpring = 0;
  private earVel = 0;
  private lastBodyY = HIP_Y;
  private zoomDir = 1;
  private pawDown = [true, true, true, true];
  private yawnT = 0; // >0 while yawning
  private scratchT = 0; // >0 while scratching an ear with a hind paw
  private idleT = 4 + Math.random() * 6;
  private distP = 0;
  private pose = { sit: 0, lie: 0, bow: 0 };
  private body0: RAPIER.RigidBody;
  private col: RAPIER.Collider;
  private ctrl = world.createCharacterController(0.03);

  constructor(x: number, z: number) {
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.build();
    scene.add(this.root);
    this.ctrl.enableAutostep(0.3, 0.15, false);
    this.ctrl.enableSnapToGround(0.4);
    this.ctrl.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    this.ctrl.setSlideEnabled(true);
    this.body0 = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.pos.y + 0.36, z),
    );
    // a sensor: walls stop the dog, but the player (and the camera) pass through it
    this.col = world.createCollider(RAPIER.ColliderDesc.capsule(0.14, 0.2).setSensor(true), this.body0);
  }

  private build() {
    const b = this.body;
    b.position.y = HIP_Y;
    this.root.add(b);
    // torso: deep chest, tucked belly, round rump, cream bib
    part(b, sph(0.2, 12, 10), M.coat, 0, 0.02, 0.2, 0.95, 1.05, 1.1);
    part(b, cap(0.17, 0.3), M.coat, 0, 0.03, -0.02, 1, 1, 1, Math.PI / 2);
    part(b, sph(0.18, 12, 10), M.coat, 0, 0.04, -0.24, 1, 0.98, 1);
    part(b, sph(0.15, 10, 8), M.light, 0, -0.07, 0.27, 0.85, 1.05, 0.7);
    part(b, sph(0.13, 10, 6), M.light, 0, -0.09, 0.0, 0.85, 0.5, 1.6);
    // a ruff of longer fur on the chest and back
    for (let i = 0; i < 5; i++)
      part(b, sph(0.06, 6, 5), M.light, (i - 2) * 0.05, -0.16 - Math.abs(i - 2) * 0.01, 0.3, 1, 1.4, 0.8);
    part(b, sph(0.1, 8, 6), M.dark, 0, 0.17, -0.05, 1.2, 0.35, 2.4);

    // neck, collar and tag
    this.neck.position.set(0, 0.12, 0.3);
    this.neck.rotation.x = -0.75;
    b.add(this.neck);
    part(this.neck, cap(0.11, 0.14), M.coat, 0, 0.1, 0);
    part(this.neck, sph(0.1, 8, 6), M.light, 0, 0.06, 0.06, 1, 1.2, 0.8);
    part(this.neck, new THREE.TorusGeometry(0.115, 0.022, 6, 16), M.collar, 0, 0.04, 0, 1, 1, 1.05, Math.PI / 2 + 0.25);
    part(
      this.neck,
      new THREE.CylinderGeometry(0.03, 0.03, 0.008, 10),
      M.gold,
      0,
      -0.04,
      0.13,
      1,
      1,
      1,
      Math.PI / 2 - 0.4,
    );

    // head: skull, stop, muzzle, nose, eyes with highlights, brows, floppy ears, opening jaw with tongue
    const h = this.head;
    h.position.set(0, 0.22, 0.02);
    h.rotation.x = 0.75;
    this.neck.add(h);
    part(h, sph(0.13, 12, 10), M.coat, 0, 0.02, 0, 1.0, 0.92, 1.05);
    part(h, sph(0.08, 10, 8), M.dark, 0, 0.11, -0.02, 1.1, 0.4, 1.1);
    part(h, cap(0.065, 0.1), M.coat, 0, -0.03, 0.13, 1, 0.85, 1, Math.PI / 2);
    part(h, sph(0.062, 8, 6), M.light, 0, -0.055, 0.15, 1.05, 0.7, 1.4);
    part(h, sph(0.036, 8, 6), M.nose, 0, -0.005, 0.245, 1.2, 0.85, 0.9);
    for (const sx of [-1, 1]) {
      part(h, sph(0.027, 8, 6), M.eye, sx * 0.065, 0.04, 0.1);
      part(h, sph(0.008, 4, 3), M.shine, sx * 0.068, 0.05, 0.123);
      part(h, sph(0.03, 6, 4), M.dark, sx * 0.065, 0.075, 0.09, 1.3, 0.45, 0.8, 0, 0, -sx * 0.25);
      const ear = new THREE.Group();
      ear.position.set(sx * 0.105, 0.07, -0.02);
      h.add(ear);
      part(ear, sph(0.07, 8, 6), M.dark, sx * 0.02, -0.08, 0, 0.35, 1.25, 0.85, 0, 0, sx * 0.15);
      this.ears.push(ear);
    }
    this.jaw.position.set(0, -0.07, 0.07);
    h.add(this.jaw);
    part(this.jaw, cap(0.045, 0.08), M.light, 0, -0.01, 0.07, 1, 0.6, 1, Math.PI / 2);
    part(this.jaw, sph(0.04, 6, 4), M.mouth, 0, 0.012, 0.08, 0.9, 0.3, 1.5);
    this.tongue = part(this.jaw, cap(0.028, 0.08), M.tongue, 0, 0.0, 0.13, 1, 0.35, 1, Math.PI / 2 + 0.25);

    // legs: shoulder/hip -> upper -> lower -> paw
    for (const [front, side] of [
      [true, -1],
      [true, 1],
      [false, -1],
      [false, 1],
    ] as const) {
      const upper = new THREE.Group();
      upper.position.set(side * 0.1, front ? -0.04 : 0.0, front ? 0.25 : -0.27);
      b.add(upper);
      part(
        upper,
        cap(front ? 0.06 : 0.075, LEG_U - 0.04),
        M.coat,
        0,
        -LEG_U / 2,
        front ? 0 : -0.01,
        1,
        1,
        front ? 1 : 1.3,
      );
      if (!front) part(upper, sph(0.09, 8, 6), M.coat, 0, -0.03, -0.02, 0.8, 1.1, 1.2);
      const lower = new THREE.Group();
      lower.position.set(0, -LEG_U, 0);
      upper.add(lower);
      part(lower, cap(0.042, LEG_L - 0.04), front ? M.light : M.coat, 0, -LEG_L / 2, 0);
      // feathering on the back of the legs
      part(lower, sph(0.04, 6, 4), M.light, 0, -0.06, -0.04, 0.8, 1.6, 0.7);
      const paw = new THREE.Group();
      paw.position.set(0, -LEG_L, 0);
      lower.add(paw);
      part(paw, sph(0.05, 8, 6), M.light, 0, -0.005, 0.025, 1, 0.6, 1.35);
      for (const tx of [-0.022, 0, 0.022]) part(paw, sph(0.016, 5, 4), M.light, tx, -0.01, 0.07);
      this.legs.push({ upper, lower, paw, front, side });
    }

    // feathered tail: three segments that wag with a lag down the chain
    let parent: THREE.Object3D = b;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.1 : 0.13, i === 0 ? -0.4 : 0);
      parent.add(seg);
      part(seg, cap(0.035 - i * 0.006, 0.1), M.coat, 0, 0.07, 0);
      part(seg, sph(0.05 - i * 0.006, 6, 5), i === 2 ? M.light : M.coat, 0, 0.07, -0.03, 0.9, 1.5, 0.8);
      this.tail.push(seg);
      parent = seg;
    }
    this.root.traverse((o) => {
      o.castShadow = true;
    });
    // the whole dog is one skinned mesh driven by its joints (plus the eye glints and the tongue, which pants on its own)
    skinMerge(this.root, { keep: (m) => m === this.tongue });
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh)
        o.castShadow = (o as THREE.Mesh).material !== M.shine && (o as THREE.Mesh).material !== M.eye;
    });
  }

  private bark(loud = false) {
    if (this.barkT > 0) return;
    this.barkT = loud ? 0.45 : 0.9;
    this.jawKick = 1;
    if (this.pos.distanceToSquared(game.player.position) < 900) sfx.bark();
  }
  private jawKick = 0;

  private setState(s: State) {
    if (this.state === s) return;
    this.state = s;
    this.st = 0;
  }

  private nearestThreat(): Enemy | null {
    const p = game.player.position;
    let best: Enemy | null = null,
      bd = 15;
    for (const e of game.enemies) {
      if (!e.alive || !e.engaged || e.state === 'intro') continue;
      const d = e.position.distanceTo(p);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  update(dt: number) {
    this.t += dt;
    this.st += dt;
    this.barkT -= dt;
    this.biteCd -= dt;
    const pl = game.player;
    const p = pl.position;
    const toP = new THREE.Vector3(p.x - this.pos.x, 0, p.z - this.pos.z);
    const dist = toP.length();

    // lost? reappear just behind the player, out of sight of the camera
    if (dist > 45) {
      const camFwd = new THREE.Vector3(Math.sin(game.camYaw), 0, Math.cos(game.camYaw));
      this.teleport(p.x - camFwd.x * 8 + range(-1, 1), p.z - camFwd.z * 8 + range(-1, 1));
      this.setState('follow');
    }

    if (this.hold) {
      this.state = this.hold === 'bow' ? 'bow' : 'idle';
      this.st = 0.5;
      this.stillT = this.hold === 'lie' ? 14 : this.hold === 'sit' ? 3 : 0;
      this.speed = 0;
      this.animate(dt, game.player.position, dist);
      return;
    }
    // --- brain ---
    let want = 0; // desired speed
    let goal: THREE.Vector3 | null = null;
    let look: THREE.Vector3 | null = p;
    const threat = pl.alive ? this.nearestThreat() : null;
    if (threat && this.state !== 'fight') {
      this.target = threat;
      this.setState('fight');
      this.bark(true);
    }

    switch (this.state) {
      case 'fight': {
        const e = this.target;
        if (!e || !e.alive || !e.engaged || e.position.distanceTo(p) > 22) {
          this.target = null;
          this.setState('follow');
          break;
        }
        look = e.position;
        const toE = e.position.clone().sub(this.pos).setY(0);
        const d = toE.length();
        const reach = (e.radius ?? 0.5) + 0.55;
        if (this.backT > 0) {
          // hop back out of reach after a bite, growling
          this.backT -= dt;
          goal = this.pos.clone().addScaledVector(toE.normalize(), -3);
          want = 5;
        } else if (d > reach) {
          goal = e.position.clone();
          want = d > 5 ? 9.5 : 6;
          if (rng() < dt * 1.5) this.bark(true);
        } else if (this.biteCd <= 0) {
          // bite!
          this.biteCd = range(1.0, 1.6);
          this.backT = range(0.45, 0.7);
          this.jawKick = 1;
          const dir = toE.clone().normalize();
          if (e.canBeHit()) {
            e.onHit({
              damage: Math.round(range(5, 8) * (e.isBoss ? 0.6 : 1)),
              dir,
              knock: e.isBoss ? 0.5 : 2.5,
              crit: false,
              heavy: false,
            });
            fx.burst(
              e.position.clone().setY(e.position.y + Math.min(1, e.height * 0.4)),
              new THREE.Color(1.6, 1.4, 1.1),
              6,
              3,
              0.06,
            );
          }
          sfx.bark();
        }
        this.happy = 0.2;
        break;
      }
      case 'follow': {
        // heel at the player's side, a little behind
        const side = Math.sin(this.t * 0.07) > 0 ? 1 : -1;
        const fwd = new THREE.Vector3(Math.sin(pl.yaw), 0, Math.cos(pl.yaw));
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        this.goal
          .copy(p)
          .addScaledVector(right, side * 1.3)
          .addScaledVector(fwd, -0.8);
        // run ahead a little when the player sprints
        if (pl.vel.length() > 7) this.goal.addScaledVector(fwd, 2.2);
        goal = this.goal;
        const dg = this.goal.distanceTo(this.pos.clone().setY(this.goal.y));
        want =
          dg > 9
            ? 10.5
            : dg > 3.5
              ? Math.max(5.5, pl.vel.length() * 1.05)
              : dg > 0.7
                ? Math.max(1.8, pl.vel.length())
                : 0;
        if (want === 0 && pl.vel.length() < 0.5) this.setState('idle');
        this.happy = lerp(this.happy, 0.8, dt);
        break;
      }
      case 'idle': {
        if (dist > 3.6) {
          this.setState('follow');
          break;
        }
        this.stillT += dt;
        this.happy = lerp(this.happy, 0.55, dt * 0.3);
        // little things a dog does while you stand around
        if (this.st > 2 && rng() < dt * 0.09) {
          const r = rng();
          if (r < 0.4) {
            const a = rng() * Math.PI * 2;
            this.goal.set(this.pos.x + Math.cos(a) * range(2, 5), 0, this.pos.z + Math.sin(a) * range(2, 5));
            this.setState('explore');
          } else if (r < 0.62) {
            this.setState('bow');
            this.bark();
          } else if (r < 0.75) this.bark();
          else this.stillT = 0;
        }
        break;
      }
      case 'explore': {
        goal = this.goal;
        look = null;
        const d = this.goal.distanceTo(this.pos.clone().setY(this.goal.y));
        if (d > 0.5 && this.st < 5) want = 1.9;
        else {
          this.sniff = Math.min(1, this.sniff + dt * 3);
          if (this.st > 7) {
            this.sniff = 0;
            this.setState('follow');
          }
        }
        if (dist > 9) {
          this.sniff = 0;
          this.setState('follow');
        }
        break;
      }
      case 'bow': {
        // play bow, then zoomies
        this.happy = 1;
        if (this.st > 1.1) {
          this.zoomDir = rng() < 0.5 ? 1 : -1;
          this.setState('zoom');
        }
        break;
      }
      case 'zoom': {
        // tear around the player in a wide loop
        this.happy = 1;
        const a = Math.atan2(this.pos.z - p.z, this.pos.x - p.x) + this.zoomDir * 0.9;
        goal = new THREE.Vector3(p.x + Math.cos(a) * 4.5, 0, p.z + Math.sin(a) * 4.5);
        want = 8.5;
        if (rng() < dt * 0.8) this.bark();
        if (this.st > range(3.5, 5)) this.setState('follow');
        break;
      }
    }
    if (this.state !== 'explore') this.sniff = Math.max(0, this.sniff - dt * 3);

    // jump along with the player
    if (this.grounded && pl.vy > 6 && !pl.grounded && dist < 7 && this.state !== 'fight') this.vy = 5.5;

    // --- locomotion ---
    let dir = new THREE.Vector3();
    if (goal && want > 0) {
      dir = goal.clone().sub(this.pos).setY(0);
      const dl = dir.length();
      if (dl > 0.05) dir.divideScalar(dl);
      if (dl < 1.2 && this.state === 'follow') want *= dl / 1.2;
      // turn first, then accelerate along the facing (dogs arc rather than strafe)
      this.yaw += angleDelta(this.yaw, Math.atan2(dir.x, dir.z)) * damp(want > 5 ? 7 : 5, dt);
    } else if (look) {
      const tl = look.clone().sub(this.pos).setY(0);
      if (tl.lengthSq() > 0.01 && Math.abs(angleDelta(this.yaw, Math.atan2(tl.x, tl.z))) > 1.2 && this.pose.lie < 0.5) {
        // shuffle round to face whoever it is watching
        this.yaw += angleDelta(this.yaw, Math.atan2(tl.x, tl.z)) * damp(2.5, dt);
        want = 0.6;
      }
    }
    this.speed += (want - this.speed) * damp(want > this.speed ? 3.5 : 6, dt);
    if (this.speed < 0.02) this.speed = 0;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.vel.copy(fwd).multiplyScalar(this.speed);
    this.vy -= 22 * dt;
    const desired = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt };
    this.ctrl.computeColliderMovement(this.col, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, isScenery);
    const mv = this.ctrl.computedMovement();
    this.grounded = this.ctrl.computedGrounded();
    if (this.grounded && this.vy < 0) this.vy = -1;
    const tr = this.body0.translation();
    const next = { x: tr.x + mv.x, y: tr.y + mv.y, z: tr.z + mv.z };
    const floor = heightAt(next.x, next.z);
    if (next.y < floor - 1) next.y = floor + 0.36;
    this.body0.setNextKinematicTranslation(next);
    // stuck against something while following: hop around it
    const moved = Math.hypot(mv.x, mv.z) / Math.max(dt, 1e-4);
    if (want > 3 && moved < want * 0.2 && this.st > 0.5 && this.grounded && this.state !== 'fight')
      this.yaw += dt * 3 * (Math.sin(this.t) > 0 ? 1 : -1);
    this.pos.set(next.x, next.y - 0.36, next.z);

    this.animate(dt, look, dist);
  }

  teleport(x: number, z: number) {
    this.pos.set(x, heightAt(x, z), z);
    this.body0.setTranslation({ x, y: this.pos.y + 0.36, z }, true);
    this.body0.setNextKinematicTranslation({ x, y: this.pos.y + 0.36, z });
    this.speed = 0;
  }

  private animate(dt: number, look: THREE.Vector3 | null, distToPlayer: number) {
    this.distP = distToPlayer;
    const v = this.speed;
    const moving = v > 0.15;
    // poses fade in while resting
    const resting = !moving && this.state === 'idle';
    const P = this.pose;
    P.sit += ((resting && this.stillT > 1.2 && this.stillT < 12 ? 1 : 0) - P.sit) * damp(3, dt);
    P.lie += ((resting && this.stillT >= 12 ? 1 : 0) - P.lie) * damp(2, dt);
    P.bow += ((this.state === 'bow' ? 1 : 0) - P.bow) * damp(8, dt);
    if (!resting) this.stillT = Math.max(0, this.stillT - dt * 4);
    // little resting quirks: a big yawn, or a scratch behind the ear while sitting
    this.yawnT = Math.max(0, this.yawnT - dt);
    this.scratchT = Math.max(0, this.scratchT - dt);
    if (resting && (P.sit > 0.8 || P.lie > 0.8) && this.yawnT <= 0 && this.scratchT <= 0 && (this.idleT -= dt) <= 0) {
      this.idleT = 5 + Math.random() * 8;
      if (P.sit > 0.8 && Math.random() < 0.55) this.scratchT = 1.6;
      else this.yawnT = 1.5;
    }
    if (!resting) {
      this.yawnT = 0;
      this.scratchT = 0;
    }
    const yawn = this.yawnT > 0 ? Math.sin(Math.PI * (1 - this.yawnT / 1.5)) : 0;
    const scratch = this.scratchT > 0 ? Math.min(1, this.scratchT * 4, (1.6 - this.scratchT) * 4) * P.sit : 0;

    // --- gait ---
    // stride frequency rises with speed; walk is 4-beat, trot pairs diagonals, gallop is a rotary bound
    const freq = moving ? 1.25 + v * 0.32 : 0;
    this.phase = (this.phase + dt * freq) % 1;
    const gallop = clamp((v - 6) / 2, 0, 1);
    const trot = clamp((v - 2.2) / 1.5, 0, 1) * (1 - gallop);
    const walk = 1 - trot - gallop;
    // per leg phase offsets: [LF, RF, LH, RH]
    const off = (i: number) => {
      const w = [0, 0.5, 0.75, 0.25][i];
      const t = [0, 0.5, 0.5, 0][i];
      const g = [0.55, 0.65, 0, 0.1][i];
      return w * walk + t * trot + g * gallop;
    };
    const amp = moving ? Math.min(0.95, 0.4 + v * 0.07) : 0;
    for (let i = 0; i < 4; i++) {
      const L = this.legs[[0, 1, 2, 3][i]];
      const ph = (this.phase + off(i)) * Math.PI * 2;
      const swing = -Math.sin(ph) * amp;
      const lift = Math.max(0, Math.cos(ph)) * (0.5 + v * 0.07) * (moving ? 1 : 0);
      let ux = swing,
        lx = L.front ? lift * 1.4 : lift * 0.9;
      if (!L.front) {
        ux += 0.1;
        lx += -0.15;
      }
      // poses
      if (L.front) {
        ux = lerp(ux, 0.45, P.sit);
        ux = lerp(ux, -1.45, P.lie);
        ux = lerp(ux, -1.15, P.bow);
        lx = lerp(lx, 0.2, P.bow);
      } else {
        ux = lerp(ux, -1.25, P.sit);
        lx = lerp(lx, 2.1, P.sit);
        ux = lerp(ux, -1.3, P.lie);
        lx = lerp(lx, 2.3, P.lie);
        ux = lerp(ux, 0.35, P.bow);
      }
      // the right hind leg comes up to scratch behind the ear
      if (scratch > 0 && !L.front && L.side > 0) {
        const kick = Math.sin(this.t * 22) * 0.25;
        ux = lerp(ux, -0.6 + kick, scratch);
        lx = lerp(lx, 1.2 - kick, scratch);
      }
      L.upper.rotation.x = ux;
      L.lower.rotation.x = lx;
      L.paw.rotation.x = -lx * 0.5 - ux * 0.3;
      L.upper.rotation.z =
        P.lie * (L.front ? 0 : L.side * 0.35) + (scratch > 0 && !L.front && L.side > 0 ? scratch * 0.5 : 0);
      // pawfalls (only near the player)
      const down = !moving || Math.cos(ph) <= 0;
      if (down && !this.pawDown[i] && this.grounded && this.distP < 20) {
        L.paw.getWorldPosition(_paw);
        _paw.y = Math.min(_paw.y, this.pos.y + 0.04);
        emitStep(_paw, clamp(0.12 + v * 0.04, 0.12, 0.5), 'dog');
      }
      this.pawDown[i] = down;
    }

    // body: bob, pitch and roll with the gait; lowered for poses
    const step = Math.sin(this.phase * Math.PI * 4);
    let by = HIP_Y + (moving ? -Math.abs(step) * 0.025 * (1 - gallop) : Math.sin(this.t * 2.2) * 0.004);
    let pitch = moving ? Math.sin(this.phase * Math.PI * 2) * 0.13 * gallop + step * 0.02 * trot : 0;
    if (!this.grounded) pitch = clamp(-this.vy * 0.05, -0.35, 0.35);
    by += gallop * Math.max(0, Math.sin(this.phase * Math.PI * 2 + 0.6)) * 0.08;
    by = lerp(by, HIP_Y - 0.1, P.sit);
    pitch = lerp(pitch, -0.5, P.sit);
    by = lerp(by, 0.2, P.lie);
    pitch = lerp(pitch, 0, P.lie);
    by = lerp(by, HIP_Y - 0.08, P.bow);
    pitch = lerp(pitch, 0.32, P.bow);
    if (this.state === 'fight' && this.backT <= 0 && !moving) {
      by -= 0.05;
      pitch += 0.12;
    } // crouched, ready to spring
    this.body.position.y = by;
    this.body.rotation.x = pitch;
    this.body.rotation.z = moving ? Math.sin(this.phase * Math.PI * 2) * 0.04 * (1 - gallop) : 0;
    // lean into turns
    this.body.rotation.z += clamp(this.turnRate * v * -0.012, -0.2, 0.2);

    // head: look at what matters, sniff the ground, stretch out at a gallop
    let hy = 0,
      hp = 0;
    if (look) {
      const to = look.clone().sub(this.pos);
      hy = clamp(angleDelta(this.yaw, Math.atan2(to.x, to.z)), -0.9, 0.9);
      const flat = Math.hypot(to.x, to.z);
      hp = clamp(-Math.atan2(to.y + 1.2 - 0.8, flat) * 0.6, -0.5, 0.3);
    }
    hp += this.sniff * (0.75 + Math.sin(this.t * 14) * 0.08);
    hy += this.sniff * Math.sin(this.t * 1.7) * 0.4;
    hp += gallop * 0.35;
    hp -= P.sit * 0.15;
    hp += P.lie * 0.4;
    hp -= yawn * 0.35;
    hy += scratch * 0.35;
    this.neck.rotation.x = lerp(this.neck.rotation.x, -0.75 + hp * 0.6 - pitch, damp(6, dt));
    this.neck.rotation.y = lerp(this.neck.rotation.y, hy * 0.6, damp(5, dt));
    this.head.rotation.x = lerp(this.head.rotation.x, 0.75 + hp * 0.4, damp(6, dt));
    this.head.rotation.y = lerp(this.head.rotation.y, hy * 0.4, damp(5, dt));
    // curious head tilt when looking at the player up close
    this.head.rotation.z = lerp(
      this.head.rotation.z,
      scratch > 0 ? 0.45 : resting && distToPlayer < 3 ? Math.sin(this.t * 0.6) * 0.25 : 0,
      damp(scratch > 0 ? 8 : 3, dt),
    );

    // panting when warmed up; bark snaps the jaw
    this.pant = lerp(
      this.pant,
      v > 3 || this.state === 'zoom' || this.state === 'fight' ? 1 : resting ? 0.55 : 0.2,
      dt * 0.5,
    );
    this.jawKick = Math.max(0, this.jawKick - dt * 5);
    const jaw = this.pant * (0.2 + Math.sin(this.t * 13) * 0.08) * (1 - yawn) + this.jawKick * 0.5 + yawn * 0.85;
    this.jaw.rotation.x = jaw;
    this.tongue.visible = this.pant > 0.3 || yawn > 0.3;
    this.tongue.scale.z = 1 + Math.sin(this.t * 13) * 0.08;

    // floppy ears: a spring driven by the body's vertical motion
    const bodyVy = (by - this.lastBodyY) / Math.max(dt, 1e-4);
    this.lastBodyY = by;
    this.earVel += (-this.earSpring * 140 - this.earVel * 9 - bodyVy * 6) * dt;
    this.earSpring += this.earVel * dt;
    const alert = this.state === 'fight' ? 0.35 : 0;
    for (const [i, e] of this.ears.entries()) {
      const s = i ? 1 : -1;
      e.rotation.z =
        s * (0.1 + clamp(this.earSpring, -0.5, 0.6) + gallop * 0.35) -
        s * alert +
        (i === 1 ? Math.sin(this.t * 22) * 0.3 * scratch : 0) -
        s * yawn * 0.2;
      e.rotation.x = -gallop * 0.6 - alert * 0.5;
    }

    // tail: wag speed and height follow mood, each segment lags the last
    // the player close by makes for a happier tail; sitting it sweeps the ground, lying it thumps slowly
    const near = resting && distToPlayer < 2.5 ? 0.3 : 0;
    const mood = clamp(this.happy + near, 0, 1);
    const wagF = (4 + mood * 12) * (P.lie > 0.5 ? 0.6 : 1),
      wagA = (0.15 + mood * 0.55) * (P.lie > 0.5 ? 0.4 : 1) * (1 - scratch * 0.7);
    const tailUp = this.state === 'fight' ? -1.4 : lerp(-0.6, -1.6, this.happy) + gallop * 0.9;
    this.tail.forEach((s, i) => {
      s.rotation.x = i === 0 ? lerp(tailUp, 0.3, P.sit * 0.8 + P.lie * 0.6) : 0.25 + gallop * 0.1;
      s.rotation.z = Math.sin(this.t * wagF - i * 0.7) * wagA * (1 + i * 0.3);
    });

    this.root.position.copy(this.pos);
    const prevYaw = this.root.rotation.y;
    this.root.rotation.y = this.yaw;
    this.turnRate = lerp(this.turnRate, angleDelta(prevYaw, this.yaw) / Math.max(dt, 1e-4), damp(8, dt));
  }
  private turnRate = 0;
  /** debug: freeze in a pose ('sit' | 'lie' | 'bow' | null) */
  hold: 'sit' | 'lie' | 'bow' | null = null;
}

export let dog: Dog | null = null;
export function spawnDog(x: number, z: number) {
  dog = new Dog(x, z);
  return dog;
}
export function updateDog(dt: number) {
  dog?.update(dt);
}
