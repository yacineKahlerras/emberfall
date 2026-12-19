import * as THREE from 'three';
import { scene } from '../core/engine';
import { RAPIER, world } from '../core/physics';
import { angleDelta, clamp, damp, lerp, mulberry32 } from '../core/math';
import { Humanoid, emitStep, type AnimState, type Look } from './humanoid';
import { game } from '../game/state';
import { CITY, heightAt } from '../world/layout';
import {
  Lantern,
  bark,
  clockJumped,
  detour,
  fireSpots as plazaFireSpots,
  FIRE_LOG,
  floorAt,
  lampsLit,
  mayBark,
  planFor,
  tavernAnchors,
  tickLife,
  townDoors,
  watchRoute,
  BRAZIER,
  type Plan,
  type Routine,
} from '../game/schedule';

export interface Talk {
  lines: string[];
  onEnd?: () => void;
}

/** A place to sit: a bench half or a chair. yaw is the way a sitter faces; y the seat height. */
export interface Seat {
  x: number;
  z: number;
  yaw: number;
  y: number;
  taken: Npc | null;
}
export const seats: Seat[] = [];
/** Register a bench (two places side by side) for villagers to rest on. rotY as passed to town.ts bench(). */
export function addBench(x: number, z: number, rotY: number, y = 0.56) {
  for (const sx of [-0.42, 0.42])
    seats.push({ x: x + Math.cos(rotY) * sx, z: z - Math.sin(rotY) * sx, yaw: rotY, y, taken: null });
}
// the four benches round the fountain (same placement as town.ts)
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
  addBench(CITY.x + Math.cos(a) * 9.5, CITY.z + Math.sin(a) * 9.5, Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI);
}

const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const _d = new THREE.Vector3(),
  _foot = new THREE.Vector3();
/** The log by the plaza brazier: the night's fire-sitter keeps it. */
const fireSeat: Seat = {
  x: FIRE_LOG.x + Math.sin(FIRE_LOG.yaw) * 0.06,
  z: FIRE_LOG.z,
  yaw: FIRE_LOG.yaw,
  y: heightAt(FIRE_LOG.x, FIRE_LOG.z) + 0.42,
  taken: null,
};
seats.push(fireSeat);
const WATCH_LINES = [
  "All's well!",
  'Lanterns lit, doors barred!',
  'Mind the dark, traveller.',
  'Quiet night. I like quiet.',
  'Who goes there? Oh. Carry on.',
];
const DUSK_LINES = [
  'Evening!',
  'Time I was home.',
  "Supper's waiting.",
  'Off to the Ember, then?',
  'Getting dark already.',
];
const DAWN_LINES = ['Morning!', 'Another day.', 'Mm. Bread first.'];
/** How a scheduled villager is getting on: living their day, walking somewhere, there, or indoors out of sight. */
type RState = 'day' | 'travel' | 'at' | 'hidden';
interface Dest {
  pre: THREE.Vector3[];
  at: THREE.Vector3;
  yaw: number;
  arrive: 'hide' | 'stand' | 'sit' | 'day' | 'patrol';
  exit: THREE.Vector3[];
  face?: THREE.Vector3;
}
let frameNo = 0,
  frameTime = -1;

type Mode = 'route' | 'toSeat' | 'sit' | 'rise';

export class Npc {
  model: Humanoid;
  position: THREE.Vector3;
  yaw: number;
  private homeYaw: number;
  private body: RAPIER.RigidBody;
  private wpIndex = 0;
  private waitT = 0;
  private speed = 0;
  talking = false;
  marker: THREE.Mesh;
  markerKind: 'none' | 'new' | 'turnin' = 'none';
  // --- life ---
  private seed: number;
  private rnd: () => number;
  private speedMul = 1;
  private anim: AnimState = { speed: 0, grounded: true };
  private animAcc = 0;
  private lodSlot = 0;
  private greeted = false;
  private waveT = 0;
  private partner: Npc | null | undefined = undefined; // undefined: not looked for yet
  private mode: Mode = 'route';
  private seat: Seat | null = null;
  private sitK = 0;
  private sitT = 0;
  private sitCd = 0;
  private lookYaw = 0;
  private distP = 999;
  // --- daily routine (town folk only; quest givers and shopkeepers have none) ---
  routine: Routine | null = null;
  /** indoors and out of sight (not talkable) */
  away = false;
  /** carries a lantern after dark even without a routine (merchants open late, guards) */
  lanternAtNight = false;
  private lantern: Lantern | null = null;
  private homePos: THREE.Vector3;
  private plan: Plan | '' = '';
  private rState: RState = 'day';
  private rPath: THREE.Vector3[] = [];
  private rDest: Dest | null = null;
  private rExit: THREE.Vector3[] = [];
  private noSit = false;
  private barkT = 10 + Math.random() * 20;

