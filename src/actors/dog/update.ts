// The dog's per-frame update: timers, catching up when lost, then decide, move and animate.
import * as THREE from 'three';
import { range } from '../../core/math';
import { game } from '../../game/state';
import { animateDog } from './animation/animate';
import { chooseIntent } from './brain';
import type { Dog } from './dog';
import { moveDog } from './locomotion';

const toPlayer = new THREE.Vector3();

export function stepDog(dog: Dog, dt: number) {
  dog.animTime += dt;
  dog.timeInState += dt;
  dog.barkCooldown -= dt;
  dog.biteCooldown -= dt;
  const player = game.player;
  const playerPos = player.position;
  toPlayer.set(playerPos.x - dog.pos.x, 0, playerPos.z - dog.pos.z);
  const dist = toPlayer.length();

  // lost? reappear just behind the player, out of sight of the camera
  if (dist > 45) {
    const cameraForward = new THREE.Vector3(Math.sin(game.cameraYaw), 0, Math.cos(game.cameraYaw));
    dog.teleport(playerPos.x - cameraForward.x * 8 + range(-1, 1), playerPos.z - cameraForward.z * 8 + range(-1, 1));
    dog.setState('follow');
  }

  if (dog.hold) {
    dog.state = dog.hold === 'bow' ? 'bow' : 'idle';
    dog.timeInState = 0.5;
    dog.stillTime = dog.hold === 'lie' ? 14 : dog.hold === 'sit' ? 3 : 0;
    dog.speed = 0;
    animateDog(dog, dt, game.player.position, dist);
    return;
  }
  const intent = chooseIntent(dog, dt, player, dist);
  moveDog(dog, dt, intent, player, dist);
  animateDog(dog, dt, intent.lookTarget, dist);
}
