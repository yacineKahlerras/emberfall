// The dog's brain: picks up a fight when a foe threatens the player, else runs the current behaviour state.
import { game } from '../../game/state';
import type { Enemy } from '../enemies';
import type { Player } from '../player';
import type { Dog } from './dog';
import { bowStep, exploreStep, fightStep, followStep, idleStep, zoomStep } from './states';
import { DogIntent } from './types';

/** The closest engaged foe within 15 m of the player, if any. */
function nearestThreat(): Enemy | null {
  const playerPos = game.player.position;
  let best: Enemy | null = null,
    bestDist = 15;
  for (const enemy of game.enemies) {
    if (!enemy.alive || !enemy.engaged || enemy.state === 'intro') continue;
    const dist = enemy.position.distanceTo(playerPos);
    if (dist < bestDist) {
      bestDist = dist;
      best = enemy;
    }
  }
  return best;
}

export function chooseIntent(dog: Dog, dt: number, player: Player, dist: number): DogIntent {
  const playerPos = player.position;
  // --- brain ---
  const intent: DogIntent = { wantSpeed: 0, goal: null, lookTarget: playerPos };
  const threat = player.alive ? nearestThreat() : null;
  if (threat && dog.state !== 'fight') {
    dog.targetEnemy = threat;
    dog.setState('fight');
    dog.bark(true);
  }

  switch (dog.state) {
    case 'fight':
      fightStep(dog, dt, intent, playerPos);
      break;
    case 'follow':
      followStep(dog, dt, intent, player);
      break;
    case 'idle':
      idleStep(dog, dt, dist);
      break;
    case 'explore':
      exploreStep(dog, dt, intent, dist);
      break;
    case 'bow':
      bowStep(dog);
      break;
    case 'zoom':
      zoomStep(dog, dt, intent, playerPos);
      break;
  }
  if (dog.state !== 'explore') dog.sniffAmount = Math.max(0, dog.sniffAmount - dt * 3);
  return intent;
}
