/**
 * The terrain: the painted ground mesh of the whole valley (with its collider and edge walls), the
 * baked ground map, and the dense grass that follows the player and can be mown by sword swings.
 */
export { buildTerrain } from './ground';
export { groundMap, grassDensity } from './ground-map';
export { cutGrass, grassCutAt, GRASS_REGROW } from './grass-cuts';
export { grassUniforms } from './grass-material';
export { buildGrass, updateGrass } from './grass';
