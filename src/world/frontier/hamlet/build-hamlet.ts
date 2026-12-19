// Builds Millbrook piece by piece, in a fixed order (the seeded random numbers depend on it).
import * as THREE from 'three';
import { frontierSpots } from '../spots';
import { groundHeight } from '../props';
import { VILLAGER_SPOTS } from './layout';
import { yardPoint, YARD_X, YARD_Z } from './frame';
import { placeHouses } from './houses';
import { layShrineRing, layPaths } from './paving';
import { placeWell } from './well';
import { buildMarket } from './market';
import { placeNoticeBoard } from './notice-board';
import { placeLamps, placeBenches, placeCarts, placeHayBales, placeBarrelsAndWoodpiles } from './yard-clutter';
import { placeChickenCoop } from './chicken-coop';
import { placeWindmill } from './windmill';
import { buildFields } from './fields';

export function buildHamlet() {
  // --- six houses ring the yard, doors facing in; gaps left for the roads (N -95°, E 6°, W 167°) ---
  placeHouses();

  // --- the shrine circle (left open) ringed by worn flagstones, and paths out to the roads ---
  layShrineRing();
  layPaths();

  // --- well, market stall and the merchant's spot, notice board ---
  placeWell();
  buildMarket();
  placeNoticeBoard();

  // --- lamps (two lit) and benches by the shrine ---
  placeLamps();
  placeBenches();

  // --- farm clutter in the yard ---
  placeCarts();
  placeHayBales();
  placeBarrelsAndWoodpiles();
  placeChickenCoop();

  // --- the windmill on the rise north-west of the yard ---
  placeWindmill();

  // --- fields on the outskirts: wheat, fenced vegetable plots ---
  buildFields();
  recordSpots();
}

function recordSpots() {
  // villagers wander between these points in the yard
  frontierSpots.villagers.push(
    ...VILLAGER_SPOTS.map(([deg, distance]) => {
      const [x, z] = yardPoint(deg, distance);
      return new THREE.Vector3(x, groundHeight(x, z), z);
    }),
  );
  frontierSpots.hamletShrine.set(YARD_X, groundHeight(YARD_X, YARD_Z), YARD_Z);
}
