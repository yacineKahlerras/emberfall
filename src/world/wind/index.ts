/**
 * One wind for the whole world, and the cloud shadows that drift with it.
 *
 * - Wind: a direction that wanders slowly, a strength that breathes (and rises in rain), and gust fronts:
 *   broad bands that travel downwind across the map. Grass, flowers, bushes and canopies all read the
 *   same GLSL (WIND_GLSL), so a gust visibly rolls across a meadow and then through the trees.
 * - Cloud shadows: big soft noise shapes that scroll with the wind and dim the sun's direct light only
 *   (ambient and sky light stay), so shade reads as a passing cloud, not a colour change. It is patched
 *   into three's lighting chunk once, for every lit material. The uniform is shared by reference through
 *   ShaderLib (a plain {x,y,z,w} object survives three's uniform cloning), so no material needs touching.
 * - Benders: up to 6 actors (player, horse, nearest NPCs/enemies) that grass parts around.
 */
// Files: state (wind values and uniforms), sway-shader (WIND_GLSL, BEND_GLSL, addSway), cloud-shadows,
// update (updateWind, gustAt) and benders.

export { wind, windWeather, windUniforms as windU } from './state';
export { WIND_GLSL, BEND_GLSL, addSway } from './sway-shader';
export { cloudUniform, setCloudShadows } from './cloud-shadows';
export { updateWind, gustAt } from './update';
export { setBender, clearBender } from './benders';
