// Where the valley's enemies live: woodland camps, road patrols, the bandit stockade, the undead strongholds,
// and the bosses in their lairs (plus the chests they guard).
import { rng } from '../../core/math';
import { spawnEnemy } from '../../actors/enemies/index';
import { buildChest, rewards } from '../interact/index';
import { buildTrial } from '../trials';
import { frontierSpots } from '../../world/frontier';
import { graveSpots, chapelAltar } from '../../world/fen';
import {
  CASTLE,
  FOREST_E,
  FOREST_W,
  FOREST_S,
  PINES_W,
  POI,
  RUINS,
  STONES,
  GRAVEYARD,
  MARSH,
} from '../../world/layout';
import { spawnCamp, spawnPatrol, registerLair } from './placement';

/** Slimes, wolves and spiders in the forests, and a wolf pack on the heath. */
export function spawnWildernessCamps() {
  // Slimes in the woods
  // The Whispering Woods: slimes in the glades, a wolf den, spiders in the deep shade
  spawnCamp('slime', FOREST_W.x + 30, FOREST_W.z + 14, 9, 3);
  spawnCamp('slime', FOREST_W.x - 8, FOREST_W.z + 34, 8, 3);
  for (let i = 0; i < 3; i++) spawnEnemy('wolf', POI.wolfDen.x + rng() * 5 - 2.5, POI.wolfDen.z + rng() * 5 - 2.5);
  spawnCamp('spider', FOREST_W.x - 28, FOREST_W.z - 6, 8, 2);
  // Thornwood: a wolf pack and spiders
  spawnCamp('wolf', FOREST_E.x - 18, FOREST_E.z + 10, 8, 3);
  spawnCamp('spider', FOREST_E.x + 18, FOREST_E.z - 4, 9, 3);
  spawnCamp('spider', FOREST_E.x - 6, FOREST_E.z - 26, 7, 2);
  spawnCamp('slime', FOREST_E.x - 30, FOREST_E.z + 30, 7, 2);
  // Bramblewood and the dark pines of the western moor
  spawnCamp('wolf', FOREST_S.x - 6, FOREST_S.z + 6, 7, 3);
  spawnCamp('slime', FOREST_S.x + 18, FOREST_S.z - 14, 6, 2);
  spawnCamp('spider', PINES_W.x + 8, PINES_W.z - 12, 9, 3);
  spawnCamp('wolf', PINES_W.x - 14, PINES_W.z + 20, 8, 3);
  // A wolf pack hunting on the eastern heath
  spawnCamp('wolf', STONES.x - 40, STONES.z + 34, 9, 3);
}

// Patrols walk the roads between places: a bandit gang, a skeleton squad near the keep
export function spawnRoadPatrols() {
  spawnPatrol(
    'bandit',
    [
      [-36, 184],
      [-72, 172],
      [-112, 160],
      [-130, 140],
    ],
    3,
  );
  spawnPatrol(
    'skeleton',
    [
      [-34, -58],
      [-10, -66],
      [26, -62],
      [44, -50],
    ],
    3,
  );
  spawnPatrol(
    'wolf',
    [
      [150, 30],
      [190, 10],
      [200, -30],
      [170, -40],
    ],
    3,
  );
}

// Redcap Hollow: the bandits' stockade, archers on the platforms, the chief by his tent
export function populateRedcapHollow() {
  for (const post of frontierSpots.banditPosts.slice(0, 5)) spawnEnemy('bandit', post.x, post.z);
  for (const platform of frontierSpots.banditPlatforms)
    spawnEnemy('banditArcher', platform.x, platform.z, { y: platform.y, sentry: true });
  spawnEnemy('banditArcher', frontierSpots.banditFire.x + 3, frontierSpots.banditFire.z - 2);
  registerLair(spawnEnemy('chief', frontierSpots.chiefSpot.x, frontierSpots.chiefSpot.z, { dormant: true }));
  buildChest(
    frontierSpots.banditChest.x,
    frontierSpots.banditChest.z,
    frontierSpots.banditChestYaw,
    rewards.loot(frontierSpots.banditChest, 120, 2),
    "Open the chief's strongbox",
  );
  // A bandit lookout camp by the road
  spawnCamp('bandit', -96, 120, 5, 2);
}