  constructor(
    public name: string,
    look: Look,
    x: number,
    z: number,
    yaw: number,
    public talk: () => Talk,
    private waypoints: THREE.Vector3[] = [],
    private walkSpeed = 1.6,
    scale = 1,
    private chatter = false,
  ) {
    this.model = new Humanoid(look, scale);
    this.model.mergeSkin(); // skin + metal in one draw call
    this.position = new THREE.Vector3(x, heightAt(x, z), z);
    this.homePos = this.position.clone();
    this.yaw = this.homeYaw = yaw;
    scene.add(this.model.root);
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.position.y + 0.85, z),
    );
    world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), this.body);
    // Quest marker: a glowing gold diamond above the head
    this.marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 0.6), toneMapped: false }),
    );
    this.marker.scale.set(0.8, 1.4, 0.8);
    this.marker.visible = false;
    scene.add(this.marker);

    // a personality for the walk, seeded by name and place so it's the same every visit
    this.seed = hashStr(`${name}:${Math.round(x)}:${Math.round(z)}`);
    this.rnd = mulberry32(this.seed);
    const r = this.rnd;
    const old = /\b(Old|Elder|Brother|Sister)\b/.test(name) || look.hair === 0xcccccc || look.hair === 0xe8e8e8;
    const child = scale < 0.8;
    const soldier = look.armor !== undefined;
    const st = this.model.style;
    st.stoop = old ? 0.14 + r() * 0.06 : soldier ? -0.03 : -0.02 + r() * 0.07;
    st.swing = child ? 1.25 + r() * 0.2 : old ? 0.55 + r() * 0.15 : soldier ? 0.75 : 0.75 + r() * 0.5;
    st.bounce = child ? 1.5 + r() * 0.4 : old ? 0.8 : 0.8 + r() * 0.7;
    st.cadence = child ? 1.15 : old ? 0.88 : 0.92 + r() * 0.16;
    this.speedMul = walkSpeed > 3 ? 1 : old ? 0.75 : 0.85 + r() * 0.3;
    this.lodSlot = this.seed % 4;
    this.sitCd = 8 + r() * 40;
    // footsteps near the player
    this.model.stepHook = (foot, w) => {
      if (this.distP > 20) return;
      (foot ? this.model.rig.footL : this.model.rig.footR).getWorldPosition(_foot);
      _foot.y = Math.min(_foot.y, this.position.y + 0.05);
      emitStep(_foot, w * 0.7 * this.model.scale, 'npc');
    };
  }

  /** Move somewhere new (out of sight) and take up a new walking route. */
  relocate(x: number, z: number, route: THREE.Vector3[] = [], speed = this.walkSpeed) {
    this.standUp();
    this.position.set(x, heightAt(x, z), z);
    this.waypoints = route;
    this.wpIndex = 0;
    this.walkSpeed = speed;
    this.speed = 0;
    this.body.setTranslation({ x, y: this.position.y + 0.85, z }, true);
  }

  private standUp() {
    if (this.seat) this.seat.taken = null;
    this.seat = null;
    this.mode = 'route';
    this.sitK = 0;
  }

  /** The other half of a chatting pair (found once, lazily). */
  private findPartner() {
    this.partner = null;
    if (!this.chatter) return;
    let bd = 2.6;
    for (const n of game.npcs) {
      if (n === this || !n.chatter) continue;
      const d = n.position.distanceTo(this.position);
      if (d < bd) {
        bd = d;
        this.partner = n;
      }
    }
  }

  /** Walk toward (x, z) at speed want; returns the remaining distance. */
  private walkTo(dt: number, x: number, z: number, want: number, avoid: boolean) {
    const d = _d.set(x - this.position.x, 0, z - this.position.z);
    const dist = d.length();
    if (dist < 1e-3) return 0;
    d.divideScalar(dist);
    // step aside for the player rather than walking into them
    if (avoid) {
      const p = game.player.position;
      const tx = p.x - this.position.x,
        tz = p.z - this.position.z,
        td = Math.hypot(tx, tz);
      if (td < 2.4 && td > 0.01 && (tx * d.x + tz * d.z) / td > 0.15) {
        const lateral = (tx * d.z - tz * d.x) / td; // + when the player is on our left (+X)
        const sgn = lateral >= 0 ? 1 : -1,
          k = (1 - td / 2.4) * 1.4;
        const lx = d.z,
          lz = -d.x; // our left
        d.set(d.x - lx * sgn * k, 0, d.z - lz * sgn * k).normalize();
      }
    }
    // ease in/out of walking instead of snapping to full speed
    const slow = Math.min(1, dist / 0.8);
    const target = want * Math.max(0.35, slow);
    this.speed += (target - this.speed) * damp(4, dt);
    this.position.addScaledVector(d, Math.min(this.speed * dt, dist));
    this.position.y = floorAt(this.position.x, this.position.z);
    this.yaw += angleDelta(this.yaw, Math.atan2(d.x, d.z)) * damp(5, dt);
    return dist;
  }

  // ---------- daily routine ----------
  private setHidden(h: boolean) {
    this.away = h;
    if (h) {
      this.model.root.removeFromParent();
      this.marker.removeFromParent();
      this.lantern?.update(0, null, false);
      this.body.setEnabled(false);
    } else {
      this.body.setEnabled(true);
      this.body.setTranslation({ x: this.position.x, y: this.position.y + 0.85, z: this.position.z }, true);
    }
  }

  /** Where a plan takes us: the approach path, the spot, what to do there, and the way back out. */
  private destFor(plan: Plan): Dest {
    const r = this.routine!;
    const face = (at: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - at.x, to.z - at.z);
    if (plan === 'tavern') {
      const t = tavernAnchors();
      if (t) {
        const at = t.spots[r.slot % t.spots.length];
        return {
          pre: [t.street, t.out, t.door, t.mid],
          at,
          yaw: face(at, t.center),
          arrive: 'stand',
          exit: [t.mid, t.door, t.out, t.street],
          face: t.center,
        };
      }
      plan = 'home';
    }
    if (plan === 'home') {
      const ds = townDoors();
      const d = ds[((r.door % ds.length) + ds.length) % ds.length];
      return {
        pre: [d.street, d.front],
        at: d.inside,
        yaw: face(d.front, d.inside),
        arrive: 'hide',
        exit: [d.front, d.street],
      };
    }
    if (plan === 'fire') {
      const at = plazaFireSpots[r.slot % plazaFireSpots.length];
      return { pre: [], at, yaw: face(at, BRAZIER), arrive: 'stand', exit: [], face: BRAZIER };
    }
    if (plan === 'seat') {
      const at = new THREE.Vector3(
        fireSeat.x + Math.sin(fireSeat.yaw) * 0.55,
        0,
        fireSeat.z + Math.cos(fireSeat.yaw) * 0.55,
      );
      at.y = heightAt(at.x, at.z);
      return { pre: [], at, yaw: fireSeat.yaw, arrive: 'sit', exit: [] };
    }
    if (plan === 'patrol') {
      const route = watchRoute();
      return { pre: [], at: route[0], yaw: this.homeYaw, arrive: 'patrol', exit: [] };
    }
    const at = this.waypoints.length
      ? this.waypoints[this.wpIndex]
          .clone()
          .setY(heightAt(this.waypoints[this.wpIndex].x, this.waypoints[this.wpIndex].z))
      : this.homePos;
    return { pre: [], at, yaw: this.homeYaw, arrive: 'day', exit: [] };
  }

  /** Follow the clock: start walking to wherever the hour wants us (or snap there when nobody can see). */
  private routineCheck() {
    const plan = planFor(this.routine!);
    if (plan === this.plan) return;
    const p = game.player.position;
    const far = Math.hypot(this.position.x - p.x, this.position.z - p.z) > 70;
    const snap = this.plan === '' || clockJumped() || far;
    if (this.talking) return; // finish the conversation first
    if (!snap && this.rState === 'day' && this.mode !== 'route') {
      // get up off the bench before heading anywhere
      if (this.mode === 'toSeat') this.standUp();
      else {
        if (this.mode === 'sit') this.mode = 'rise';
        return;
      }
    }
    if (snap) this.standUp();
    const from = this.plan;
    this.plan = plan;
    const dest = this.destFor(plan);
    if (snap) {
      if (this.seat) {
        this.seat.taken = null;
        this.seat = null;
      }
      this.sitK = 0;
      this.speed = 0;
      this.position.copy(dest.at);
      this.yaw = dest.yaw;
      this.rExit = dest.exit;
      this.rPath = [];
      this.rDest = dest;
      this.setHidden(dest.arrive === 'hide');
      this.arrive(true);
      this.body.setTranslation({ x: this.position.x, y: this.position.y + 0.85, z: this.position.z }, true);
      return;
    }
    // say something on the way out (or back in, in the morning)
    if (this.distP < 16 && plan !== 'patrol' && mayBark(6)) {
      const lines = plan === 'day' && from === 'home' ? DAWN_LINES : plan !== 'day' ? DUSK_LINES : null;
      if (lines) this.barkLater = lines[Math.floor(this.rnd() * lines.length)];
    }
    const path: THREE.Vector3[] = [];
    if (this.rState === 'hidden' || this.rState === 'at') path.push(...this.rExit);
    if (this.rState === 'hidden') this.setHidden(false); // step out from behind the door
    detour(path.length ? path[path.length - 1] : this.position, dest.pre[0] ?? dest.at, path);
    path.push(...dest.pre, dest.at);
    this.rPath = path;
    this.rDest = dest;
    this.rExit = [];
    this.rState = 'travel';
  }
  private barkLater: string | null = null;

  private arrive(snap = false) {
    const d = this.rDest!;
    this.rExit = d.exit;
    this.rState = d.arrive === 'hide' ? 'hidden' : d.arrive === 'stand' || d.arrive === 'sit' ? 'at' : 'day';
    if (d.arrive === 'sit') {
      if (fireSeat.taken && fireSeat.taken !== this) {
        d.arrive = 'stand';
        d.face = BRAZIER;
      } else {
        fireSeat.taken = this;
        this.seat = fireSeat;
        if (snap) this.sitK = 1;
      }
    }
    if (d.arrive === 'patrol') {
      this.waypoints = watchRoute();
      this.wpIndex = snap ? 0 : 1 % this.waypoints.length;
      this.noSit = true;
    }
    if (d.arrive === 'day' && this.routine?.role === 'watch') this.waypoints = [];
  }

  /** Walking to (or being at) a routine spot. Returns whether we're walking. */
  private routineMove(dt: number, toYaw: number): boolean {
    const d = this.rDest!;
    if (this.rState === 'travel') {
      if (this.sitK > 0 && this.seat) {
        // stand up off the log first
        this.sitK = Math.max(0, this.sitK - dt * 1.8);
        this.slideSeat(this.seat);
        if (this.sitK <= 0) {
          this.seat.taken = null;
          this.seat = null;
        }
        return false;
      }
      if (this.talking) {
        this.yaw += angleDelta(this.yaw, toYaw) * damp(6, dt);
        return false;
      }
      const wp = this.rPath[0];
      if (!wp) {
        this.arrive();
        return false;
      }
      const last = this.rPath.length === 1;
      const want = Math.min(this.walkSpeed * this.speedMul, 2.6) * (this.model.scale < 0.8 ? 1.4 : 1);
      const rest = this.walkTo(dt, wp.x, wp.z, want, true);
      this.doorStep();
      if (rest < (last ? 0.12 : 0.55)) {
        this.rPath.shift();
        if (!this.rPath.length) {
          this.arrive();
          if ((this.rState as RState) === 'hidden') this.setHidden(true);
        }
      }
      return true;
    }
    // at the spot
    if (d.arrive === 'sit' && this.seat) {
      if (this.talking) return false;
      this.yaw += angleDelta(this.yaw, this.seat.yaw) * damp(6, dt);
      if (Math.abs(angleDelta(this.yaw, this.seat.yaw)) < 0.3) this.sitK = Math.min(1, this.sitK + dt * 1.6);
      this.slideSeat(this.seat);
      return false;
    }
    const want = this.talking
      ? toYaw
      : d.face
        ? Math.atan2(d.face.x - this.position.x, d.face.z - this.position.z)
        : d.yaw;
    this.yaw += angleDelta(this.yaw, want) * damp(this.talking ? 6 : 3, dt);
    return false;
  }

  /** Seated: slide from in front of the seat back onto it as the knees bend. */
  private slideSeat(s: Seat) {
    const fx = Math.sin(s.yaw),
      fz = Math.cos(s.yaw);
    const e = this.sitK * this.sitK * (3 - 2 * this.sitK);
    const ax = s.x + fx * 0.55,
      az = s.z + fz * 0.55,
      sx = s.x + fx * 0.06,
      sz = s.z + fz * 0.06;
    this.position.x = lerp(ax, sx, e);
    this.position.z = lerp(az, sz, e);
    this.position.y = heightAt(this.position.x, this.position.z);
  }

  /** Climb the door step of our house (its floor stands on a 0.6 m plinth). */
  private doorStep() {
    if (!this.routine || this.routine.door < 0) return;
    const ds = townDoors();
    const dr = ds[this.routine.door % ds.length];
    const dx = this.position.x - CITY.x,
      dz = this.position.z - CITY.z;
    const r = Math.hypot(dx, dz);
    if (r < 21.2 || r > 25) return;
    const lateral = Math.abs(Math.sin(Math.atan2(dz, dx) - dr.a)) * r;
    if (lateral < 0.9) this.position.y += clamp((r - 21.3) / 1.1, 0, 1) * 0.6;
  }

  update(dt: number) {
    const p = game.player;
    if (game.time !== frameTime) {
      frameTime = game.time;
      frameNo++;
    }
    tickLife(dt);
    if (this.routine) this.routineCheck();
    if (this.away) return; // indoors for the night
    // villagers out of range sleep, detached from the scene graph
    if (
      !this.talking &&
      (Math.abs(this.position.x - p.position.x) > 100 || Math.abs(this.position.z - p.position.z) > 100)
    ) {
      if (this.model.root.parent) {
        this.model.root.removeFromParent();
        this.marker.removeFromParent();
      }
      return;
    }
    if (!this.model.root.parent) {
      scene.add(this.model.root);
      scene.add(this.marker);
    }
    if (this.partner === undefined) this.findPartner();
    const tx = p.position.x - this.position.x,
      tz = p.position.z - this.position.z;
    const dist = (this.distP = Math.hypot(tx, tz));
    const toYaw = Math.atan2(tx, tz);
    const near = dist < 5;
    let moving = false;
    this.sitCd -= dt;

    if (this.rState === 'travel' || this.rState === 'at') {
      moving = this.routineMove(dt, toYaw);
    } else if (this.mode === 'sit' || this.mode === 'toSeat' || this.mode === 'rise') {
      const s = this.seat!;
      const fx = Math.sin(s.yaw),
        fz = Math.cos(s.yaw);
      if (this.talking) {
        // turn the head (not the body) to the player while seated
      } else if (this.mode === 'toSeat') {
        const ax = s.x + fx * 0.55,
          az = s.z + fz * 0.55;
        if (this.walkTo(dt, ax, az, this.walkSpeed * this.speedMul, true) > 0.12) moving = true;
        else {
          this.speed = 0;
          this.yaw += angleDelta(this.yaw, s.yaw) * damp(6, dt);
          if (Math.abs(angleDelta(this.yaw, s.yaw)) < 0.15) {
            this.mode = 'sit';
            this.sitT = 14 + this.rnd() * 22;
          }
        }
      } else if (this.mode === 'sit') {
        this.sitK = Math.min(1, this.sitK + dt * 1.6);
        this.yaw += angleDelta(this.yaw, s.yaw) * damp(6, dt);
        if ((this.sitT -= dt) <= 0) this.mode = 'rise';
      } else {
        this.sitK = Math.max(0, this.sitK - dt * 1.8);
        if (this.sitK <= 0) {
          this.standUp();
          this.sitCd = 40 + this.rnd() * 60;
        }
      }
      if (this.seat) {
        // slide from in front of the bench back onto the seat as the knees bend
        const e = this.sitK * this.sitK * (3 - 2 * this.sitK);
        const ax = s.x + fx * 0.55,
          az = s.z + fz * 0.55,
          sx = s.x + fx * 0.06,
          sz = s.z + fz * 0.06;
        if (this.mode !== 'toSeat') {
          this.position.x = lerp(ax, sx, e);
          this.position.z = lerp(az, sz, e);
          this.position.y = heightAt(this.position.x, this.position.z);
        }
      }
    } else if (this.talking || (near && !this.waypoints.length && !this.partner)) {
      this.yaw += angleDelta(this.yaw, toYaw) * damp(6, dt);
    } else if (this.waypoints.length && !this.talking) {
      // a free bench nearby? sit down a while
      if (
        this.sitCd <= 0 &&
        this.walkSpeed < 3 &&
        this.waypoints.length >= 3 &&
        this.markerKind === 'none' &&
        !this.noSit
      ) {
        this.sitCd = 6;
        let best: Seat | null = null,
          bd = 7;
        for (const s of seats) {
          if (s.taken) continue;
          const d = Math.hypot(s.x - this.position.x, s.z - this.position.z);
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        if (best && this.rnd() < 0.6) {
          best.taken = this;
          this.seat = best;
          this.mode = 'toSeat';
        }
      }
      if (this.mode === 'route') {
        if (this.waitT > 0) this.waitT -= dt;
        else {
          const wp = this.waypoints[this.wpIndex];
          if (this.walkTo(dt, wp.x, wp.z, this.walkSpeed * this.speedMul, this.walkSpeed < 3) < 0.4) {
            this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
            this.waitT = this.walkSpeed > 3 ? 0 : 1 + this.rnd() * 2;
          } else moving = true;
        }
      }
    } else if (this.partner && !near) {
      // face whoever we're chatting with
      const q = this.partner.position;
      this.yaw += angleDelta(this.yaw, Math.atan2(q.x - this.position.x, q.z - this.position.z)) * damp(2, dt);
    } else {
      this.yaw += angleDelta(this.yaw, this.homeYaw) * damp(2, dt);
    }
    if (!moving) this.speed = Math.max(0, this.speed - dt * 6);
    this.body.setNextKinematicTranslation({ x: this.position.x, y: this.position.y + 0.85, z: this.position.z });
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;

    // --- what the body is doing ---
    const A = this.anim;
    // chatting pairs take turns: one talks with their hands, the other listens and nods
    let talk = this.talking ? 1 : 0,
      speak = this.talking ? 1 : 0,
      nod = 0;
    if (!this.talking && this.chatter) {
      const pairSeed = this.partner ? (hashStr(this.partner.name) ^ this.seed) % 1000 : this.seed % 1000;
      const t = game.time + pairSeed;
      const per = 4.5 + (pairSeed % 30) / 10;
      const turn = Math.floor(t / per) % 2;
      const me = this.partner ? (this.seed < this.partner.seed ? 0 : 1) : 0;
      const pause = Math.sin(t * 0.21) < -0.75; // now and then a lull
      if (!pause && turn === me) {
        talk = 1;
        speak = 0.75;
      } else if (!pause) nod = Math.pow(Math.max(0, Math.sin(t * 2.1 + me)), 12) * 0.22;
    }
    // an evening crowd (tavern, brazier) takes turns too, round the circle
    const inGroup = !this.talking && this.rState === 'at' && this.rDest?.arrive === 'stand';
    if (inGroup) {
      const n = 4,
        me = this.routine!.slot % n;
      const t = game.time + (this.plan === 'tavern' ? 17 : 5);
      const per = 3.6 + (me % 2) * 0.4;
      const pause = Math.sin(t * 0.17 + me) < -0.8;
      if (!pause && Math.floor(t / per) % n === me) {
        talk = 1;
        speak = 0.75;
      } else if (!pause) nod = Math.pow(Math.max(0, Math.sin(t * 1.9 + me * 1.3)), 12) * 0.2;
    }
    // say hello: a wave the first time the player comes up to someone this session
    if (!this.greeted && game.mode === 'play' && dist < 8 && dist > 2.2 && !this.talking && this.mode !== 'sit') {
      const facing = Math.abs(angleDelta(this.yaw, toYaw)) < 1.3;
      const approaching = (p.vel.x * -tx + p.vel.z * -tz) / Math.max(dist, 0.1) > 0.5 || p.vel.lengthSq() < 0.5;
      if (facing && approaching) {
        this.greeted = true;
        if (this.rnd() < 0.75) this.waveT = 1.9;
      }
    }
    this.waveT = Math.max(0, this.waveT - dt);
    const wave = this.waveT > 0 ? Math.min(1, this.waveT * 3, (1.9 - this.waveT) * 4) : 0;

    // glance at the player when they come close, and follow them with the eyes
    let lookT: number | undefined;
    let pitch = 0;
    if (dist < 7.5 && dist > 0.1 && game.mode !== 'start') {
      const rel = angleDelta(this.yaw, toYaw);
      if (Math.abs(rel) < 2.0) {
        lookT = clamp(rel, -1.2, 1.2);
        // children look up at a knight
        pitch =
          -Math.atan2(
            p.position.y + 1.62 - (this.position.y + (this.sitK > 0.5 ? 1.15 : 1.55) * this.model.scale),
            Math.max(dist, 0.6),
          ) * 0.8;
      }
    }
    if ((this.partner || inGroup) && lookT === undefined && !this.talking) lookT = 0;
    this.lookYaw = lookT ?? 0;

    A.speed = this.speed;
    A.grounded = true;
    A.talk = talk;
    A.speak = speak;
    A.nod = nod;
    A.look = lookT;
    A.lookPitch = pitch;
    A.wave = wave;
    A.sit = this.sitK;
    A.sitY = this.seat ? this.seat.y - this.position.y : 0.56;
    A.fidget = !this.waypoints.length && !this.chatter && !this.talking && dist > 4 && this.rState === 'day';

    // distant villagers animate at a lower rate (staggered so they don't all update on one frame)
    this.animAcc += dt;
    const every = dist > 50 ? 4 : dist > 28 ? 2 : 1;
    if ((frameNo + this.lodSlot) % every === 0 || this.talking) {
      this.model.update(this.animAcc, A);
      this.animAcc = 0;
    }

    // a lantern after dark (not indoors, not while sitting by the brazier)
    if (this.routine?.lantern || this.lanternAtNight) {
      this.lantern ??= new Lantern();
      const show = lampsLit() && !(this.rState === 'at' && (this.plan === 'tavern' || this.sitK > 0)) && dist < 90;
      this.lantern.update(dt, show ? this.model.rig.handL : null, true);
    }
    // a word now and then: the watch calls the hour, villagers greet the evening
    if (this.barkLater && dist < 18) {
      bark(this.model.head, this.barkLater, 0.55 * this.model.scale + 0.35);
      this.barkLater = null;
    }
    if (this.plan === 'patrol' && !this.talking && (this.barkT -= dt) <= 0) {
      this.barkT = 22 + this.rnd() * 20;
      if (dist < 26 && mayBark(5)) bark(this.model.head, WATCH_LINES[Math.floor(this.rnd() * WATCH_LINES.length)], 0.9);
    }
    this.marker.visible = this.markerKind !== 'none';
    if (this.marker.visible) {
      this.marker.position.copy(this.position);
      this.marker.position.y += 2.6 + Math.sin(game.time * 3) * 0.12;
      this.marker.rotation.y += dt * 2;
      const c = (this.marker.material as THREE.MeshBasicMaterial).color;
      if (this.markerKind === 'new') c.setRGB(4, 2.6, 0.6);
      else c.setRGB(1.2, 2.6, 4);
    }
  }
}
