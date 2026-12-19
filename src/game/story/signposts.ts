// Reading signposts (and other written things): shows their text in the dialog box until the player dismisses it.
import { input } from '../../core/input';
import { game } from '../state';
import { ui } from '../ui';

// ---------- Reading signposts ----------
const reading = { text: null as string | null, title: 'Signpost' };
export function openRead(text: string, title = 'Signpost') {
  reading.text = text;
  reading.title = title;
  game.mode = 'dialog';
  ui.prompt(null);
}

/** Show the open sign's text and close it on E / click / Space / Enter. Returns true while a sign is open. */
export function updateSignpostReading(): boolean {
  if (game.mode === 'dialog' && reading.text) {
    ui.dialog(reading.title, reading.text);
    if (input.pressed('KeyE') || input.pressed('Mouse0') || input.pressed('Space') || input.pressed('Enter')) {
      reading.text = null;
      ui.dialog(null);
      game.mode = 'play';
    }
    return true;
  }
  return false;
}
