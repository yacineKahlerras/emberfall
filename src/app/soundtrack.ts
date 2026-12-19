// Music and ambient sound: combat drums when something is fighting you nearby, a darker key in haunted places,
// and the ambience bed (town, forest, field, marsh...) for the zone you are in.
import { music, ambience, type Biome } from '../core/audio';
import { input } from '../core/input';
import { indoor } from '../world/interiors';
import { FOREST_S, PINES_W, type Zone } from '../world/layout';
import { game } from '../game/state';
import { ui } from '../game/ui';
import { currentZone } from './zone-banners';

/** Which ambience bed plays in each zone. */
const ZONE_AMBIENCE: Record<Zone, Biome> = {
  city: 'town',
  hamlet: 'town',
  castle: 'haunt',
  graveyard: 'haunt',
  ruins: 'haunt',
  forestW: 'forest',
  forestE: 'forest',
  lake: 'field',
  fields: 'field',
  bandits: 'field',
  marsh: 'marsh',
  stones: 'heath',
};

// music: drums when something is fighting you nearby, a darker key in haunted places
export function updateMusicAndAmbience(realDt: number) {
  if (game.mode !== 'start') {
    const lastZone = currentZone();
    const playerPosition = game.player.position;
    const isFighting = game.enemies.some(
      (enemy) => enemy.engaged && enemy.position.distanceToSquared(playerPosition) < 900,
    );
    music.update(realDt, isFighting && game.player.alive, ['castle', 'marsh', 'graveyard', 'ruins'].includes(lastZone));
    if (input.pressed('KeyN')) ui.toast(music.toggle() ? 'Music on' : 'Music off');
    const isNearWoods = [FOREST_S, PINES_W].some(
      (forest) => Math.hypot(playerPosition.x - forest.x, playerPosition.z - forest.z) < forest.r,
    );
    ambience.indoors = indoor.blend;
    ambience.update(
      realDt,
      isNearWoods && ZONE_AMBIENCE[lastZone] === 'field' ? 'forest' : ZONE_AMBIENCE[lastZone],
      playerPosition.y,
    );
  }
}
