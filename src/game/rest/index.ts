/**
 * Resting by a campfire. At a friendly fire with nobody hostile about, E sits the knight down
 * facing the flames, lays the sword beside him, and the camera drifts low around the fire while
 * the HUD fades away. A small card asks how long to rest; the sky then runs through the hours,
 * the fire flares and sparks, and he wakes healed, flask full, game saved.
 *
 * Wiring (main.ts): `buildRest()` once, after the world and the enemies are built.
 */
export { buildRest } from './build';
export { /** @public */ fires as restFires } from './state'; // debug / tests
