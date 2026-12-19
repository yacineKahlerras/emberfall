/** One plank walkway along a route: planks, the frame beneath, and the ground it claims from trees. */

import { reserve } from '../../nature';
import { buildBays } from './bays';
import { createDeck } from './deck';
import { layPlanks } from './planks';
import type { WalkPoint } from './route';

/** Builds a walkway; past `breakAt` metres it gives out and sags into the water. */
export function buildWalkway(points: WalkPoint[], breakAt?: number) {
  const deck = createDeck(points, breakAt);
  const { path, deckY } = deck;

  // planks
  layPlanks(deck);

  buildBays(deck);
  for (let distance = 0; distance < path.totalLength; distance += 1.5) {
    const point = path.pointAt(distance);
    reserve(point.x, point.z, 1.6);
  }
  return { path, deckY };
}
