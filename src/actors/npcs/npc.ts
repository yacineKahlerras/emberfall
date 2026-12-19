// The Npc class: a villager's body, state, and small helpers (walking, standing up, hiding indoors).
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { angleDelta, damp, mulberry32 } from '../../core/math';
import { RAPIER, world } from '../../core/physics';
import { Lantern, floorAt, type Plan, type Routine } from '../../game/schedule';
import { game } from '../../game/state';
import { heightAt } from '../../world/layout';
import { Humanoid, emitStep, type AnimState, type Look } from '../humanoid';
import { hashString } from './hash';
import { ActivityMode, RoutineDestination, RoutineState, Seat, Talk } from './types';
import { updateNpc } from './update';

const tempDirection = new THREE.Vector3(),
  footWorldPos = new THREE.Vector3();

/** A villager. Most fields are internal state shared with the update, movement and routine steps in this folder. */
export class Npc {
  model: Humanoid;
  position: THREE.Vector3;
  yaw: number;
  homeYaw: number;
  rigidBody: RAPIER.RigidBody;
  waypointIndex = 0;
  waitTime = 0;
  speed = 0;
  isTalking = false;
  marker: THREE.Mesh;
  markerKind: 'none' | 'new' | 'turnin' = 'none';
  // --- life ---
  seed: number;
  random: () => number;
  speedFactor = 1;
  animState: AnimState = { speed: 0, grounded: true };
  animTimeAccumulated = 0;
  lodSlot = 0;
  hasGreeted = false;
  waveTime = 0;
  partner: Npc | null | undefined = undefined; // undefined: not looked for yet
  activity: ActivityMode = 'route';
  seat: Seat | null = null;
  sitBlend = 0;
  sitTimeLeft = 0;
  sitCooldown = 0;
  lookYaw = 0;
  distToPlayer = 999;
  // --- daily routine (town folk only; quest givers and shopkeepers have none) ---
  routine: Routine | null = null;
  /** indoors and out of sight (not talkable) */
  isAway = false;
  /** carries a lantern after dark even without a routine (merchants open late, guards) */
  lanternAtNight = false;
  lantern: Lantern | null = null;
  homePos: THREE.Vector3;
  plan: Plan | '' = '';
  routineState: RoutineState = 'day';
  routePath: THREE.Vector3[] = [];
  routeDest: RoutineDestination | null = null;
  routeExit: THREE.Vector3[] = [];
  cannotSit = false;
  watchCallTimer = 10 + Math.random() * 20;
  pendingBark: string | null = null;

