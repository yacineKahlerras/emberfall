// Whistling for the horse: it comes to the player (or reappears nearby when far away).
import { sfx } from '../../core/audio';
import { game } from '../../game/state';
import { ui } from '../../game/ui';
import { HORSE_NAME } from './constants';
import { horse } from './instance';
import { arriveBehind } from './roam';

export function whistle() {
  const activeHorse = horse,
    player = game.player;
  if (!activeHorse) return;
  sfx.whistle();
  ui.toast(`You whistle for ${HORSE_NAME}`);
  const distance = activeHorse.position.distanceTo(player.position);
  if (distance > 70) arriveBehind(activeHorse, 25);
  if (activeHorse.position.distanceTo(player.position) > 4) {
    activeHorse.state = 'come';
    activeHorse.stuckTime = 0;
    activeHorse.grazeWanted = 0;
  }
  if (distance < 45) setTimeout(() => sfx.neigh(), 450);
}
