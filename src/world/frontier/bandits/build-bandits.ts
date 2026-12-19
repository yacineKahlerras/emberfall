// Builds Redcap Hollow piece by piece, in a fixed order (the seeded random numbers depend on it).
import * as THREE from 'three';
import { reserve } from '../../nature';
import { frontierSpots } from '../spots';
import { groundHeight } from '../props';
import { STAND_SPOTS } from './layout';
import { CAMP_X, CAMP_Z, PALISADE_RADIUS, GATE_ANGLE, campPoint } from './camp-frame';
import { buildPalisade } from './palisade';
import { buildGate } from './gate';
import { placeWatchPlatforms } from './watch-platform';
import { buildCampfire } from './campfire';
import { placeTents } from './tent';
import { placeChiefTent } from './chief-tent';
import { placeGateSkullPoles } from './skull-pole';
import { placeCage } from './cage';
import { buildLeanToStore, placeSupplyPiles, placeWoodpile } from './stores';
import { placeWeaponRacks } from './weapon-rack';

export function buildBandits() {
  // --- palisade of sharpened logs ---
  buildPalisade();
  // --- gate: two big posts, a crossbeam with skulls, leaves swung open inward ---
  buildGate();
  reserve(CAMP_X, CAMP_Z, PALISADE_RADIUS + 3);

  // --- watch platforms flanking the gate inside ---
  placeWatchPlatforms();

  // --- central campfire: stone ring, logs, a roasting spit, seats ---
  buildCampfire();

  // --- tents around the fire, the chief's pavilion at the back ---
  placeTents();
  placeChiefTent();
  // banners just inside the gate
  placeGateSkullPoles();

  // --- the prisoner's cage ---
  placeCage();

  // --- lean-to store against the palisade ---
  buildLeanToStore();

  // --- weapon racks, supplies, firewood ---
  placeWeaponRacks();
  placeSupplyPiles();
  placeWoodpile();

  // --- where the bandits stand about ---
  recordStandSpots();
}

function recordStandSpots() {
  for (const [angleOffset, distance] of STAND_SPOTS) {
    const [px, pz] = campPoint(GATE_ANGLE + angleOffset, distance);
    frontierSpots.banditPosts.push(new THREE.Vector3(px, groundHeight(px, pz), pz));
  }
}
