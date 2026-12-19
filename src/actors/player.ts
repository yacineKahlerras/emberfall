import * as THREE from 'three';
import { scene, grade } from '../core/engine';
import { RAPIER, world, charController, isScenery } from '../core/physics';
import { input, rumble } from '../core/input';
import { sfx, music, surfaceAt } from '../core/audio';
import { angleDelta, clamp, damp, lerp, range, rng } from '../core/math';
import { Humanoid, IDLE_POSE, SWINGS, samplePose, emitStep, type SwingName } from './humanoid';
import { interactables } from '../game/interact';
import { SwordTrail, fx, damageNumber, feel, shockwave, flashLight, FIRE } from '../game/fx';
import { playerStrike, flaskMesh, type StrikeDef } from '../game/combat';
import { levelDamage, usePotion, progress } from '../game/progress';
import { lock } from '../game/lockon';
import { spawnProjectile } from '../game/projectiles';
import { game, type Hittable } from '../game/state';
import { SPAWN, heightAt, MARSH_WATER } from '../world/layout';
import { waterDepthAt } from '../core/surface';
import { waterRing } from '../world/reactive';
import { findMantle, mantlePath, swimSurge, type MantlePlan } from '../game/traversal';
import { ride, rideSteer, rideController, riderAction, knockOff } from './horse';
import { KnightGear, type GearState } from './gear';
import { bought, gearHooks, toughness, mending } from '../game/gearState';

/** One attack: which keyframed swing to play, when it hits, how it moves the body. */
interface Move extends StrikeDef {
  swing: SwingName;
  dur: number;
  hits: number[]; // normalized times the blade connects
  lunge: number; // forward speed during the lunge window
  lungeAt?: [number, number];
  spin?: number; // extra body turn in radians (spin attacks)
  spinAt?: [number, number];
  chain: number; // from here a queued click flows into the next move
  trail: [number, number];
  fire?: boolean; // flames along the blade
}

const M = (m: Partial<Move> & Pick<Move, 'swing' | 'dur' | 'hits' | 'damage'>): Move => ({
  reach: 2.6,
  arc: 1.25,
  knock: 5,
  heavy: false,
  lunge: 4,
  chain: 0.68,
  trail: [0.18, 0.62],
  ...m,
});

const MOVES = {
  slashR: M({ swing: 'slashR', dur: 0.46, hits: [0.42], damage: 12 }),
  slashL: M({ swing: 'slashL', dur: 0.46, hits: [0.42], damage: 13 }),
  thrust: M({
    swing: 'thrust',
    dur: 0.5,
    hits: [0.43],
    damage: 17,
    reach: 3.4,
    arc: 0.55,
    knock: 8,
    lunge: 8,
    lungeAt: [0.3, 0.5],
    trail: [0.32, 0.55],
  }),
  spin: M({
    swing: 'spin',
    dur: 0.64,
    hits: [0.5, 0.68],
    damage: 11,
    reach: 2.9,
    arc: Math.PI,
    knock: 7,
    lunge: 3,
    spin: Math.PI * 2,
    spinAt: [0.32, 0.8],
    trail: [0.3, 0.85],
    chain: 0.78,
  }),
  rising: M({
    swing: 'rising',
    dur: 0.56,
    hits: [0.38],
    damage: 16,
    arc: 1.1,
    knock: 3,
    lunge: 5,
    lungeAt: [0.22, 0.42],
    trail: [0.27, 0.55],
  }),
  overhead: M({
    swing: 'overhead',
    dur: 0.72,
    hits: [0.52],
    damage: 28,
    reach: 3.1,
    arc: 0.9,
    knock: 11,
    heavy: true,
    lunge: 6,
    chain: 0.85,
    trail: [0.42, 0.62],
  }),
  dash: M({
    swing: 'thrust',
    dur: 0.55,
    hits: [0.4, 0.46],
    damage: 14,
    reach: 3.2,
    arc: 0.8,
    knock: 10,
    lunge: 15,
    lungeAt: [0.15, 0.5],
    trail: [0.3, 0.6],
  }),
  heavy: M({
    swing: 'overhead',
    dur: 0.72,
    hits: [0.52],
    damage: 42,
    reach: 3.4,
    arc: 1.0,
    knock: 14,
    heavy: true,
    lunge: 7,
    trail: [0.38, 0.62],
    fire: true,
  }),
  whirl: M({
    swing: 'whirl',
    dur: 1.45,
    hits: [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82],
    damage: 10,
    reach: 3.4,
    arc: Math.PI,
    knock: 5,
    lunge: 2.2,
    lungeAt: [0, 0.85],
    spin: Math.PI * 6,
    spinAt: [0.02, 0.86],
    trail: [0.02, 0.86],
    fire: true,
  }),
  cast: M({ swing: 'cast', dur: 0.62, hits: [], damage: 0, lunge: 0, chain: 0.6 }),
  nova: M({ swing: 'nova', dur: 0.85, hits: [], damage: 0, lunge: 0, chain: 0.8 }),
} satisfies Record<string, Move>;
type MoveName = keyof typeof MOVES;
const COMBO: MoveName[] = ['slashR', 'slashL', 'thrust', 'spin', 'rising', 'overhead'];

export const ABILITIES = [
  { key: 'Digit1', name: 'Ember Bolt', cd: 2.2 },
  { key: 'Digit2', name: 'Leap Slam', cd: 7 },
  { key: 'Digit3', name: 'Flame Nova', cd: 11 },
];

const HALF_H = 0.5,
  RADIUS = 0.35;
const WALK = 5.2,
  RUN = 9,
  GRAVITY = 28,
  JUMP = 9.5;
const CHARGE_START = 0.22,
  CHARGE_FULL = 1.1;
/** Swimming: start past this depth, stand again below SWIM_OUT; feet float FLOAT below the surface. */
const SWIM_IN = 1.3,
  SWIM_OUT = 1.1,
  FLOAT = 1.1,
  SWIM = 2.4,
  SWIM_FAST = 4.1;
const _step = new THREE.Vector3();

export interface DamageOpts {
  ranged?: boolean;
  unblockable?: boolean;
  attacker?: { stagger(t: number, riposte?: boolean): void };
  projectile?: string;
}
export type DamageResult = 'hit' | 'blocked' | 'parried' | null;

