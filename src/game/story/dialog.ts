// The conversation box: opening a talk with a villager, typing each line out phrase by phrase
// with their voice, advancing on E / click, and running the talk's onEnd when it closes.
import { input } from '../../core/input';
import { voice } from '../../core/audio';
import { type Npc, type Talk } from '../../actors/npcs';
import { game } from '../state';
import { ui } from '../ui';

// ---------- Dialogue runner ----------
const dialog = {
  npc: null as Npc | null,
  talk: null as Talk | null,
  /** which of talk.lines is showing */
  lineIndex: 0,
  /** how many characters of the line have been typed out (fractional) */
  charsShown: 0,
  /** seconds left of the pause after a comma or full stop */
  pauseLeft: 0,
};
const dialogHint = document.querySelector('.dialog-hint');

export function openDialog(npc: Npc) {
  dialog.npc = npc;
  dialog.talk = npc.talk();
  dialog.lineIndex = 0;
  dialog.charsShown = 0;
  npc.isTalking = true;
  game.mode = 'dialog';
  const toNpc = npc.position.clone().sub(game.player.position);
  game.player.yaw = Math.atan2(toNpc.x, toNpc.z);
  ui.prompt(null);
}

function closeDialog() {
  const talk = dialog.talk;
  if (dialog.npc) dialog.npc.isTalking = false;
  dialog.npc = null;
  dialog.talk = null;
  ui.dialog(null);
  game.mode = 'play';
  talk?.onEnd?.();
}

/** Type out the current line and handle E / click to skip or advance. Returns true while a conversation is open. */
export function updateDialog(dt: number): boolean {
  if (game.mode === 'dialog' && dialog.talk && dialog.npc) {
    const text = dialog.talk.lines[dialog.lineIndex];
    const shownBefore = Math.floor(dialog.charsShown);
    // speak in phrases: a breath after commas, a beat after full stops
    if (dialog.pauseLeft > 0) dialog.pauseLeft -= dt;
    else dialog.charsShown = Math.min(text.length, dialog.charsShown + dt * 55);
    const shownNow = Math.floor(dialog.charsShown);
    if (shownNow > shownBefore) {
      const lastChar = text[shownNow - 1];
      if (shownNow < text.length)
        dialog.pauseLeft =
          lastChar === '.' || lastChar === '!' || lastChar === '?'
            ? 0.24
            : lastChar === ',' || lastChar === ';' || lastChar === ':'
              ? 0.1
              : 0;
      if (shownNow % 4 === 0 && lastChar !== ' ') voice(dialog.npc.name, /[!?]$/.test(text) ? 0.8 : 0.45);
    }
    ui.dialog(dialog.npc.name, text.slice(0, shownNow));
    dialogHint?.classList.toggle('ready', shownNow >= text.length);
    if (input.pressed('KeyE') || input.pressed('Mouse0') || input.pressed('Space') || input.pressed('Enter')) {
      if (dialog.charsShown < text.length) {
        dialog.charsShown = text.length;
        dialog.pauseLeft = 0;
      } else if (++dialog.lineIndex >= dialog.talk.lines.length) closeDialog();
      else {
        dialog.charsShown = 0;
        dialog.pauseLeft = 0;
      }
    }
    return true;
  }
  return false;
}

export const dialogNpc = () => dialog.npc;
