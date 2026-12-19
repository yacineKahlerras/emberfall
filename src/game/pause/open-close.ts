// Opening and closing the pause menu (the game switches to 'menu' mode while it is open).
import { input } from '../../core/input';
import { game } from '../state';
import { renderPauseMenu } from './render';
import { pauseElement, pauseMenu } from './menu-state';

export function openPause() {
  if (pauseMenu.isOpen) return;
  pauseMenu.isOpen = true;
  renderPauseMenu();
  pauseElement.classList.remove('hidden');
  game.mode = 'menu';
}
export function closePause() {
  if (!pauseMenu.isOpen) return;
  pauseMenu.isOpen = false;
  pauseElement.classList.add('hidden');
  if (game.mode === 'menu') game.mode = 'play';
  input.requestLock();
}
export const isPauseOpen = () => pauseMenu.isOpen;
