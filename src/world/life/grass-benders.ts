/** The actors that part the grass: the horse, plus the four enemies or villagers nearest the player. */
import * as THREE from 'three';
import { game } from '../../game/state';
import { horse } from '../../actors/horse';
import { setBender, clearBender } from '../wind';

const nearestDistancesSq = [0, 0, 0, 0];
const nearestPositions: (THREE.Vector3 | null)[] = [null, null, null, null];
export function updateGrassBenders(player: THREE.Vector3) {
  if (horse) setBender(1, horse.position.x, horse.position.y, horse.position.z, 2.3);
  else clearBender(1);
  nearestDistancesSq.fill(900);
  nearestPositions.fill(null);
  const considerActor = (position: THREE.Vector3) => {
    const distanceSq = (position.x - player.x) ** 2 + (position.z - player.z) ** 2;
    if (distanceSq >= nearestDistancesSq[3]) return;
    let i = 3;
    while (i > 0 && nearestDistancesSq[i - 1] > distanceSq) {
      nearestDistancesSq[i] = nearestDistancesSq[i - 1];
      nearestPositions[i] = nearestPositions[i - 1];
      i--;
    }
    nearestDistancesSq[i] = distanceSq;
    nearestPositions[i] = position;
  };
  for (const enemy of game.enemies) if (enemy.alive) considerActor(enemy.position);
  for (const npc of game.npcs) considerActor(npc.position);
  for (let i = 0; i < 4; i++) {
    const position = nearestPositions[i];
    if (position) setBender(2 + i, position.x, position.y, position.z, 1.3);
    else clearBender(2 + i);
  }
}
