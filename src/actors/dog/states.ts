// What the dog does in each behaviour state: fight, follow at heel, idle, explore, play bow and zoomies.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { lerp, range, rng } from '../../core/math';
import { fx } from '../../game/fx';
import type { Player } from '../player';
import type { Dog } from './dog';
import { DogIntent } from './types';

/** Fight: rush the foe, bite, hop back out of reach. */
export function fightStep(dog: Dog, dt: number, intent: DogIntent, playerPos: THREE.Vector3) {
  const enemy = dog.targetEnemy;
  if (!enemy || !enemy.alive || !enemy.engaged || enemy.position.distanceTo(playerPos) > 22) {
    dog.targetEnemy = null;
    dog.setState('follow');
    return;
  }
  intent.lookTarget = enemy.position;
  const toEnemy = enemy.position.clone().sub(dog.pos).setY(0);
  const enemyDist = toEnemy.length();
  const reach = (enemy.radius ?? 0.5) + 0.55;
  if (dog.backOffTime > 0) {
    // hop back out of reach after a bite, growling
    dog.backOffTime -= dt;
    intent.goal = dog.pos.clone().addScaledVector(toEnemy.normalize(), -3);
    intent.wantSpeed = 5;
  } else if (enemyDist > reach) {
    intent.goal = enemy.position.clone();
    intent.wantSpeed = enemyDist > 5 ? 9.5 : 6;
    if (rng() < dt * 1.5) dog.bark(true);
  } else if (dog.biteCooldown <= 0) {
    // bite!
    dog.biteCooldown = range(1.0, 1.6);
    dog.backOffTime = range(0.45, 0.7);
    dog.jawSnap = 1;
    const direction = toEnemy.clone().normalize();
    if (enemy.canBeHit()) {
      enemy.onHit({
        damage: Math.round(range(5, 8) * (enemy.isBoss ? 0.6 : 1)),
        dir: direction,
        knock: enemy.isBoss ? 0.5 : 2.5,
        crit: false,
        heavy: false,
      });
      fx.burst(
        enemy.position.clone().setY(enemy.position.y + Math.min(1, enemy.height * 0.4)),
        new THREE.Color(1.6, 1.4, 1.1),
        6,
        3,
        0.06,
      );
    }
    sfx.bark();
  }
  dog.happiness = 0.2;
}

/** Follow: heel at the player's side, a little behind. */
export function followStep(dog: Dog, dt: number, intent: DogIntent, player: Player) {
  const playerPos = player.position;
  // heel at the player's side, a little behind
  const side = Math.sin(dog.animTime * 0.07) > 0 ? 1 : -1;
  const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  dog.goal
    .copy(playerPos)
    .addScaledVector(right, side * 1.3)
    .addScaledVector(forward, -0.8);
  // run ahead a little when the player sprints
  if (player.velocity.length() > 7) dog.goal.addScaledVector(forward, 2.2);
  intent.goal = dog.goal;
  const distToGoal = dog.goal.distanceTo(dog.pos.clone().setY(dog.goal.y));
  intent.wantSpeed =
    distToGoal > 9
      ? 10.5
      : distToGoal > 3.5
        ? Math.max(5.5, player.velocity.length() * 1.05)
        : distToGoal > 0.7
          ? Math.max(1.8, player.velocity.length())
          : 0;
  if (intent.wantSpeed === 0 && player.velocity.length() < 0.5) dog.setState('idle');
  dog.happiness = lerp(dog.happiness, 0.8, dt);
}

/** Idle: stand about, and now and then wander off to sniff, bow to play, or bark. */
export function idleStep(dog: Dog, dt: number, dist: number) {
  if (dist > 3.6) {
    dog.setState('follow');
    return;
  }
  dog.stillTime += dt;
  dog.happiness = lerp(dog.happiness, 0.55, dt * 0.3);
  // little things a dog does while you stand around
  if (dog.timeInState > 2 && rng() < dt * 0.09) {
    const roll = rng();
    if (roll < 0.4) {
      const angle = rng() * Math.PI * 2;
      dog.goal.set(dog.pos.x + Math.cos(angle) * range(2, 5), 0, dog.pos.z + Math.sin(angle) * range(2, 5));
      dog.setState('explore');
    } else if (roll < 0.62) {
      dog.setState('bow');
      dog.bark();
    } else if (roll < 0.75) dog.bark();
    else dog.stillTime = 0;
  }
}

/** Explore: trot to a spot nearby and sniff about. */
export function exploreStep(dog: Dog, dt: number, intent: DogIntent, dist: number) {
  intent.goal = dog.goal;
  intent.lookTarget = null;
  const distToGoal = dog.goal.distanceTo(dog.pos.clone().setY(dog.goal.y));
  if (distToGoal > 0.5 && dog.timeInState < 5) intent.wantSpeed = 1.9;
  else {
    dog.sniffAmount = Math.min(1, dog.sniffAmount + dt * 3);
    if (dog.timeInState > 7) {
      dog.sniffAmount = 0;
      dog.setState('follow');
    }
  }
  if (dist > 9) {
    dog.sniffAmount = 0;
    dog.setState('follow');
  }
}

/** Play bow, then zoomies. */
export function bowStep(dog: Dog) {
  // play bow, then zoomies
  dog.happiness = 1;
  if (dog.timeInState > 1.1) {
    dog.zoomDirection = rng() < 0.5 ? 1 : -1;
    dog.setState('zoom');
  }
}

/** Zoomies: tear around the player in a wide loop. */
export function zoomStep(dog: Dog, dt: number, intent: DogIntent, playerPos: THREE.Vector3) {
  // tear around the player in a wide loop
  dog.happiness = 1;
  const angle = Math.atan2(dog.pos.z - playerPos.z, dog.pos.x - playerPos.x) + dog.zoomDirection * 0.9;
  intent.goal = new THREE.Vector3(playerPos.x + Math.cos(angle) * 4.5, 0, playerPos.z + Math.sin(angle) * 4.5);
  intent.wantSpeed = 8.5;
  if (rng() < dt * 0.8) dog.bark();
  if (dog.timeInState > range(3.5, 5)) dog.setState('follow');
}
