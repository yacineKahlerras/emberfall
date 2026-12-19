import * as THREE from 'three';
import { scene } from '../core/engine';
import { sfx } from '../core/audio';
import { range, rng } from '../core/math';
import { fx, feel } from './fx';
import { game } from './state';
import { heightAt } from '../world/layout';
import { addGold, addPotion } from './progress';
import { damageNumber } from './fx';
import { spawnProp } from './breakables';
import { strikeGrass } from '../world/reactive';

/**
 * Sword hits and loot: resolves a swing against everything in reach (hit-stop, shake, crits), and runs the
 * pickups that enemies drop (health orbs, gold coins, flask charges) as they bounce, home in and get collected.
 */

export interface StrikeDef {
  damage: number;
  reach: number;
  arc: number;
  knock: number;
  heavy: boolean;
}

/** Resolve one sword swing against everything nearby. Returns number of things hit. */
export function playerStrike(origin: THREE.Vector3, facing: number, def: StrikeDef, damageMultiplier: number) {
  const forward = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  let hits = 0,
    biggestDamage = 0,
    anyCrit = false,
    propsSmashed = 0;
  for (const target of game.targets) {
    if (!target.canBeHit()) continue;
    const isProp = (target as { prop?: boolean }).prop === true;
    const toTarget = new THREE.Vector3(target.position.x - origin.x, 0, target.position.z - origin.z);
    const distance = toTarget.length();
    if (distance - target.radius > def.reach) continue;
    if (Math.abs(target.position.y - origin.y) > 2.5 + target.height) continue;
    toTarget.normalize();
    const angle = Math.acos(THREE.MathUtils.clamp(forward.dot(toTarget), -1, 1));
    if (angle > def.arc && distance > target.radius + 0.8) continue;
    // crates, barrels and pots (breakables.ts): they burst, but they are not foes (no combo, no flesh hit sound)
    if (isProp) {
      target.onHit({ damage: 1, dir: toTarget, knock: def.knock, crit: false, heavy: def.heavy });
      propsSmashed++;
      continue;
    }
    const isCrit = rng() < 0.15;
    const hitDamage = Math.round(def.damage * damageMultiplier * (isCrit ? 1.8 : 1) * range(0.9, 1.1));
    target.onHit({ damage: hitDamage, dir: toTarget, knock: def.knock, crit: isCrit, heavy: def.heavy });
    hits++;
    biggestDamage = Math.max(biggestDamage, hitDamage);
    anyCrit ||= isCrit;
  }
  if (hits) {
    // hit-stop grows with the blow: chip hits barely hitch, crits and heavies bite
    feel.freeze(
      (def.heavy ? 0.11 : 0.055) +
        Math.min(0.04, biggestDamage / 900) +
        (anyCrit ? 0.04 : 0) +
        Math.min(0.03, (hits - 1) * 0.012),
    );
    feel.addShake((def.heavy ? 0.4 : 0.16) + (anyCrit ? 0.15 : 0));
    // the camera nudges along the swing, as if the blade pulled it
    feel.kick(forward, (def.heavy ? 0.16 : 0.07) + (anyCrit ? 0.06 : 0));
  } else if (propsSmashed) {
    feel.freeze(0.035);
    feel.addShake(0.1);
  }
  // the blade mows the grass it sweeps through
  strikeGrass(origin, facing, def.reach, def.arc);
  return hits;
}

