/**
 * Interactables: everything the player can use with E. Chests, pickable herbs, wayshrines and
 * signposts build themselves and register here; `updateInteractables` animates them every frame.
 * `rewards` are ready-made chest / quest payouts.
 */
export { interactables, type Interactable } from './registry';
export { everyFrame, updateInteractables } from './frame-hooks';
export { /** @public */ setShrineHandler, setReadHandler, readText } from './handlers';
export { buildChest } from './chest';
export { buildHerb } from './herb';
export { shrines, buildShrine } from './shrine';
export { buildSignpost } from './signpost';
export { rewards } from './rewards';
