/**
 * Populating the valley: after the land and buildings exist, this places everything that lives or waits in it,
 * from enemy camps, patrols and lair bosses to chests, shrines, herbs, signposts and breakable barrels.
 *
 * Call populateWorld() once, after the player and townsfolk exist. The order of the steps matters: placement uses
 * the seeded random generator, so reordering them would move enemies and herbs around the map.
 */
import { buildShards } from '../shards';
import { buildCrypt } from '../../world/crypt/index';
import { buildWeather } from '../../world/weather/index';
import {
  spawnWildernessCamps,
  spawnRoadPatrols,
  populateRedcapHollow,
  populateOldWatch,
  populateNinefoldStones,
  populateHollowRest,
  populateGloamfen,
  populateDrownedChapel,
  spawnMoorStragglers,
  populateRavenhold,
  spawnLairBosses,
} from './encounters';
import { placeWildChests, placeShrinesAndHuntBoard, scatterHerbs, placeSignposts, placeBreakables } from './wilds';

export function populateWorld() {
  spawnWildernessCamps();
  spawnRoadPatrols();
  populateRedcapHollow();
  populateOldWatch();
  populateNinefoldStones();
  buildShards();
  populateHollowRest();
  buildCrypt();
  buildWeather();
  populateGloamfen();
  populateDrownedChapel();
  spawnMoorStragglers();
  populateRavenhold();
  spawnLairBosses();
  placeWildChests();
  placeShrinesAndHuntBoard();
  scatterHerbs();
  placeSignposts();
  placeBreakables();
}