// ---------- Pickups: health orbs, gold coins, flask charges ----------
type PickupKind = 'heal' | 'gold' | 'potion';
const pickups: {
  mesh: THREE.Object3D;
  velocity: THREE.Vector3;
  life: number;
  kind: PickupKind;
  value: number;
  age: number;
  magnetPull: number;
  bounces: number;
}[] = [];
const healOrbGeometry = new THREE.OctahedronGeometry(0.16, 0);
const healOrbMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 4, 1.6), toneMapped: false });
const coinGeometry = new THREE.CylinderGeometry(0.13, 0.13, 0.035, 14).rotateX(Math.PI / 2);
const coinMaterial = new THREE.MeshStandardMaterial({
  color: 0xffc83a,
  metalness: 0.9,
  roughness: 0.25,
  emissive: 0x7a4a00,
  emissiveIntensity: 0.6,
});
const flaskGlassMaterial = new THREE.MeshStandardMaterial({
  color: 0xff3a3a,
  emissive: 0xff1a1a,
  emissiveIntensity: 1.4,
  roughness: 0.15,
  transparent: true,
  opacity: 0.92,
});
const flaskCorkMaterial = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 });
/** A small red healing flask (also used in the hero's hand while drinking). */
export function flaskMesh(scale = 1) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 12, 10), flaskGlassMaterial);
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035 * scale, 0.045 * scale, 0.1 * scale, 8),
    flaskGlassMaterial,
  );
  neck.position.y = 0.12 * scale;
  const cork = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04 * scale, 0.035 * scale, 0.05 * scale, 8),
    flaskCorkMaterial,
  );
  cork.position.y = 0.19 * scale;
  group.add(body, neck, cork);
  return group;
}
export function dropPickup(pos: THREE.Vector3, kind: PickupKind = 'heal', value = 15, spread = 1) {
  const mesh =
    kind === 'heal'
      ? new THREE.Mesh(healOrbGeometry, healOrbMaterial)
      : kind === 'gold'
        ? new THREE.Mesh(coinGeometry, coinMaterial)
        : flaskMesh(1.4);
  mesh.position.copy(pos).add(new THREE.Vector3(0, 1, 0));
  scene.add(mesh);
  const angle = rng() * Math.PI * 2,
    speed = range(0.6, 2.2) * spread;
  pickups.push({
    mesh,
    velocity: new THREE.Vector3(
      Math.cos(angle) * speed,
      5 + (kind === 'gold' ? range(0, 2.5) : 0) + (spread - 1) * 1.5,
      Math.sin(angle) * speed,
    ),
    life: kind === 'heal' ? 20 : 90,
    kind,
    value,
    age: 0,
    magnetPull: 0,
    bounces: 0,
  });
}
/** Scatter a pile of coins worth `total` gold; `spread` > 1 flings them wider (elites, bosses). */
export function dropGold(pos: THREE.Vector3, total: number, spread = 1) {
  if (total <= 0) return;
  const coinCount = Math.min(spread > 1 ? 14 : 8, Math.max(1, Math.ceil(total / 5)));
  let goldLeft = total;
  for (let i = 0; i < coinCount; i++) {
    const coinValue = i === coinCount - 1 ? goldLeft : Math.max(1, Math.round(total / coinCount));
    goldLeft -= coinValue;
    if (coinValue > 0) dropPickup(pos, 'gold', coinValue, spread);
  }
}
let coinTally = 0,
  coinTallyTimer = 0,
  coinChain = 0,
  coinChainTimer = 0;
const _chestPos = new THREE.Vector3(),
  _scratch = new THREE.Vector3();
const GOLD_BURST = new THREE.Color(4, 2.8, 0.6),
  GOLD_SPARK = new THREE.Color(5, 3.6, 1.2),
  HEAL_BURST = new THREE.Color(1, 4, 1.6),
  FLASK_BURST = new THREE.Color(4, 0.6, 0.5);
type Pickup = (typeof pickups)[number];
type PlayerRef = typeof game.player;

/** Tick the coin tally (one combined "+N gold" number) and the pickup-chain timer. */
function updateCoinTally(dt: number, player: PlayerRef) {
  // coins picked up in a burst show one combined number
  if (coinTallyTimer > 0 && (coinTallyTimer -= dt) <= 0) {
    damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.2, 0)), `+${coinTally} gold`, 'gold');
    coinTally = 0;
  }
  if (coinChainTimer > 0 && (coinChainTimer -= dt) <= 0) coinChain = 0;
}

