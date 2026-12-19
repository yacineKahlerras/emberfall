/**
 * Photo mode: the world holds still (game.mode 'menu', like the pause card; wind and water keep
 * breathing), the HUD hides, and a free camera orbits and flies around the knight within 15 m.
 * A small side panel sets the lens, a filter, vignette, time of day, the knight's pose and
 * visibility; "Take photo" renders a clean frame and downloads it as a PNG. Leaving restores the
 * camera, grade, time of day and the knight exactly as they were.
 *
 * Mouse: drag to orbit · wheel FOV · WASD fly · Q/E down/up · Z/C roll · Shift faster · Space photo ·
 * H hide panel · R reset view · Esc leave.
 * Pad: left stick fly · right stick orbit · LT/RT down/up · LB/RB roll · D-pad ↑↓ FOV, ←→ filter ·
 * A photo · X hide the knight · Y hide panel · B / Menu leave.
 */

import './panel-events';
export { isPhotoModeActive as photoActive, enterPhoto, exitPhoto } from './enter-exit';
export { updatePhoto } from './frame';
