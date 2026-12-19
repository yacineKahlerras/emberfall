// Whether the world map is open, and closing it (shared by the map screen and fast travel).
import { sfx } from '../../core/audio';
import { game } from '../state';
import { mapEl } from './map-dom';

export const mapState = { isOpen: false };

export function closeMap(quiet = false) {
  mapState.isOpen = false;
  mapEl.classList.add('hidden');
  if (!quiet) sfx.close();
  if (game.mode === 'menu') game.mode = 'play';
}