export class Player {
  model = new Humanoid({
    skin: 0xe0ac8a,
    shirt: 0x2c4a8a,
    pants: 0x3b3027,
    boots: 0x2a1f18,
    armor: 0xa7b0bb,
    helmet: 0xb3bcc6,
    plume: 0xc0392b,
    cape: 0x2c4a8a,
    sword: 'iron',
    shield: 0x2c4a8a,
    shieldRim: 0xb3bcc6,
  });
  position = new THREE.Vector3(SPAWN.x, heightAt(SPAWN.x, SPAWN.z), SPAWN.z);
  vel = new THREE.Vector3();
  vy = 0;
  yaw = Math.PI;
  grounded = true;
  hp = 120;
  maxHp = 120;
  damageMult = 1;
  swordName = 'Iron Sword';
  cooldowns = [0, 0, 0];
  comboHits = 0;
  private comboT = 0;
  private body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  private attack: { move: MoveName; t: number; hit: number; queued: boolean; whoosh: boolean; spin0: number } | null =
    null;
  private comboIdx = 0;
  private comboReset = 0;
  private roll: { t: number; dir: THREE.Vector3 } | null = null;
  private leap: { t: number; landed: number; target: THREE.Vector3 } | null = null;
  private plunge = false;
  private press = -1; // seconds the attack button has been held, -1 when up
  charge = 0; // 0..1 while charging
  private chargeFull = false;
  blockK = 0;
  private blockAge = 99;
  private slowT = 0;
  private hurtT = 0;
  private invuln = 0;
  private sinceDamage = 99;
  private deadT: number | null = null;
  // --- life details ---
  private airTop = 0; // highest point of the current fall
  private landT = 0; // 0..1 landing squash, decays
  private pivotT = 0; // quick turn-around skid
  private hurtDir = 0; // model-space angle the last blow came from
  private combatT = 0; // seconds since the last sign of a fight (guard stays up a while)
  private lookT = 0; // re-pick the point of interest a few times a second
  private lookAt: THREE.Vector3 | null = null;
  private lookH = 1.5; // height of the look target's eyes / centre above its feet
  private lookYaw = 0;
  private lookPitch = 0;
  private trail = new SwordTrail();
  private tipW = new THREE.Vector3();
  private baseW = new THREE.Vector3();
  private spinOff = 0;
  private bladeMat: THREE.MeshStandardMaterial | null = null;
  private bladeE = new THREE.Color(0, 0, 0);
  private bladeI = 0;
  sprinting = false;
  /** Purchases and milestones, worn on the model. */
  readonly gear: KnightGear;
  /** Set while a calm activity (fishing) has the knight's hands full: no moving, attacks, abilities or flask. */
  held = false;
  /** ---- rest (rest.ts): 0..1 sitting on the ground by a campfire; the rest ritual drives it. */
  restSit = 0;
  /** In deep water: floating at the surface, stroking along; no fighting. */
  swimming = false;
  private swimK = 0; // 0..1 blend of the swimming body
  private stroke = 0; // breaststroke phase 0..1
  private strokeMove = 0; // 0 treading .. 1 stroking forward
  private wakeT = 0;
  /** Hauling up onto a ledge. */
  private mantle: (MantlePlan & { t: number; from: THREE.Vector3; planted: boolean }) | null = null;
  private pushT = 0; // seconds spent pushing into a ledge on foot
  get mantling() {
    return this.mantle !== null;
  }

