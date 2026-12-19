// What the compass and the map know about: named places, boss lairs, the quest's target,
// and the point distances are measured from.
import * as THREE from 'three';
import { game } from '../state';
import { inCrypt, type Zone } from '../../world/layout';
import { mausoleumDoor } from '../../world/fen/graveyard';
import { CITY, CASTLE, LAKE, HAMLET, BANDITS, GRAVEYARD, RUINS, STONES } from '../../world/layout';

// ======================================================================
// Places: what the compass and the map know about
// ======================================================================
export interface Place {
  name: string;
  zone?: Zone;
  x: number;
  z: number;
  kind: 'town' | 'danger' | 'boss' | 'shop' | 'quest' | 'poi';
}
export const places: Place[] = [
  { name: 'Emberfall', zone: 'city', x: CITY.x, z: CITY.z, kind: 'town' },
  { name: 'Millbrook', zone: 'hamlet', x: HAMLET.x, z: HAMLET.z, kind: 'town' },
  { name: 'Ravenhold Keep', zone: 'castle', x: CASTLE.x, z: CASTLE.z, kind: 'danger' },
  { name: 'Redcap Hollow', zone: 'bandits', x: BANDITS.x, z: BANDITS.z, kind: 'danger' },
  { name: 'Hollow Rest', zone: 'graveyard', x: GRAVEYARD.x, z: GRAVEYARD.z, kind: 'danger' },
  { name: 'The Old Watch', zone: 'ruins', x: RUINS.x, z: RUINS.z, kind: 'danger' },
  { name: 'Ninefold Stones', zone: 'stones', x: STONES.x, z: STONES.z, kind: 'poi' },
  { name: 'Mirrormere', zone: 'lake', x: LAKE.x, z: LAKE.z, kind: 'poi' },
  { name: 'Waystation', x: 128, z: -2, kind: 'shop' },
  { name: 'The Emberheart', x: 170, z: 85, kind: 'poi' },
  { name: 'Kingsfall', x: 58, z: 118, kind: 'poi' },
  { name: 'The Broken Aqueduct', x: -75, z: -77, kind: 'poi' },
  { name: "Sellsword's Tower", x: 74, z: -119, kind: 'poi' },
  { name: 'The Lone Oak', x: -16, z: -29, kind: 'poi' },
];
/**
 * Bosses register here so the map can mark their lairs. `hunt` marks an accepted
 * hunt-board contract: the compass shows it at any distance, like the quest.
 */
export const lairs: { name: string; pos: THREE.Vector3; alive: () => boolean; hunt?: boolean }[] = [];
/** Where the current quest wants you to go (set by the story every frame). */
export const questTarget = { pos: null as THREE.Vector3 | null };
/**
 * Where distances and bearings to overworld places are measured from: the player, or
 * the mausoleum door while underground in the barrow (which lies far off the map).
 */
export function navOrigin(): { x: number; z: number } {
  const playerPosition = game.player.position;
  return inCrypt(playerPosition.x, playerPosition.z) ? mausoleumDoor.pos : playerPosition;
}