/** Magnet pull toward the player (or gravity), then land and bounce. Returns the resting height here. */
function moveAndBouncePickup(pickup: Pickup, distance: number, isGold: boolean, player: PlayerRef, dt: number) {
  const target = _chestPos;
  // let the loot land and settle a beat before it flies to you
  if (distance < (pickup.kind === 'heal' ? 5 : 7) && player.alive && pickup.age > (isGold ? 0.75 : 0.6)) {
    // magnet: accelerates the longer it pulls, curving in rather than snapping
    pickup.magnetPull = Math.min(1, pickup.magnetPull + dt * 2.2);
    _scratch
      .copy(target)
      .sub(pickup.mesh.position)
      .normalize()
      .multiplyScalar(6 + pickup.magnetPull * 18);
    pickup.velocity.lerp(_scratch, Math.min(1, dt * (6 + pickup.magnetPull * 14)));
  } else {
    pickup.magnetPull = 0;
    if (pickup.bounces >= 0) pickup.velocity.y -= 14 * dt;
  }
  pickup.mesh.position.addScaledVector(pickup.velocity, dt);
  const groundY = heightAt(pickup.mesh.position.x, pickup.mesh.position.z) + (isGold ? 0.16 : 0.35);
  if (pickup.mesh.position.y < groundY) {
    pickup.mesh.position.y = groundY;
    // bounce a couple of times, then rest
    if (pickup.velocity.y < -2.5 && pickup.bounces < 3) {
      pickup.velocity.y *= -0.42;
      pickup.velocity.x *= 0.6;
      pickup.velocity.z *= 0.6;
      pickup.bounces++;
    } else {
      pickup.velocity.set(0, 0, 0);
      pickup.bounces = -1;
    } // resting
  }
  return groundY;
}

/** Coins spin and twinkle; heal orbs and flasks turn slowly. */
function spinPickup(pickup: Pickup, isGold: boolean, player: PlayerRef, dt: number) {
  if (isGold) {
    // spin fast in the air, idle slowly on the ground
    pickup.mesh.rotation.y += dt * (pickup.velocity.lengthSq() > 1 ? 14 : 4);
    if (rng() < dt * 2.5)
      fx.twinkle(
        _scratch.copy(pickup.mesh.position).add(_chestPos.set(range(-0.1, 0.1), range(0.05, 0.2), range(-0.1, 0.1))),
        GOLD_SPARK,
      );
    // _chestPos was borrowed as scratch for the twinkle offset: put it back
    _chestPos.copy(player.position).y += 1;
  } else pickup.mesh.rotation.y += dt * 3;
}

/** The player touched it: heal, bank the gold, or take a flask charge. */
function collectPickup(pickup: Pickup, isGold: boolean, player: PlayerRef) {
  if (pickup.kind === 'heal') {
    player.heal(pickup.value);
    fx.burst(pickup.mesh.position, HEAL_BURST, 14, 3, 0.08, 0);
  } else if (isGold) {
    addGold(pickup.value);
    sfx.coin();
    fx.burst(pickup.mesh.position, GOLD_BURST, 6 + Math.min(6, coinChain), 2, 0.06, 0);
    coinTally += pickup.value;
    coinTallyTimer = 0.35;
    coinChain++;
    coinChainTimer = 0.5;
  } else {
    sfx.pick();
    if (addPotion(1)) damageNumber(player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), '+1 Potion', 'heal');
    else player.heal(30);
    fx.burst(pickup.mesh.position, FLASK_BURST, 14, 3, 0.08, 0);
  }
  pickup.life = 0;
}

export function updatePickups(dt: number) {
  const player = game.player;
  updateCoinTally(dt, player);
  _chestPos.copy(player.position).y += 1;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pickup = pickups[i];
    pickup.life -= dt;
    pickup.age += dt;
    const target = _chestPos;
    const distance = pickup.mesh.position.distanceTo(target);
    const isGold = pickup.kind === 'gold';
    const groundY = moveAndBouncePickup(pickup, distance, isGold, player, dt);
    spinPickup(pickup, isGold, player, dt);
    if (pickup.bounces < 0 && pickup.magnetPull === 0)
      pickup.mesh.position.y = groundY + 0.06 + Math.sin(game.time * 4 + i) * 0.05; // hover-bob at rest
    else if (pickup.magnetPull > 0) pickup.bounces = 3;
    if (distance < 0.9 && player.alive) collectPickup(pickup, isGold, player);
    if (pickup.life <= 0) {
      scene.remove(pickup.mesh);
      pickups.splice(i, 1);
    }
  }
}

// ---------- Breakable barrels & crates (now in breakables.ts) ----------
/** Kept for main.ts: the town and castle props. One rng() call per prop keeps the world's seeded sequence. */
export function spawnBreakable(x: number, z: number, kind: 'barrel' | 'crate', rotY = rng() * 6) {
  spawnProp(x, z, kind, rotY);
}
