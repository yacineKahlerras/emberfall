// Visual effects and game feel: particles (sparks, dust, debris, embers, water, smoke, ash), flash lights,
// ground telegraphs, glint cues, shockwave rings, the sword trail, floating damage numbers, ambient motes,
// and `feel` (screen shake, hit-stop, slow motion, camera kicks).
// Call fx.update(dt) once per frame. The fx module creates its pools, lights and sprites when first imported.
export { fx } from './fx';
export { FIRE, FROST, VENOM, ARCANE, GLINT_PARRY_COLOR as GLINT, GLINT_DANGER_COLOR as GLINT_RED } from './palettes';
export { flashLight, carryLight } from './lights';
export { telegraph } from './telegraph';
export { setGlintPalette, glint, type GlintPalette } from './glints';
export { glowSprite } from './glow-sprite';
export { shockwave } from './shockwave';
export { SwordTrail } from './sword-trail';
export { damageNumber } from './damage-numbers';
export { feel } from './feel';
