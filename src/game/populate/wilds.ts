// The peaceful things scattered across the valley: treasure chests, shrines, the hunt board, herbs, signposts,
// and the barrels and crates you can smash.
import * as THREE from 'three';
import { buildChest, buildHerb, buildShrine, buildSignpost, rewards } from '../interact/index';
import { buildHuntBoard } from '../hunts';
import { spawnBreakable } from '../combat';
import { buildBreakables } from '../breakables/index';
import { frontierSpots } from '../../world/frontier';
import { CASTLE, CITY, FOREST_E, FOREST_W, FOREST_S, POI, RUINS, STONES, GRAVEYARD, CAMP } from '../../world/layout';
import { scatter } from './placement';

// Treasure, herbs, shrines and signs out in the wilds
export function placeWildChests() {
  buildChest(
    POI.treant.x + 3,
    POI.treant.z - 9,
    0.4,
    rewards.orbs(new THREE.Vector3(POI.treant.x + 3, 0, POI.treant.z - 9), 5),
  );
  buildChest(POI.wolfDen.x + 4, POI.wolfDen.z + 3, 2.2, rewards.vitality(10));
  buildChest(POI.brood.x - 6, POI.brood.z + 9, 3.6, rewards.might(1.1));
  buildChest(
    POI.hunter.x - 3,
    POI.hunter.z + 3,
    1.2,
    rewards.orbs(new THREE.Vector3(POI.hunter.x - 3, 0, POI.hunter.z + 3), 3),
  );
  buildChest(CASTLE.x + 26, CASTLE.z - 22, -0.6, rewards.vitality(15));
  buildChest(CASTLE.x - 8, CASTLE.z - 26, 0.2, rewards.might(1.1));
}

/** Waystone shrines (and, in their midst, the hunt board in Emberfall). */
export function placeShrinesAndHuntBoard() {
  buildShrine(POI.glade.x, POI.glade.z, 'Glade of Whispers');
  buildShrine(POI.thornShrine.x, POI.thornShrine.z, 'Thorn Altar');
  buildShrine(CITY.x + 9, CITY.z + 46, 'Emberfall South Gate');
  buildHuntBoard(CITY.x - 13, CITY.z - 13, Math.PI / 4);
  buildShrine(frontierSpots.hamletShrine.x, frontierSpots.hamletShrine.z, 'Millbrook Green');
  buildShrine(CAMP.x - 10, CAMP.z - 14, 'Keep Road');
  buildShrine(RUINS.x + 34, RUINS.z + 22, "Watchman's Rest");
  buildShrine(STONES.x - 24, STONES.z + 12, 'Ninefold Heath');
  buildShrine(GRAVEYARD.x - 30, GRAVEYARD.z - 8, 'Fenwatch');
  buildShrine(FOREST_S.x + 34, FOREST_S.z + 20, 'Bramble Crossing');
}

/** Healing moonleaf, glowcaps and berry bushes in the forests. */
export function scatterHerbs() {
  scatter(FOREST_W.x + 5, FOREST_W.z, 50, 16, (x, z) => buildHerb(x, z, 'herb'));
  scatter(FOREST_E.x, FOREST_E.z, 38, 10, (x, z) => buildHerb(x, z, 'mushroom'));
  scatter(FOREST_W.x + 35, FOREST_W.z + 20, 22, 8, (x, z) => buildHerb(x, z, 'berries'));
  scatter(FOREST_E.x - 25, FOREST_E.z + 25, 16, 6, (x, z) => buildHerb(x, z, 'berries'));
}

/** Road signs at the edges of town. */
export function placeSignposts() {
  buildSignpost(-38, 38, 0.9, 'WEST → The Whispering Woods.  Mind the wolves. Old Mossroot sleeps at its heart.');
  buildSignpost(6, -60, -Math.PI / 2, 'NORTH → Ravenhold Keep.  Turn back, traveler: the dead keep watch.');
  buildSignpost(48, 14, 2.4, 'EAST → Mirrormere.  NORTH-EAST → Thornwood. Beware the webs.');
}

// Barrels and crates to smash
export function placeBreakables() {
  for (const [x, z, kind] of [
    [-6, 11, 'barrel'],
    [-7, 12, 'crate'],
    [7, 11.5, 'barrel'],
    [8.5, 12, 'barrel'],
    [12, -4, 'crate'],
    [13, -5.5, 'crate'],
    [16, 1, 'barrel'],
    [-13, 4, 'crate'],
    [-4, -14, 'barrel'],
    [5, -15, 'crate'],
  ] as const)
    spawnBreakable(CITY.x + x, CITY.z + z, kind);
  for (const [x, z, kind] of [
    [-10, 30, 'crate'],
    [10, 30, 'barrel'],
    [-28, 25, 'barrel'],
    [27, 26, 'crate'],
    [-26, -20, 'barrel'],
    [26, -22, 'crate'],
  ] as const) {
    spawnBreakable(CASTLE.x + x, CASTLE.z + z, kind);
  }
  buildBreakables();
}
