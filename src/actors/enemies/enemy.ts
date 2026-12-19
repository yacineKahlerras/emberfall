// The Enemy class: every field an enemy carries, its constructor, and the small methods other code calls.
// The big behaviours live in their own files (ai/, damage.ts, death.ts, animate.ts, camp/...) as plain
// functions that take the enemy.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { RAPIER, world } from '../../core/physics';
import { pick, range, rng } from '../../core/math';
import { damageNumber } from '../../game/fx';
import type { HitInfo, Hittable } from '../../game/state';
import { heightAt } from '../../world/layout';
import { bark, mayBark, type Snore } from '../../game/schedule';
import type { Humanoid, Pose } from '../humanoid';
import type { WolfModel, SpiderModel } from '../beasts';
import { FIRE, VENOM, FROST, ARCANE } from '../../game/fx';
import { ENEMY_STATS, type EnemyStats } from './stats';
import type { EnemyAttack, EnemyState, Kind, SpawnOpts } from './types';
import { WAKE_LINES } from './camp/lines';
import { CAMP_KINDS, type Camp, type CampActivity, type CampSeat } from './camp/types';
import { buildEnemyModel } from './body';
import { buildHealthBar } from './health-bar';
import { takeHit } from './damage';
import { updateEnemy } from './ai/update';
import { syncModelToBody } from './movement';

export class Enemy implements Hittable {
  def: EnemyStats;
  hp: number;
  maxHp: number;
  elite = false;
  dmgMult = 1;
  summoned = false; // raised mid-fight: gone for good once killed
  position: THREE.Vector3;
  home: THREE.Vector3;
  radius: number;
  height: number;
  yaw = rng() * Math.PI * 2;
  state: EnemyState = 'idle';
  humanoid: Humanoid | null = null;

