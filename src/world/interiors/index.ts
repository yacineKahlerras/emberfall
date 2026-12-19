/**
 * Houses you can walk into. Walls are separate slabs with a door gap; the roof, gables and ceiling
 * beams live in their own group so they can fade away while the player is inside (they keep casting
 * shadows, so the room stays dim and lit by its hearth).
 */
export { interiors, indoor, type Interior } from './registry';
export { buildTavern } from './tavern';
export { buildCottage } from './cottage';
export { updateInteriors } from './fade';
