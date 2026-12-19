// Per frame: runs photo mode while it is active, and opens / closes the pause menu on Esc, lost mouse or P.
import { input } from '../../core/input';
import { enterPhoto, isPhotoModeActive, updatePhoto } from '../photo';
import { game } from '../state';
import { menuOpen } from '../menus';
import { pauseMenu } from './menu-state';
import { openPause, closePause } from './open-close';

let wasPointerLocked = false;

export function updatePause() {
  // photo mode owns the frame (its Esc / B leads back here or to play)
  if (isPhotoModeActive()) {
    updatePhoto();
    wasPointerLocked = input.locked;
    return;
  }
  // Esc frees the mouse (the browser eats the key itself): treat that as "pause"
  const isVictoryShowing = !document.getElementById('victory')?.classList.contains('hidden');
  if (
    wasPointerLocked &&
    !input.locked &&
    game.mode === 'play' &&
    !menuOpen() &&
    !isVictoryShowing &&
    input.lastDevice !== 'pad'
  )
    openPause();
  else if (pauseMenu.isOpen && input.pressed('Escape')) closePause();
  else if (!pauseMenu.isOpen && game.mode === 'play' && input.pressed('Escape') && !menuOpen()) {
    document.exitPointerLock?.();
    openPause();
  } else if (!pauseMenu.isOpen && game.mode === 'play' && input.pressed('KeyP') && !menuOpen() && !isVictoryShowing)
    enterPhoto(() => {
      game.mode = 'play';
      input.requestLock();
    });
  wasPointerLocked = input.locked;
}
