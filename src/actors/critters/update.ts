// Updating the animals each frame (far-away ones are skipped and hidden), flocks and butterflies.
import { scene } from '../../core/engine';
import { game } from '../../game/state';
import { updateButterflies } from './butterflies';
import { critters, flocks } from './registry';

export function updateCritters(dt: number) {
  const playerPos = game.player.position;
  for (const critter of critters) {
    // skip far-away animals: no one is watching
    const isFar = Math.abs(critter.pos.x - playerPos.x) > 58 || Math.abs(critter.pos.z - playerPos.z) > 58;
    if (isFar) {
      if (critter.root.parent) critter.root.removeFromParent();
      continue;
    }
    if (!critter.root.parent) scene.add(critter.root);
    critter.update(dt);
  }
  for (const flock of flocks) flock.update(dt);
  updateButterflies(game.time, playerPos);
}
