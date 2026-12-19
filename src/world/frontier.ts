import { stoneBatch } from '../core/batch';
import { buildHamlet, updateHamlet } from './frontier/hamlet';
import { buildBandits } from './frontier/bandits';
import { buildRuins } from './frontier/ruins';
import { buildStones } from './frontier/stones';
import { updateGreenFlames } from './frontier/props';

/**
 * The wider world beyond the valley:
 *  - Millbrook (HAMLET): farming hamlet with a windmill, market stall, well and fields
 *  - Redcap Hollow (BANDITS): palisaded bandit camp with watch platforms, tents and a chief's pavilion
 *  - The Old Watch (RUINS): a broken round tower with a stair to a lookout ledge, wall fragments, green braziers
 *  - The Ninefold Stones (STONES): a ring of standing stones around a rune-carved altar
 *
 * Call after buildCastle() and before buildNature() (everything here reserve()s its ground so
 * trees and rocks keep out). Static geometry goes into `batch` (built later by main) and
 * `stoneBatch`, which buildCastle() has already flushed, so this flushes it again itself.
 */
export function buildFrontier(): void {
  buildHamlet();
  buildBandits();
  buildRuins();
  buildStones();
  stoneBatch.build();
}

let clock = 0;
/** Windmill sails and the ghostly braziers' flicker. */
export function updateFrontier(dt: number): void {
  clock += dt;
  updateHamlet(dt);
  updateGreenFlames(dt, clock);
}

export { frontierSpots } from './frontier/spots';
