/**
 * Interactables: everything the player can use with E. Chests, pickable herbs, wayshrines and
 * signposts build themselves and register here; `updateInteractables` animates them every frame.
 * `rewards` are ready-made chest / quest payouts.
 */
export { interactables, type Interactable } from './registry';
export { everyFrame, updateInteractables } from './frame-hooks';
export { setShrineHandler, setReadHandler, readText } from './handlers';
export { chest } from './chest';
export { herb } from './herb';
export { shrines, shrine } from './shrine';
export { signpost } from './signpost';
export { rewards } from './rewards';