  constructor(
    public name: string,
    look: Look,
    x: number,
    z: number,
    yaw: number,
    public talk: () => Talk,
    public waypoints: THREE.Vector3[] = [],
    public walkSpeed = 1.6,
    scale = 1,
    public isChatter = false,
  ) {
    this.model = new Humanoid(look, scale);
    this.model.mergeSkin(); // skin + metal in one draw call
    this.position = new THREE.Vector3(x, heightAt(x, z), z);
    this.homePos = this.position.clone();
    this.yaw = this.homeYaw = yaw;
    scene.add(this.model.root);
    this.rigidBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.position.y + 0.85, z),
    );
    world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), this.rigidBody);
    // Quest marker: a glowing gold diamond above the head
    this.marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 0.6), toneMapped: false }),
    );
    this.marker.scale.set(0.8, 1.4, 0.8);
    this.marker.visible = false;
    scene.add(this.marker);

    // a personality for the walk, seeded by name and place so it's the same every visit
    this.seed = hashString(`${name}:${Math.round(x)}:${Math.round(z)}`);
    this.random = mulberry32(this.seed);
    const rand = this.random;
    const isOld = /\b(Old|Elder|Brother|Sister)\b/.test(name) || look.hair === 0xcccccc || look.hair === 0xe8e8e8;
    const isChild = scale < 0.8;
    const isSoldier = look.armor !== undefined;
    const style = this.model.style;
    style.stoop = isOld ? 0.14 + rand() * 0.06 : isSoldier ? -0.03 : -0.02 + rand() * 0.07;
    style.swing = isChild ? 1.25 + rand() * 0.2 : isOld ? 0.55 + rand() * 0.15 : isSoldier ? 0.75 : 0.75 + rand() * 0.5;
    style.bounce = isChild ? 1.5 + rand() * 0.4 : isOld ? 0.8 : 0.8 + rand() * 0.7;
    style.cadence = isChild ? 1.15 : isOld ? 0.88 : 0.92 + rand() * 0.16;
    this.speedFactor = walkSpeed > 3 ? 1 : isOld ? 0.75 : 0.85 + rand() * 0.3;
    this.lodSlot = this.seed % 4;
    this.sitCooldown = 8 + rand() * 40;
    // footsteps near the player
    this.model.stepHook = (isLeftFoot, weight) => {
      if (this.distToPlayer > 20) return;
      (isLeftFoot ? this.model.rig.footL : this.model.rig.footR).getWorldPosition(footWorldPos);
      footWorldPos.y = Math.min(footWorldPos.y, this.position.y + 0.05);
      emitStep(footWorldPos, weight * 0.7 * this.model.scale, 'npc');
    };
  }

  /** Move somewhere new (out of sight) and take up a new walking route. */
  relocate(x: number, z: number, route: THREE.Vector3[] = [], speed = this.walkSpeed) {
    this.standUp();
    this.position.set(x, heightAt(x, z), z);
    this.waypoints = route;
    this.waypointIndex = 0;
    this.walkSpeed = speed;
    this.speed = 0;
    this.rigidBody.setTranslation({ x, y: this.position.y + 0.85, z }, true);
  }

  standUp() {
    if (this.seat) this.seat.taken = null;
    this.seat = null;
    this.activity = 'route';
    this.sitBlend = 0;
  }

  /** The other half of a chatting pair (found once, lazily). */
  findPartner() {
    this.partner = null;
    if (!this.isChatter) return;
    let bestDist = 2.6;
    for (const other of game.npcs) {
      if (other === this || !other.isChatter) continue;
      const dist = other.position.distanceTo(this.position);
      if (dist < bestDist) {
        bestDist = dist;
        this.partner = other;
      }
    }
  }

  /** Walk toward (x, z) at speed want; returns the remaining distance. */
  walkTo(dt: number, x: number, z: number, want: number, avoid: boolean) {
    const direction = tempDirection.set(x - this.position.x, 0, z - this.position.z);
    const dist = direction.length();
    if (dist < 1e-3) return 0;
    direction.divideScalar(dist);
    // step aside for the player rather than walking into them
    if (avoid) {
      const playerPos = game.player.position;
      const toPlayerX = playerPos.x - this.position.x,
        toPlayerZ = playerPos.z - this.position.z,
        toPlayerDist = Math.hypot(toPlayerX, toPlayerZ);
      if (
        toPlayerDist < 2.4 &&
        toPlayerDist > 0.01 &&
        (toPlayerX * direction.x + toPlayerZ * direction.z) / toPlayerDist > 0.15
      ) {
        const lateral = (toPlayerX * direction.z - toPlayerZ * direction.x) / toPlayerDist; // + when the player is on our left (+X)
        const side = lateral >= 0 ? 1 : -1,
          push = (1 - toPlayerDist / 2.4) * 1.4;
        const leftX = direction.z,
          leftZ = -direction.x; // our left
        direction.set(direction.x - leftX * side * push, 0, direction.z - leftZ * side * push).normalize();
      }
    }
    // ease in/out of walking instead of snapping to full speed
    const easeIn = Math.min(1, dist / 0.8);
    const targetSpeed = want * Math.max(0.35, easeIn);
    this.speed += (targetSpeed - this.speed) * damp(4, dt);
    this.position.addScaledVector(direction, Math.min(this.speed * dt, dist));
    this.position.y = floorAt(this.position.x, this.position.z);
    this.yaw += angleDelta(this.yaw, Math.atan2(direction.x, direction.z)) * damp(5, dt);
    return dist;
  }

  // ---------- daily routine ----------
  setHidden(hidden: boolean) {
    this.isAway = hidden;
    if (hidden) {
      this.model.root.removeFromParent();
      this.marker.removeFromParent();
      this.lantern?.update(0, null, false);
      this.rigidBody.setEnabled(false);
    } else {
      this.rigidBody.setEnabled(true);
      this.rigidBody.setTranslation({ x: this.position.x, y: this.position.y + 0.85, z: this.position.z }, true);
    }
  }

  update(dt: number) {
    updateNpc(this, dt);
  }
}