  constructor() {
    scene.add(this.model.root);
    this.gear = new KnightGear(this.model); // before the x-ray twins, so gear gets silhouettes too
    this.model.enableXray();
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        this.position.x,
        this.position.y + HALF_H + RADIUS,
        this.position.z,
      ),
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF_H, RADIUS), this.body);
    this.bladeMat = (this.model.blade?.material as THREE.MeshStandardMaterial) ?? null;
    this.flask = flaskMesh(1);
    this.flask.position.set(0, -0.1, 0.06);
    this.flask.rotation.x = -0.6;
    this.flask.visible = false;
    this.model.rig.handL.add(this.flask);
    // footfalls: a sound hook for every plant, and a puff of dust off running feet
    this.model.stepHook = (foot, w) => {
      (foot ? this.model.rig.footL : this.model.rig.footR).getWorldPosition(_step);
      _step.y = Math.min(_step.y, this.position.y + 0.06);
      const run = Math.hypot(this.vel.x, this.vel.z) > 6.5;
      emitStep(_step, run ? Math.max(w, 0.65) : w, 'player');
      if (run && !ride.on) fx.dust(_step, rng() < 0.5 ? 1 : 2);
    };
    this.syncModel();
  }

  get alive() {
    return this.deadT === null;
  }
  get attacking() {
    return this.attack !== null || this.leap !== null;
  }
  get blocking() {
    return this.blockK > 0.5;
  }
  /** Damage multiplier including a shrine blessing. */
  get mult() {
    return this.damageMult * levelDamage() * (this.blessT > 0 ? 1.35 : 1);
  }
  /** Drinking from the flask: a committed second, healing flows in near the end. */
  private drink: { t: number; healed: number } | null = null;
  private flask: THREE.Group | null = null;
  get drinking() {
    return this.drink !== null;
  }
  blessT = 0;
  cdMult = 1;
  bless(sec: number) {
    this.blessT = sec;
  }

  /** Armor finish by tier: plain steel, blued, dark blued, gilded. */
  armorTier(n: number) {
    const metal = this.model.materials.find((m) => m.metalness > 0.5);
    if (!metal) return;
    const tints: [number, number, number, number][] = [
      [1, 1, 1, 0.3],
      [0.82, 0.92, 1.08, 0.26],
      [0.58, 0.7, 1.0, 0.22],
      [1.5, 1.12, 0.56, 0.24],
    ];
    const [r, g, b, rough] = tints[Math.min(n, 3)];
    metal.color.setRGB(r, g, b);
    metal.roughness = rough;
  }

  /** Everything the knight's look depends on. */
  gearState(): GearState {
    return {
      hone: bought.edge,
      ember: this.swordName === 'Emberblade',
      armor: bought.armor,
      pauldrons: bought.pauldrons,
      cloak: bought.cloak,
      charm: bought.charm,
      level: progress.level,
      shards: gearHooks.shards(),
      emberlings: gearHooks.emberlings(),
    };
  }
  /** Put on everything in the current state without a "new gear" moment (after loading a save). */
  syncGear() {
    this.gear.update(0, this.gearState(), true);
  }

  upgradeSword() {
    this.damageMult = 1.6;
    this.swordName = 'Emberblade';
    if (this.bladeMat) {
      this.bladeMat.color.set(0xffd2a0);
      this.bladeE.set(0xff6a1a);
      this.bladeI = 2.2;
    }
    this.trail.color.setRGB(4, 1.7, 0.5);
  }

  heal(amount: number) {
    if (!this.alive) return;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hp > before)
      damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.1, 0)), `+${Math.round(this.hp - before)}`, 'heal');
  }

  slow(t: number) {
    this.slowT = Math.max(this.slowT, t);
    damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 'Webbed!', 'info');
  }

  takeDamage(amount: number, from: THREE.Vector3, opts: DamageOpts = {}): DamageResult {
    if (!this.alive || this.invuln > 0 || game.mode !== 'play') return null;
    amount = Math.max(1, Math.round(amount * toughness())); // Ember-forged Pauldrons
    const to = from.clone().sub(this.position).setY(0).normalize();
    const facing = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const inFront = facing.dot(to) > 0.25;
    const chest = this.position
      .clone()
      .add(new THREE.Vector3(0, 1.2, 0))
      .addScaledVector(to, 0.5);
    if (this.blockK > 0.5 && inFront && !opts.unblockable) {
      if (this.blockAge < 0.25) {
        // perfect parry: no damage, attacker reels, time stutters
        sfx.parry();
        rumble(0.15, 0.9, 90);
        fx.sparks(chest, new THREE.Color(6, 4.5, 1.5), 36, 12);
        flashLight(chest, new THREE.Color(1, 0.8, 0.4), 14, 0.25);
        damageNumber(chest.clone().add(new THREE.Vector3(0, 0.9, 0)), 'PARRY!', 'crit');
        feel.freeze(0.16);
        feel.addShake(0.25);
        opts.attacker?.stagger(1.8, true);
        this.invuln = 0.25;
        return 'parried';
      }
      const dmg = Math.max(1, Math.round(amount * 0.12));
      this.hp -= dmg;
      this.vel.addScaledVector(to, -3.5);
      sfx.block();
      fx.sparks(chest, undefined, 16, 7);
      feel.addShake(0.15);
      damageNumber(chest.clone().add(new THREE.Vector3(0, 0.8, 0)), 'Blocked', 'info');
      if (this.hp <= 0) this.die();
      return 'blocked';
    }
    this.hp -= amount;
    this.sinceDamage = 0;
    this.hurtT = 1;
    this.hurtDir = angleDelta(this.yaw, Math.atan2(to.x, to.z)); // flinch away from the blow
    this.combatT = 0;
    this.invuln = 0.45;
    this.vel.addScaledVector(to, -7);
    // getting hit interrupts light attacks, not heavy ones
    if (this.attack && !MOVES[this.attack.move].heavy && this.attack.move !== 'whirl') this.attack = null;
    if (this.drink) {
      this.drink = null;
      damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 'Spilled!', 'info');
    }
    this.charge = 0;
    this.press = -1;
    damageNumber(this.position.clone().add(new THREE.Vector3(0, 2, 0)), `-${amount}`, 'hurt');
    fx.sparks(this.position.clone().add(new THREE.Vector3(0, 1.2, 0)), new THREE.Color(4, 0.6, 0.4), 10, 5);
    feel.addShake(0.4);
    feel.freeze(0.05);
    sfx.hurt();
    if (amount >= 20) rumble(0.9, 0.6, 280);
    else rumble(0.45, 0.35, 140);
    grade.uniforms.uHurt.value = 1;
    // a heavy blow throws a rider from the saddle
    if (ride.on && amount >= 20 && this.hp > 0) {
      knockOff(to.clone().negate());
      this.roll = { t: 0.2, dir: to.clone().negate() };
    }
    if (this.hp <= 0) this.die();
    return 'hit';
  }

  private die() {
    this.hp = 0;
    this.deadT = 0;
    this.attack = this.roll = this.leap = this.drink = this.mantle = null;
    game.mode = 'dead'; // first: a failing sound must never leave the knight dead without a respawn
    try {
      sfx.death();
      music.stinger('death');
    } catch (err) {
      console.error(err);
    }
  }

  respawn() {
    this.deadT = null;
    this.hp = this.maxHp;
    this.cooldowns.fill(0);
    this.teleport(SPAWN.x, SPAWN.z, Math.PI);
    game.mode = 'play';
  }

  teleport(x: number, z: number, yaw = this.yaw, y?: number) {
    this.position.set(x, y ?? heightAt(x, z) + 0.1, z);
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.yaw = yaw;
    this.mantle = null;
    this.body.setTranslation({ x, y: this.position.y + HALF_H + RADIUS, z }, true);
    this.syncModel();
  }

  /** Soft lock: the closest enemy roughly in front, if any. */
  private softTarget(dir: THREE.Vector3, range = 6, cone = 1.4): Hittable | null {
    const lt = lock.target;
    if (lt && lt.canBeHit() && lt.position.distanceTo(this.position) < Math.max(range, 8) + lt.radius) return lt;
    let best: Hittable | null = null,
      bestScore = Infinity;
    for (const e of game.enemies) {
      if (!e.canBeHit()) continue;
      const to = e.position.clone().sub(this.position).setY(0);
      const d = to.length();
      if (d > range + e.radius) continue;
      const ang = Math.acos(clamp(to.normalize().dot(dir), -1, 1));
      if (ang > cone) continue;
      const score = d + ang * 3;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private faceTarget(dir: THREE.Vector3) {
    const t = this.softTarget(dir);
    const f = t ? t.position.clone().sub(this.position).setY(0) : dir;
    this.yaw = Math.atan2(f.x, f.z);
  }

  private startMove(move: MoveName, dir: THREE.Vector3) {
    this.attack = { move, t: 0, hit: 0, queued: false, whoosh: false, spin0: 0 };
    this.faceTarget(dir);
  }

  private nextCombo(dir: THREE.Vector3) {
    const move = COMBO[this.comboIdx % COMBO.length];
    this.comboIdx++;
    this.startMove(move, dir);
  }

  private bladeGlow(k: number, color = new THREE.Color(1, 0.45, 0.1)) {
    if (!this.bladeMat) return;
    this.bladeMat.emissive.copy(this.bladeE).lerp(color, Math.min(1, k * 1.5));
    this.bladeMat.emissiveIntensity = this.bladeI + k * 4;
  }

  update(dt: number) {
    const camYaw = game.camYaw;
    const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw));
    const canAct = game.mode === 'play' && this.alive && !this.held;
    const riding = ride.on;
    const act = canAct && !riding; // on horseback: no rolls, blocks, flask, abilities or combos
    this.updateSwimState(riding);
    // swimming or hauling up a ledge: no rolls, blocks, flask, abilities or combos either
    const fight = act && !this.swimming && !this.mantle;
    const wish = new THREE.Vector3();
    let moveMag = 0;
    if (canAct) {
      const ax = input.moveAxis;
      wish.addScaledVector(fwd, ax.y).addScaledVector(right, ax.x);
      moveMag = Math.min(1, Math.hypot(ax.x, ax.y));
    }
    if (wish.lengthSq() > 0) wish.normalize();
    const aimDir = wish.lengthSq() ? wish.clone() : fwd.clone();

    this.invuln -= dt;
    this.hurtT = Math.max(0, this.hurtT - dt * 3.5);
    this.sinceDamage += dt;
    this.slowT -= dt;
    this.blessT -= dt;
    this.comboT -= dt;
    if (this.comboT <= 0) this.comboHits = 0;
    for (let i = 0; i < 3; i++) this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
    if (!this.attack && !this.leap) {
      this.comboReset -= dt;
      if (this.comboReset <= 0) this.comboIdx = 0;
    }

    const busy = !!(this.attack || this.roll || this.leap || this.drink || this.mantle);

    // --- Healing flask ---
    if (fight && (input.pressed('Digit4') || input.pressed('KeyH')) && !busy && this.grounded) {
      if (this.hp >= this.maxHp)
        damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'Already healthy', 'info');
      else if (!usePotion())
        damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.3, 0)), 'No potions left', 'info');
      else {
        this.drink = { t: 0, healed: 0 };
        this.charge = 0;
        this.press = -1;
        sfx.drink();
      }
    }
    if (this.drink) {
      const d = this.drink;
      d.t += dt;
      // the heal pours in over 0.4 s once the flask is at the lips
      const total = this.maxHp * 0.4;
      const want = clamp((d.t - 0.5) / 0.4, 0, 1) * total;
      if (want > d.healed) {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + (want - d.healed));
        d.healed = want;
        if (this.hp > before && rng() < 0.5)
          fx.burst(
            this.position.clone().add(new THREE.Vector3(range(-0.4, 0.4), range(0.3, 1.8), range(-0.4, 0.4))),
            new THREE.Color(1, 4, 1.6),
            2,
            1.5,
            0.06,
            -3,
          );
      }
      if (d.t >= 0.5 && d.t - dt < 0.5) {
        fx.heal(this.position);
        damageNumber(this.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `+${Math.round(total)}`, 'heal');
      }
      if (d.t >= 1.05) this.drink = null;
    }
    if (this.flask) this.flask.visible = !!this.drink;

    // --- Shield (hold right mouse) ---
    const wantBlock =
      input.blockHeld() &&
      fight &&
      !this.roll &&
      !this.leap &&
      !this.drink &&
      (!this.attack || this.attack.t / MOVES[this.attack.move].dur > 0.55);
    if (wantBlock && this.attack) this.attack = null;
    if (wantBlock && this.blockK < 0.5) this.blockAge = 0;
    this.blockAge += dt;
    this.blockK = wantBlock ? 1 : 0;

    // --- Dodge roll ---
    const wantRoll = fight && (input.pressed('KeyQ') || input.pressed('ControlLeft') || input.pressed('KeyC'));
    if (
      wantRoll &&
      !this.roll &&
      !this.leap &&
      this.grounded &&
      (!this.attack || this.attack.t > MOVES[this.attack.move].dur * 0.35)
    ) {
      const dir = wish.lengthSq() ? wish.clone() : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.roll = { t: 0, dir };
      this.attack = null;
      this.drink = null;
      this.charge = 0;
      this.press = -1;
      this.yaw = Math.atan2(dir.x, dir.z);
      this.invuln = 0.4;
      sfx.roll();
    }

    // --- Attack button: tap = combo, hold = charge ---
    const atkDown = fight && (input.isDown('Mouse0') || input.isDown('KeyF'));
    const atkPressed = fight && (input.pressed('Mouse0') || input.pressed('KeyF'));
    if (atkPressed && !this.roll && !this.leap && !this.drink && this.blockK === 0) {
      if (this.attack) {
        if (this.attack.t > MOVES[this.attack.move].dur * 0.2) this.attack.queued = true;
      } else if (!this.grounded && this.position.y - heightAt(this.position.x, this.position.z) > 0.8) {
        // air attack: plunge straight down
        this.plunge = true;
        this.vy = -22;
        this.attack = { move: 'overhead', t: 0.2, hit: 1, queued: false, whoosh: true, spin0: 0 };
        sfx.swoosh(0.6);
      } else if (this.sprinting) {
        this.startMove('dash', aimDir);
        this.comboIdx = 1;
      } else {
        this.press = 0;
      }
    }
    if (this.press >= 0) {
      this.press += dt;
      if (!atkDown || !canAct || this.swimming) {
        // released: a tap fires the next combo move; a held charge unleashes it
        if (this.charge >= 1) this.startMove('whirl', aimDir);
        else if (this.charge > 0.3) this.startMove('heavy', aimDir);
        else if (!this.attack) this.nextCombo(aimDir);
        if (this.charge > 0.3) {
          this.comboIdx = 0;
          this.trail.color.setRGB(5, 2, 0.5);
        }
        this.press = -1;
        this.charge = 0;
        this.chargeFull = false;
      } else if (this.press > CHARGE_START) {
        const before = this.charge;
        this.charge = Math.min(1, (this.press - CHARGE_START) / (CHARGE_FULL - CHARGE_START));
        if (Math.floor(this.charge * 6) > Math.floor(before * 6)) sfx.charge(this.charge);
        if (this.charge >= 1 && !this.chargeFull) {
          this.chargeFull = true;
          sfx.upgrade();
          rumble(0, 0.5, 80);
          flashLight(this.tipW, FIRE[1], 10, 0.4);
          fx.burst(this.tipW, FIRE[0], 20, 4, 0.12, -1);
        }
      }
    }

    // --- Abilities ---
    if (fight && !busy && this.blockK === 0) {
      if ((input.pressed('Digit1') || input.pressed('KeyR')) && this.cooldowns[0] <= 0) {
        this.cooldowns[0] = ABILITIES[0].cd * this.cdMult;
        this.startMove('cast', aimDir);
      } else if ((input.pressed('Digit2') || input.pressed('KeyX')) && this.cooldowns[1] <= 0 && this.grounded) {
        this.cooldowns[1] = ABILITIES[1].cd * this.cdMult;
        const t = this.softTarget(aimDir, 13, 0.9);
        const dest = t ? t.position.clone() : this.position.clone().addScaledVector(aimDir, 7);
        const flat = dest.clone().sub(this.position).setY(0);
        if (flat.length() > 0.1) this.yaw = Math.atan2(flat.x, flat.z);
        this.leap = { t: 0, landed: -1, target: dest };
        this.vy = 12;
        this.grounded = false;
        this.vel.copy(flat.divideScalar(0.86));
        sfx.swoosh(0.5);
        fx.dust(this.position, 12);
      } else if ((input.pressed('Digit3') || input.pressed('KeyV')) && this.cooldowns[2] <= 0) {
        this.cooldowns[2] = ABILITIES[2].cd * this.cdMult;
        this.startMove('nova', aimDir);
      }
    }

    // --- Horizontal movement ---
    const runKey = input.sprintHeld(); // hold or toggle (pause menu)
    this.sprinting =
      !riding &&
      !this.swimming &&
      !this.mantle &&
      runKey &&
      wish.lengthSq() > 0 &&
      !this.attack &&
      !this.roll &&
      !this.leap &&
      this.grounded &&
      this.blockK === 0 &&
      this.press < 0;
    const slowK = this.slowT > 0 ? 0.45 : 1;
    let speed = (this.sprinting ? RUN : WALK) * slowK;
    if (this.blockK > 0) speed = WALK * 0.45;
    if (this.press >= 0 && this.charge > 0) speed = WALK * 0.35;
    if (this.drink) speed = WALK * 0.3;
    // a hard landing takes a beat to recover from
    if (this.landT > 0.3) speed *= 1 - (this.landT - 0.3) * 0.6;
    let targetVel = wish.clone().multiplyScalar(speed * (this.sprinting ? 1 : moveMag));
    // ease into a run and ease out of it, rather than snapping to speed
    const curSpeed = Math.hypot(this.vel.x, this.vel.z);
    let accel = this.grounded ? (speed > curSpeed + 0.5 ? (this.sprinting ? 6.5 : 9) : 11) : 3;
    // quick turn-around: reversing at speed plants a foot and pivots instead of drawing a wide arc
    this.pivotT = Math.max(0, this.pivotT - dt);
    if (
      fight &&
      this.grounded &&
      !busy &&
      this.blockK === 0 &&
      curSpeed > 4.5 &&
      wish.lengthSq() > 0 &&
      this.pivotT <= 0 &&
      (wish.x * this.vel.x + wish.z * this.vel.z) / curSpeed < -0.55
    ) {
      this.pivotT = 0.26;
      this.vel.multiplyScalar(0.25);
      this.yaw = Math.atan2(wish.x, wish.z);
      _step.set(this.position.x, this.position.y + 0.02, this.position.z);
      fx.dust(_step, curSpeed > 7 ? 5 : 3);
      emitStep(_step, 0.8, 'player');
    }

    this.spinOff = 0;
    if (this.attack) {
      const a = this.attack,
        mv = MOVES[a.move];
      a.t += dt;
      const u = a.t / mv.dur;
      const facing = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const [l0, l1] = mv.lungeAt ?? [0.2, 0.5];
      targetVel = facing
        .multiplyScalar(u > l0 && u < l1 ? mv.lunge : 0)
        .add(wish.clone().multiplyScalar(a.move === 'whirl' ? 3 : 0.6));
      accel = 18;
      if (mv.spin && mv.spinAt) {
        const k = clamp((u - mv.spinAt[0]) / (mv.spinAt[1] - mv.spinAt[0]), 0, 1);
        this.spinOff = mv.spin * (a.move === 'whirl' ? k : k * k * (3 - 2 * k));
      }
      if (!a.whoosh && u > (mv.hits[0] ?? 0.4) - 0.15) {
        a.whoosh = true;
        sfx.swoosh(mv.heavy ? 0.7 : 1 + (this.comboIdx % 3) * 0.1);
      }
      if (a.move === 'whirl' && Math.floor(a.t * 7) !== Math.floor((a.t - dt) * 7)) sfx.swoosh(0.8 + rng() * 0.3);
      // blade connects
      while (a.hit < mv.hits.length && u >= mv.hits[a.hit]) {
        a.hit++;
        const hits = playerStrike(this.position, this.yaw + this.spinOff, mv, this.mult);
        if (hits) {
          sfx.hit(mv.heavy);
          this.comboHits += hits;
          this.comboT = 2.2;
        }
        if (mv.heavy) {
          const at = this.position
            .clone()
            .add(new THREE.Vector3(Math.sin(this.yaw) * 2.2, 0, Math.cos(this.yaw) * 2.2));
          fx.dust(at, 12);
          shockwave(at, a.move === 'heavy' ? 6 : 4, a.move === 'heavy' ? FIRE[1].clone() : undefined);
          if (a.move === 'heavy') {
            fx.explosion(at, 2.2);
            sfx.boom();
            playerStrike(
              this.position,
              this.yaw,
              { damage: 18, reach: 4.6, arc: Math.PI, knock: 12, heavy: true },
              this.mult,
            );
          }
        }
      }
      // spells
      if (a.move === 'cast' && a.hit === 0 && u >= 0.46) {
        a.hit = 1;
        const hand = new THREE.Vector3();
        this.model.rig.handL.getWorldPosition(hand);
        const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        const target = this.softTarget(dir, 28, 0.6);
        const aim = target
          ? target.position
              .clone()
              .add(new THREE.Vector3(0, target.height * 0.5, 0))
              .sub(hand)
              .normalize()
          : dir.clone().setY(0.02).normalize();
        spawnProjectile({
          kind: 'bolt',
          owner: 'player',
          from: hand,
          vel: aim.clone().multiplyScalar(26),
          damage: Math.round(26 * this.mult),
          splash: 2.4,
          size: 0.32,
          homing: target,
          life: 2.5,
        });
        // level 4: twin side bolts that curve in on nearby foes
        if (progress.level >= 4)
          for (const a of [-0.28, 0.28]) {
            const side = this.softTarget(
              aim
                .clone()
                .applyAxisAngle(new THREE.Vector3(0, 1, 0), a * 2)
                .setY(0)
                .normalize(),
              22,
              0.7,
            );
            spawnProjectile({
              kind: 'bolt',
              owner: 'player',
              from: hand,
              vel: aim
                .clone()
                .applyAxisAngle(new THREE.Vector3(0, 1, 0), a)
                .multiplyScalar(24),
              damage: Math.round(16 * this.mult),
              splash: 1.8,
              size: 0.24,
              homing: side ?? target,
              life: 2.2,
            });
          }
        flashLight(hand, FIRE[1], 8, 0.2);
      }
      if (a.move === 'cast' && u < 0.46 && rng() < 0.4)
        fx.fire(this.model.rig.handL.getWorldPosition(new THREE.Vector3()), 1, 0.05, 0.1);
      if (a.move === 'nova' && a.hit === 0 && u >= 0.5) {
        a.hit = 1;
        this.flameNova();
      }
      if (a.move === 'nova' && u < 0.5) {
        const h = this.model.rig.handR.getWorldPosition(new THREE.Vector3());
        fx.fire(h, 2, 0.1, 0.14);
        fx.fire(this.model.rig.handL.getWorldPosition(new THREE.Vector3()), 2, 0.1, 0.14);
      }
      // chain into the next combo move as soon as the swing allows it
      if (
        (a.queued && u >= mv.chain && COMBO.includes(a.move as MoveName)) ||
        (a.queued && a.move === 'dash' && u >= mv.chain)
      ) {
        this.nextCombo(wish.lengthSq() ? wish : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)));
      } else if (a.t >= mv.dur) {
        if (this.plunge) {
          /* wait for landing */ a.t = mv.dur * 0.5;
        } else {
          this.attack = null;
          this.comboReset = 0.7;
          this.trail.color.copy(
            this.swordName === 'Emberblade' ? new THREE.Color(4, 1.7, 0.5) : new THREE.Color(0.7, 1.1, 2.0),
          );
        }
      }
    } else if (this.roll) {
      this.roll.t += dt / 0.55;
      targetVel = this.roll.dir.clone().multiplyScalar(11 * (1 - this.roll.t * this.roll.t * 0.5));
      accel = 30;
      if (this.roll.t >= 1) {
        this.roll = null;
        fx.dust(this.position, 5);
      }
    } else if (this.leap) {
      targetVel = this.vel.clone();
      accel = 0;
    } else if (this.swimming) {
      // breaststroke: a surge with each pull and kick, gliding in between; Shift strokes faster (nothing drains)
      const fast = runKey && moveMag > 0.1;
      const moving = moveMag > 0.1 && canAct;
      this.strokeMove = lerp(this.strokeMove, moving ? 1 : 0, damp(moving ? 4 : 2.5, dt));
      const before = this.stroke;
      this.stroke = (this.stroke + dt * (moving ? (fast ? 1 / 0.85 : 1 / 1.3) : 0.5)) % 1;
      const crossed = (at: number) =>
        (before < at && this.stroke >= at) || (this.stroke < before && (before < at || this.stroke >= at));
      const surge = swimSurge(this.stroke);
      targetVel = wish.clone().multiplyScalar((fast ? SWIM_FAST : SWIM) * moveMag * lerp(1, surge, this.strokeMove));
      accel = moving ? 3.2 : 1.4; // water drag: no sudden starts or stops
      if (crossed(0.66)) this.strokeFx(moving ? (fast ? 1 : 0.75) : 0.3, true);
      else if (crossed(0.08) && moving) this.strokeFx(fast ? 0.6 : 0.4, false);
      // a wake trailing off the shoulders while moving
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if ((this.wakeT -= dt) <= 0 && sp > 0.8) {
        this.wakeT = 0.16;
        const yawV = Math.atan2(this.vel.x, this.vel.z);
        waterRing(
          this.position.x + Math.sin(yawV) * 0.55,
          this.position.z + Math.cos(yawV) * 0.55,
          0.3,
          0.9 + sp * 0.12,
          0.8,
          yawV,
          0.5,
        );
      }
    }

    // facing: toward input while moving; while blocking or charging, square up to the camera / target
    if (!this.attack && !this.roll && !this.leap && act) {
      if (this.drink) {
        if (wish.lengthSq() > 0) this.yaw += angleDelta(this.yaw, Math.atan2(wish.x, wish.z)) * damp(5, dt);
      } else if (this.blockK > 0 || this.charge > 0) {
        const t = this.softTarget(fwd, 8, 1.2);
        const f = t ? t.position.clone().sub(this.position).setY(0) : fwd;
        this.yaw += angleDelta(this.yaw, Math.atan2(f.x, f.z)) * damp(10, dt);
      } else if (wish.lengthSq() > 0) {
        this.yaw += angleDelta(this.yaw, Math.atan2(wish.x, wish.z)) * damp(this.swimming ? 5 : 14, dt);
      }
    }

    if (this.hurtT > 0.6 && !this.swimming) accel = 2;
    if (riding) accel = rideSteer(dt, wish, runKey, this);
    if (accel > 0) {
      this.vel.x = lerp(this.vel.x, targetVel.x, damp(accel, dt));
      this.vel.z = lerp(this.vel.z, targetVel.z, damp(accel, dt));
    }

    // --- Mantle: run, jump or swim into a waist-to-head-high ledge and haul yourself up onto it ---
    if (
      !this.mantle &&
      canAct &&
      !riding &&
      !this.attack &&
      !this.roll &&
      !this.leap &&
      !this.drink &&
      this.press < 0 &&
      this.blockK === 0 &&
      this.hurtT < 0.5 &&
      wish.lengthSq() > 0
    ) {
      const facingOk = Math.cos(angleDelta(this.yaw, Math.atan2(wish.x, wish.z))) > 0.5;
      const mode = this.swimming ? 'swim' : this.grounded ? 'ground' : 'air';
      // on foot, lean on it for a moment first, so brushing past a crate doesn't vault you onto it
      const plan =
        facingOk && (mode !== 'air' || this.vy < 7) ? findMantle(this.position, wish, mode, this.collider) : null;
      this.pushT = plan && mode === 'ground' ? this.pushT + dt : 0;
      if (plan && (mode !== 'ground' || this.pushT > 0.12 || Math.hypot(this.vel.x, this.vel.z) > 6.5))
        this.startMantle(plan);
    } else this.pushT = 0;

    if (this.mantle) {
      this.updateMantle(dt);
    } else {
      // --- Jump & gravity ---
      if (
        act &&
        !this.swimming &&
        input.pressed('Space') &&
        this.grounded &&
        !this.attack &&
        !this.roll &&
        !this.leap
      ) {
        this.vy = JUMP;
        this.grounded = false;
        sfx.jump();
        fx.dust(this.position, 6);
      }
      if (this.swimming) {
        // float: a damped spring to the surface (a dive in plunges deep, then bobs back up), a gentle swell
        const bob = Math.sin(performance.now() * 0.0021) * 0.035;
        this.vy += ((MARSH_WATER - FLOAT + bob - this.position.y) * 26 - this.vy * 9) * dt;
      } else this.vy -= GRAVITY * dt;

      // --- Collide & move ---
      const desired = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt };
      // mounted: a gentler slope limit, and the horse shoulders through people rather than snagging on them
      const ctl = riding ? rideController : charController;
      if (this.swimming) ctl.disableSnapToGround(); // the controller is shared: restored right after
      ctl.computeColliderMovement(
        this.collider,
        desired,
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        riding ? isScenery : undefined,
      );
      if (this.swimming) ctl.enableSnapToGround(0.5);
      const mv = ctl.computedMovement();
      const wasGrounded = this.grounded;
      this.grounded = ctl.computedGrounded() && !this.swimming;
      if (this.swimming) this.airTop = this.position.y; // no landing thump when you wade out
      if (!this.grounded) this.airTop = wasGrounded ? this.position.y : Math.max(this.airTop, this.position.y);
      if (this.grounded && this.vy < 0) {
        if (!wasGrounded && !riding) {
          // landing squash and dust, scaled by the height of the fall
          const fall = this.airTop - this.position.y;
          if (fall > 0.35 && !this.plunge) {
            const k = clamp(fall / 3.5, 0.2, 1);
            this.landT = Math.max(this.landT, k);
            if (k > 0.5) rumble(0.5 * k, 0.1, 120);
            _step.set(this.position.x, this.position.y + 0.03, this.position.z);
            fx.dust(_step, Math.round(2 + k * 9));
            emitStep(_step, 0.5 + k * 0.6, 'player');
            if (k > 0.6) feel.addShake(0.1 * k);
          }
        }
        this.vy = -1;
      }
      this.landT = Math.max(0, this.landT - dt * 1.9);
      const t = this.body.translation();
      const next = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z };
      if (next.y < heightAt(next.x, next.z) - 2) next.y = heightAt(next.x, next.z) + HALF_H + RADIUS; // safety net
      this.body.setNextKinematicTranslation(next);
      this.position.set(next.x, next.y - HALF_H - RADIUS, next.z);
    }

    // plunge attack lands
    if (this.plunge && this.grounded) {
      this.plunge = false;
      this.attack = { move: 'overhead', t: MOVES.overhead.dur * 0.53, hit: 1, queued: false, whoosh: true, spin0: 0 };
      this.groundSlam(3.8, 22, false);
    }
    // leap slam
    if (this.leap) {
      const L = this.leap;
      L.t += dt;
      if (L.landed < 0 && this.grounded && L.t > 0.25) {
        L.landed = L.t;
        this.vel.set(0, 0, 0);
        this.groundSlam(progress.level >= 10 ? 7 : 5.5, progress.level >= 10 ? 46 : 34, true);
      }
      if (L.landed >= 0 && L.t - L.landed > 0.42) this.leap = null;
    }

    const hspeed = Math.hypot(this.vel.x, this.vel.z);

    // --- Regen ---
    // slow out-of-combat recovery up to 60%: the flask does the rest
    if (this.alive && this.sinceDamage > 8 && this.hp < this.maxHp * 0.6)
      this.hp = Math.min(this.maxHp * 0.6, this.hp + 1.2 * mending() * dt);
    if (this.deadT !== null) this.deadT += dt;

    // --- Animate ---
    let action = null,
      weight = 0;
    if (this.attack) {
      const mv = MOVES[this.attack.move];
      const u = this.plunge ? 0.36 : this.attack.t / mv.dur;
      action = samplePose(SWINGS[mv.swing], u, IDLE_POSE);
      weight = u > 0.85 ? (1 - u) / 0.15 : 1;
      if (this.attack.move === 'whirl') weight = u > 0.9 ? (1 - u) / 0.1 : 1;
    } else if (this.leap) {
      const L = this.leap;
      const u = L.landed < 0 ? Math.min(0.7, (L.t / 0.86) * 0.7) : 0.8 + Math.min(1, (L.t - L.landed) / 0.42) * 0.2;
      action = samplePose(SWINGS.leap, u, IDLE_POSE);
      weight = u > 0.92 ? (1 - u) / 0.08 : 1;
    } else if (this.charge > 0) {
      action = samplePose(SWINGS.charge, 0, IDLE_POSE);
      weight = Math.min(1, this.charge * 3);
    } else if (this.drink) {
      const u = Math.min(1, this.drink.t / 1.05);
      action = samplePose(SWINGS.drink, u, IDLE_POSE);
      weight = 1;
    }
    if (this.mantle) {
      const u = Math.min(1, this.mantle.t / this.mantle.dur);
      action = samplePose(SWINGS.mantle, u, IDLE_POSE);
      weight = u > 0.85 ? 0.4 + (0.6 * (1 - u)) / 0.15 : 1;
    }
    if (ride.k > 0 && !this.roll && this.alive) {
      action = riderAction();
      weight = ride.k;
    }
    // guard up while there's a fight about (and a few seconds after); at ease in town
    const fighting =
      !!(this.attack || this.leap || this.charge > 0 || this.blockK > 0 || lock.target) ||
      game.enemies.some((e) => e.engaged && e.position.distanceToSquared(this.position) < 22 * 22);
    this.combatT = fighting && !this.swimming ? 0 : this.swimming ? Math.max(this.combatT, 4) + dt : this.combatT + dt;
    const idle = this.alive && !busy && !this.held && this.grounded && hspeed < 0.3 && !riding && game.mode === 'play';
    this.updateLook(dt, riding);
    const lowHp = this.alive ? clamp((0.25 - this.hp / this.maxHp) / 0.15, 0, 1) : 0;
    this.syncModel(); // place the root first so foot-plant events read this frame's position
    this.swimK = lerp(this.swimK, this.swimming ? 1 : 0, damp(this.swimming ? 5 : 7, dt));
    if (this.swimK < 0.02) this.swimK = 0;
    // the blade goes on the back for the swim, and back to hand once out of the water
    if (this.swimming) this.model.stowSword(true);
    else if (this.swimK < 0.35) this.model.stowSword(false);
    const mantleU = this.mantle ? this.mantle.t / this.mantle.dur : -1;
    this.model.update(dt, {
      speed: this.roll || this.swimK > 0.3 || this.mantle ? 0 : hspeed,
      grounded: (this.grounded || !!this.attack) && this.swimK < 0.3 && (mantleU < 0 || mantleU > 0.8),
      action,
      actionWeight: weight,
      roll: this.roll ? this.roll.t : undefined,
      hurt: this.hurtT,
      hurtDir: this.hurtDir,
      dead: this.deadT !== null ? this.deadT : undefined,
      combat: this.combatT < 4,
      block: this.blockK,
      seated: ride.k,
      look: this.held ? undefined : this.lookYaw,
      lookPitch: this.held ? 0 : this.lookPitch,
      land: Math.max(Math.min(1, this.landT * 1.3), this.pivotT > 0 ? 0.45 * (this.pivotT / 0.26) : 0),
      limp: riding ? 0 : lowHp,
      fidget: idle && this.combatT > 4,
      sprint: this.sprinting ? 1 : 0,
      swim: this.swimK,
      stroke: this.stroke,
      swimMove: this.strokeMove,
      sit: this.restSit,
      sitY: 0.12, // ---- rest: sitting by the fire
    });
    this.syncModel();

    // --- Sword trail, charge glow ---
    if (this.model.sword) {
      this.model.root.updateMatrixWorld(true);
      this.model.bladeTip.getWorldPosition(this.tipW);
      this.model.bladeBase.getWorldPosition(this.baseW);
      let active = false;
      let fire = false;
      if (this.attack) {
        const mv = MOVES[this.attack.move];
        const u = this.attack.t / mv.dur;
        active = u > mv.trail[0] && u < mv.trail[1];
        fire = !!mv.fire && active;
      }
      if (this.leap) active = this.leap.t > 0.45;
      this.trail.update(dt, this.baseW, this.tipW, active);
      const glow = this.charge > 0 ? this.charge : fire ? 0.8 : this.blessT > 0 ? 0.35 : 0;
      this.bladeGlow(glow);
      if (this.charge > 0.05) {
        const p = this.baseW.clone().lerp(this.tipW, rng());
        if (rng() < 0.5) fx.fire(p, this.charge >= 1 ? 2 : 1, 0.04, 0.05 + this.charge * 0.06);
      }
      if (fire) fx.fire(this.baseW.clone().lerp(this.tipW, rng()), 1, 0.04, 0.1);
    }
    grade.uniforms.uHurt.value = Math.max(this.alive ? 0 : 0.6, grade.uniforms.uHurt.value - dt * 1.8);
    this.gear.update(dt, this.gearState(), game.mode === 'start');
  }

  /** Into deep water and out again. Entering drops whatever the hands were doing; a fall in throws up a splash. */
  private updateSwimState(riding: boolean) {
    const p = this.position;
    if (riding || !this.alive || this.mantle) {
      if (this.swimming && (riding || this.mantle)) this.swimming = false;
      return;
    }
    const depth = waterDepthAt(p.x, p.z);
    if (!this.swimming && depth > SWIM_IN && p.y < MARSH_WATER - FLOAT + 0.25) {
      this.swimming = true;
      this.attack = this.roll = this.leap = this.drink = null;
      this.plunge = false;
      this.press = -1;
      this.charge = 0;
      this.chargeFull = false;
      this.blockK = 0;
      this.landT = 0;
      this.stroke = 0.85;
      // a jump or fall in: a plunge and a splash, deeper and louder the harder you hit the water
      const hit = clamp(-this.vy / 12, 0, 1);
      _step.set(p.x, MARSH_WATER + 0.05, p.z);
      for (let i = 0; i < 6 + hit * 18; i++) fx.splash(_step);
      for (let i = 0; i < 2 + hit * 12; i++) fx.water(_step);
      waterRing(p.x, p.z, 0.3, 1.6 + hit * 1.4, 1.6);
      if (hit > 0.3) waterRing(p.x, p.z, 0.2, 2.6 + hit, 2.2);
      if (hit > 0.15) sfx.plunge(hit);
      else sfx.wade(1.2, 0.6);
      if (hit > 0.5) rumble(0.3 * hit, 0.15, 120);
    } else if (this.swimming && (depth < SWIM_OUT || p.y > MARSH_WATER - 0.4)) {
      this.swimming = false;
      this.vy = Math.min(this.vy, 0);
    }
  }

  /** One stroke's splash: rings and droplets at the hands (pull) or a ring and churn off the kick. */
  private strokeFx(k: number, kick: boolean) {
    const p = this.position,
      s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    if (kick) {
      waterRing(p.x - s * 0.5, p.z - c * 0.5, 0.2, 0.9 + k * 0.7, 1.4);
      _step.set(p.x - s * 0.7, MARSH_WATER + 0.03, p.z - c * 0.7);
      for (let i = 0; i < 2 + k * 5; i++) fx.splash(_step);
      sfx.swimStroke(true, k);
    } else {
      for (const side of [-0.35, 0.35]) {
        const x = p.x + s * 0.75 + c * side,
          z = p.z + c * 0.75 - s * side;
        waterRing(x, z, 0.08, 0.55 + k * 0.3, 1.1);
        _step.set(x, MARSH_WATER + 0.03, z);
        for (let i = 0; i < 1 + k * 3; i++) fx.splash(_step);
      }
      sfx.swimStroke(false, Math.min(1, k * 1.6));
    }
  }

  private startMantle(plan: MantlePlan) {
    this.mantle = { ...plan, t: 0, from: this.position.clone(), planted: false };
    this.yaw = Math.atan2(plan.dir.x, plan.dir.z);
    this.attack = this.roll = this.leap = this.drink = null;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.pushT = 0;
    this.swimming = false;
    sfx.mantle();
    if (plan.fromWater) {
      _step.set(this.position.x, MARSH_WATER + 0.05, this.position.z);
      for (let i = 0; i < 10; i++) fx.splash(_step);
      waterRing(this.position.x, this.position.z, 0.3, 1.8, 1.6);
      sfx.wade(1.1, 0.8);
    }
  }

  /** The haul up: a scripted path (kinematic, the end spot was checked for room), then control comes back. */
  private updateMantle(dt: number) {
    const M = this.mantle!;
    M.t += dt;
    const u = Math.min(1, M.t / M.dur);
    mantlePath(M.from, M.to, u, this.position);
    // the hands land on the edge
    if (!M.planted && u > 0.22) {
      M.planted = true;
      _step.copy(M.to).addScaledVector(M.dir, -0.25);
      sfx.ledgeGrab(surfaceAt(_step.x, _step.z));
      fx.dust(_step, 3);
      rumble(0.15, 0.25, 60);
    }
    this.grounded = false;
    this.vy = 0;
    this.airTop = this.position.y;
    this.body.setNextKinematicTranslation({
      x: this.position.x,
      y: this.position.y + HALF_H + RADIUS,
      z: this.position.z,
    });
    if (u >= 1) {
      // feet on top: a step to finish, and a little carry forward into whatever comes next
      this.mantle = null;
      this.grounded = true;
      this.vy = -1;
      this.landT = Math.max(this.landT, 0.32);
      this.vel.copy(M.dir).multiplyScalar(2.2);
      _step.set(this.position.x, this.position.y + 0.03, this.position.z);
      emitStep(_step, 0.7, 'player');
    }
  }

  /** Landing impact for leap and plunge attacks. */
  private groundSlam(radius: number, damage: number, fire: boolean) {
    const at = this.position.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 1.2, 0, Math.cos(this.yaw) * 1.2));
    shockwave(at, radius * 1.3, fire ? FIRE[1].clone() : undefined);
    fx.debris(at, new THREE.Color(0x6a5a48), 18, 8, 0.25);
    fx.dust(at, 18);
    if (fire) {
      fx.explosion(at, radius * 0.6);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        fx.fire(
          at.clone().add(new THREE.Vector3(Math.cos(a) * radius * 0.7, 0.2, Math.sin(a) * radius * 0.7)),
          4,
          0.3,
          0.3,
        );
      }
    }
    feel.addShake(fire ? 0.8 : 0.5);
    sfx.slam();
    const hits = playerStrike(
      this.position,
      this.yaw,
      { damage, reach: radius, arc: Math.PI, knock: 13, heavy: true },
      this.mult,
    );
    if (hits) {
      this.comboHits += hits;
      this.comboT = 2.2;
    }
  }

  /** Flame nova: a ring of fire bursts outward. */
  private flameNova() {
    const c = this.position.clone().add(new THREE.Vector3(0, 0.6, 0));
    flashLight(c, FIRE[1], 16, 0.5);
    sfx.boom();
    feel.addShake(0.7);
    shockwave(this.position, 9, FIRE[1].clone());
    shockwave(this.position, 6, FIRE[0].clone());
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + range(-0.05, 0.05);
      const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      fx.fire(c.clone().addScaledVector(d, 1.2), 1, 0.15, 0.25);
      fx.burst(c.clone().addScaledVector(d, 1), FIRE[i % 3], 1, 9, 0.16, -2);
    }
    fx.explosion(c, 3.2);
    // level 7: a wider, hotter nova
    const big = progress.level >= 7;
    if (big) {
      shockwave(this.position, 12, FIRE[0].clone());
      fx.explosion(c, 4.2);
    }
    const hits = playerStrike(
      this.position,
      this.yaw,
      { damage: big ? 40 : 30, reach: big ? 8.5 : 6.5, arc: Math.PI, knock: 16, heavy: true },
      this.mult,
    );
    if (hits) {
      this.comboHits += hits;
      this.comboT = 2.2;
    }
  }

  /**
   * Where the knight's eyes go: whoever is talking to them, a foe nearby, a villager close by,
   * something to pick up or use; otherwise roughly where the camera is looking. Angles are clamped
   * so the head never turns further than a neck can.
   */
  private updateLook(dt: number, riding: boolean) {
    const p = this.position;
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.25;
      this.lookAt = null;
      let best = Infinity;
      const consider = (q: THREE.Vector3, maxD: number, bias: number, h: number) => {
        const dx = q.x - p.x,
          dz = q.z - p.z,
          d2 = dx * dx + dz * dz;
        if (d2 > maxD * maxD || d2 < 0.04) return;
        const rel = Math.abs(angleDelta(this.yaw, Math.atan2(dx, dz)));
        if (rel > 2.0) return; // behind: don't crane round
        const score = Math.sqrt(d2) * (1 + rel * 0.5) + bias;
        if (score < best) {
          best = score;
          this.lookAt = q;
          this.lookH = h;
        }
      };
      const talking = game.npcs.find((n) => n.talking);
      if (talking) {
        this.lookAt = talking.position;
        this.lookH = 1.55 * talking.model.scale;
        best = -Infinity;
      } else {
        const lt = lock.target;
        if (lt) {
          this.lookAt = lt.position;
          this.lookH = lt.height * 0.75;
          best = -Infinity;
        } else {
          for (const e of game.enemies) if (e.engaged) consider(e.position, 14, -4, e.height * 0.75);
          if (!riding) {
            for (const n of game.npcs) consider(n.position, 5.5, 1, 1.55 * n.model.scale);
            for (const it of interactables) if (it.enabled) consider(it.pos, 3.2, 1.5, 0.4);
          }
        }
      }
    }
    let yawT = 0,
      pitchT = 0;
    if (this.lookAt && this.alive) {
      const q = this.lookAt;
      const dx = q.x - p.x,
        dz = q.z - p.z,
        flat = Math.hypot(dx, dz);
      yawT = angleDelta(this.yaw, Math.atan2(dx, dz));
      pitchT = -Math.atan2(q.y + this.lookH - (p.y + 1.62), Math.max(flat, 0.5));
      if (Math.abs(yawT) > 2.1) yawT = pitchT = 0;
    } else if (this.alive && !this.attack && !this.roll) {
      // nothing in particular: glance where the camera looks (only when it's roughly ahead)
      const rel = angleDelta(this.yaw, game.camYaw);
      if (Math.abs(rel) < 1.9) yawT = rel * 0.7;
    }
    const k = riding ? 0.6 : 1;
    this.lookYaw = lerp(this.lookYaw, clamp(yawT, -1.15, 1.15) * k, damp(6, dt));
    this.lookPitch = lerp(this.lookPitch, clamp(pitchT, -0.45, 0.4), damp(5, dt));
  }

  private syncModel() {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw + this.spinOff;
  }
}