  // ---- Internal state. Public only so the feature files (ai/, damage.ts, camp/...) can use it. ----
  /** internal: walks this loop of waypoints when idle */
  patrolRoute: THREE.Vector3[] | null = null;
  patrolIndex = 0;
  spawnPosition = new THREE.Vector3();
  isBuried = false; // ghouls wait under the graves
  /** internal: a shrine asked the fallen to come back (see respawn.ts) */
  isResetPending = false;
  modelScale = 1;
  timeInState = 0;
  isGrounded = false;
  hasHitLanded = false;
  isEnraged = false;
  targetMark: THREE.Vector3 | null = null;
  targetMarks: THREE.Vector3[] = [];
  distanceToPlayer = 99;
  isSentry = false; // archers on walls: turn and shoot, never walk
  beast: WolfModel | SpiderModel | null = null;
  verticalSpeed = 0;
  knockback = new THREE.Vector3();
  wanderTarget: THREE.Vector3 | null = null;
  wanderTimer = range(1, 4);
  currentAttack: EnemyAttack | null = null;
  attackCooldowns = new Map<string, number>();
  nextAttackDelay = range(0.3, 1);
  hopTimer = 0;
  hitFlashTimer = 0;
  hurtAmount = 0;
  timeDead = 0;
  staggerDuration = 0;
  isRiposteOpen = false; // parried: the next blow lands as a riposte
  sightCheckTimer = 0;
  canSeePlayer = false;
  timeUnseen = 0;
  lastSeenPlayerAt = new THREE.Vector3();
  strafeDirection = rng() < 0.5 ? 1 : -1;
  strafeTimer = 0;
  isIntroDone = false;
  physicsBody: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  root = new THREE.Group();
  slimeParts: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; core: THREE.Mesh; color: THREE.Color } | null = null;
  healthBar!: THREE.Group;
  healthBarFill!: THREE.Mesh;
  currentSpeed = 0;
  dizzyStars: THREE.Group | null = null;
  hasGlinted = false;
  // hit recoil: a damped spring that squashes the body and leans it away from the blow
  recoilSquash = 0;
  recoilVelocity = 0;
  recoilLeanX = 0;
  recoilLeanZ = 0;
  healthBarChip!: THREE.Mesh;
  chipFraction = 1;
  chipDrainDelay = 0;
  healthBarPop = 0;
  isDissolving = false;
  // --- camp life (idle bandits round a fire) ---
  camp: Camp | null | undefined = undefined; // undefined: not looked for yet
  campActivity: CampActivity | null = null;
  campActivityTimer = 0;
  campSeat: CampSeat | null = null;
  isCampGuard = false;
  sitAmount = 0;
  rouseLevel = 0;
  seatVisualOffset = new THREE.Vector3();
  snore: Snore | null = null;
  deathYaw = 0;
  riseProgress = 1;
  talkTimer = 0;
  campPoseWeight = 0;
  lastCampPose: Pose | null = null;

  /** an idle bandit that can sit about a camp (not a road patrol, a sentry or a boss) */
  get isCampable() {
    return CAMP_KINDS.includes(this.kind) && !this.patrolRoute && !this.isSentry && !this.isBoss && !this.summoned;
  }

  constructor(
    public kind: Kind,
    x: number,
    z: number,
    opts: SpawnOpts = {},
  ) {
    this.def = ENEMY_STATS[kind];
    this.maxHp = this.hp = this.def.hp;
    this.radius = this.def.radius;
    this.height = this.def.height;
    this.position = new THREE.Vector3(x, opts.y ?? heightAt(x, z), z);
    this.home = this.position.clone();
    this.isSentry = !!opts.sentry;
    if (opts.dormant) this.state = 'dormant';
    if (opts.buried) {
      this.isBuried = true;
      this.state = 'dormant';
    }
    this.spawnPosition.copy(this.position);
    if (opts.patrol?.length) this.patrolRoute = opts.patrol.map((p) => p.clone());

    buildEnemyModel(this, kind);
    this.root.rotation.order = 'YXZ';
    this.humanoid?.mergeSkin(); // skin + metal in one draw call (render only)
    if (this.humanoid) this.root.add(this.humanoid.root);
    if (this.beast) {
      this.root.add(this.beast.root);
      this.modelScale = this.beast.scale;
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

    this.physicsBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        x,
        this.position.y + this.def.capsuleHalfHeight + this.def.radius,
        z,
      ),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(this.def.capsuleHalfHeight, this.def.radius),
      this.physicsBody,
    );

    buildHealthBar(this);
    syncModelToBody(this);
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

  /** Run this enemy's AI, movement and animation for one frame (see ai/update.ts). */
  update(dt: number) {
    updateEnemy(this, dt);
  }

  /** The sword (or an arrow, a spell...) hit this enemy (see damage.ts). */
  onHit(info: HitInfo) {
    takeHit(this, info);
  }

  awaken() {
    if (this.state !== 'dormant') return;
    // only bosses have a roar intro; a struck sleeper simply gets up and fights
    if (!this.def.boss) {
      if (this.isBuried) this.rise();
      else this.setState('alert');
      return;
    }
    this.humanoid?.setGlow(1);
    this.setState('intro');
  }

  /** Reel after a parry or a heavy blow: wide open. */
  stagger(duration: number, riposte = false) {
    if (!this.alive || this.state === 'dormant') return;
    if (this.isBoss) duration *= 0.5;
    this.staggerDuration = duration;
    this.isRiposteOpen = riposte;
    this.setState('stagger');
    this.currentAttack = null;
    this.humanoid?.flash(0, 0);
    damageNumber(this.position.clone().add(new THREE.Vector3(0, this.height + 0.4, 0)), 'Staggered', 'info');
  }

  markForReset() {
    if (this.state === 'dead' && this.def.respawn) this.isResetPending = true;
  }
  /** Scale the model up (elites, bounty targets). */
  grow(factor: number) {
    (this.humanoid?.root ?? this.beast?.root ?? this.root.children[0]).scale.multiplyScalar(factor);
    this.radius *= factor;
    this.height *= factor;
  }

  /** Already defeated in a saved game: gone without a trace or a reward. */
  vanish() {
    if (this.state === 'dead') return;
    this.setState('dead');
    this.timeDead = 999;
    this.hp = 0;
    this.root.visible = false;
    this.healthBar.visible = false;
    world.removeCollider(this.collider, false);
  }

  /** Ghouls: burst out of the ground and attack. */
  rise() {
    if (this.state !== 'dormant') return;
    this.riseProgress = 0;
    this.setState('rise');
    this.root.visible = true;
  }

  /** Roused at camp: blink awake, get up, then raise the alarm (see camp/life.ts). */
  wake(delay: number) {
    if (this.campActivity !== 'sleep') return;
    this.campActivity = 'wake';
    this.campActivityTimer = delay;
    if (this.humanoid && this.distanceToPlayer < 25 && mayBark(1)) bark(this.humanoid.head, pick(WAKE_LINES), 0.5, 2);
  }

  /** internal: switch AI state and restart the state timer */
  setState(state: EnemyState) {
    this.state = state;
    this.timeInState = 0;
  }
  /** internal: the boss's effect colours (fire, venom, frost or arcane) */
  bossPalette() {
    const kind = this.kind;
    return kind === 'golem' || kind === 'chief' ? FIRE : kind === 'treant' ? VENOM : kind === 'lich' ? FROST : ARCANE;
  }
  /** internal: where the enemy looks from */
  eyePosition() {
    return this.position.clone().add(new THREE.Vector3(0, this.height * 0.85, 0));
  }
}
