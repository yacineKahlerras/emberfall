// Builds the Ninefold Stones piece by piece, in a fixed order (the seeded random numbers depend on it).
import * as THREE from 'three';
import { frontierSpots } from '../spots';
import { groundHeight } from '../props';
import { SX, SZ } from './site';
import { raiseStoneRing } from './standing-stones';
import { buildAltar } from './altar';
import { buildCairns } from './cairns';

export function buildStones() {
  const center = new THREE.Vector3(SX, groundHeight(SX, SZ), SZ);

  raiseStoneRing();

  // --- the altar: a slab on two squat supports, runes cut into its face ---
  const top = buildAltar();

  // little cairns between the stones
  buildCairns();
  frontierSpots.stonesCenter.copy(center);
  frontierSpots.stonesAltar.set(SX, top, SZ);
}
