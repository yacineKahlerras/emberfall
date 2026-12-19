/**
 * Interactables: everything the player can use with E. Chests, pickable herbs, wayshrines and
 * signposts build themselves and register here; `updateInteractables` animates them every frame.
 * `rewards` are ready-made chest / quest payouts.
 */
export { interactables, type Interactable } from './registry';
export { everyFrame, updateInteractables } from './frame-hooks';
export { setShrineHandler, setReadHandler, readText } from './handlers';
export { buildChest as chest } from './chest';
export { buildHerb as herb } from './herb';
export { shrines, buildShrine as shrine } from './shrine';
export { buildSignpost as signpost } from './signpost';
export { rewards } from './rewards';