// The Old Watch: the dead still hold the tower; an archer on the ledge
export function populateOldWatch() {
  const { ruinsPosts, ruinsLedge } = frontierSpots;
  for (const post of ruinsPosts.slice(0, 4)) spawnEnemy(rng() < 0.3 ? 'shieldSkel' : 'skeleton', post.x, post.z);
  spawnEnemy('mage', ruinsPosts[4].x, ruinsPosts[4].z);
  if (ruinsLedge) spawnEnemy('archer', ruinsLedge.x, ruinsLedge.z, { y: ruinsLedge.y, sentry: true });
  buildChest(ruinsPosts[4].x + 1.5, ruinsPosts[4].z + 1.5, 0, rewards.vitality(15), 'Open the old armory chest');
}

// The Ninefold Stones: spirits drift around the altar, an offering waits
export function populateNinefoldStones() {
  spawnEnemy('wraith', STONES.x + 8, STONES.z + 4);
  spawnEnemy('wraith', STONES.x - 6, STONES.z - 8);
  buildChest(
    frontierSpots.stonesCenter.x + 2.4,
    frontierSpots.stonesCenter.z + 1.5,
    1.2,
    rewards.might(1.08),
    'Take the offering',
  );
  buildTrial(frontierSpots.stonesAltar, frontierSpots.stonesCenter);
}

// Hollow Rest: the dead claw out of the open graves as you pass; a wraith keeps watch
export function populateHollowRest() {
  for (const grave of graveSpots.slice(0, 4)) spawnEnemy('ghoul', grave.x, grave.z, { buried: true });
  spawnEnemy('wraith', GRAVEYARD.x + 4, GRAVEYARD.z - 2);
}

// Gloamfen: ghouls on the boardwalk approach, slimes in the shallows, wraiths over the black water
export function populateGloamfen() {
  spawnCamp('ghoul', MARSH.x - 26, MARSH.z - 6, 5, 2);
  spawnCamp('slime', MARSH.x - 8, MARSH.z + 26, 6, 3);
  spawnCamp('wraith', MARSH.x + 6, MARSH.z - 24, 6, 2);
}

// The Drowned Chapel: the Hollow King waits before the altar
export function populateDrownedChapel() {
  registerLair(spawnEnemy('lich', chapelAltar.x - 3.5, chapelAltar.z, { dormant: true, y: chapelAltar.y }));
  buildChest(
    chapelAltar.x + 0.5,
    chapelAltar.z + 3.2,
    -Math.PI / 2,
    rewards.loot(chapelAltar, 200, 3),
    'Open the reliquary',
  );
}

// Skeleton stragglers on the moor road to the Old Watch
export function spawnMoorStragglers() {
  spawnCamp('skeleton', RUINS.x + 62, RUINS.z + 22, 5, 2);
}

// The undead garrison of Ravenhold: swordsmen, shield-bearers, archers on the walls, fire mages
export function populateRavenhold() {
  const gateZ = CASTLE.z + CASTLE.half;
  for (const [x, z] of [
    [-8, 12],
    [8, 14],
    [-16, 21],
    [16, 22],
  ])
    spawnEnemy('skeleton', CASTLE.x + x, gateZ + z);
  for (const [x, z] of [[0, 8]]) spawnEnemy('shieldSkel', CASTLE.x + x, gateZ + z);
  spawnEnemy('mage', CASTLE.x, gateZ + 24);
  for (const x of [-15, 15, 24]) spawnEnemy('archer', CASTLE.x + x, gateZ - 0.6, { y: 9.05, sentry: true });
  for (const [x, z] of [
    [-22, -10],
    [22, -10],
  ])
    spawnEnemy('skeleton', CASTLE.x + x, CASTLE.z + z);
  for (const [x, z] of [
    [-20, 20],
    [20, 20],
  ])
    spawnEnemy('shieldSkel', CASTLE.x + x, CASTLE.z + z);
  for (const [x, z] of [
    [-24, 4],
    [24, 4],
  ])
    spawnEnemy('mage', CASTLE.x + x, CASTLE.z + z);
}

// Bosses: the Warden sleeps in the courtyard, Mossroot in its grove, the Broodmother in her web
export function spawnLairBosses() {
  registerLair(spawnEnemy('golem', CASTLE.x, CASTLE.z + 4, { dormant: true }));
  registerLair(spawnEnemy('treant', POI.treant.x, POI.treant.z, { dormant: true }));
  registerLair(spawnEnemy('brood', POI.brood.x, POI.brood.z, { dormant: true }));
}
