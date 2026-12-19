/**
 * Pause menu with settings. Losing the mouse during play (Esc) opens it; the
 * settings persist between sessions.
 *
 * Importing this module hooks up the menu, applies the saved settings, and (first run only)
 * starts the frame-time probe that picks a graphics preset. main.ts calls `updatePause()` per frame.
 */
import { listenToPauseMenu } from './events';
import { applySettings } from './apply';
import { startFirstRunProbe } from './first-run-probe';

export { openPause, closePause, isPauseOpen as pauseOpen } from './open-close';
export { updatePause } from './update';

listenToPauseMenu();
applySettings();
startFirstRunProbe();
