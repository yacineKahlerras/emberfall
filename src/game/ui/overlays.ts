// Simple show / hide switches for the HUD as a whole and the screens laid over it (title, dialog, death, fade, victory).
import { hudElements } from './elements';

export function showHud(v: boolean) {
  hudElements.hud.classList.toggle('hidden', !v);
}

export function hideStart() {
  hudElements.start.classList.add('hidden');
}

export function showDialog(name: string | null, text = '') {
  hudElements.dialog.classList.toggle('hidden', !name);
  if (name) {
    hudElements.dialogName.textContent = name;
    hudElements.dialogText.textContent = text;
  }
}

export function showDeath(v: boolean) {
  hudElements.death.classList.toggle('show', v);
}

export function showFade(v: boolean) {
  hudElements.fade.classList.toggle('show', v);
}

export function showVictory(v: boolean) {
  hudElements.victory.classList.toggle('hidden', !v);
}
