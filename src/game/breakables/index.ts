/**
 * Things you can smash: wooden crates, banded barrels and clay pots.
 *
 * - All props of one kind are a single InstancedMesh (3 draw calls for every prop in the world).
 * - A blow (sword, ability, horse slash, ember bolt) bursts the prop into real pieces: planks, staves,
 *   hoops, potsherds. They fly out along the blow, tumble, bounce, come to rest lying flat and sink away.
 *   The pieces share one pooled InstancedMesh (also used for grass clippings).
 * - Some hold coins, a heal orb or (rarely) a potion.
 * - A smashed prop comes back after a long while, once you are far away and cannot see it happen.
 * - Clusters are placed at runtime around a few anchors (Redcap Hollow, the Old Watch, the wayside camps,
 *   the castle courtyard, Millbrook): every spot is checked against the static colliders so nothing ends up
 *   inside a tent, a wall or a tree.
 */
export type { PropKind } from './types';
export { spawnProp } from './spawn';
export { throwShard as shard } from './shards';
export { propCluster } from './clusters';
export { updateBreakables } from './update';
export { playGrassCutSound as rustle } from './grass-sound';
export { propsDebug } from './debug';
export { buildBreakables } from './world-clusters';
