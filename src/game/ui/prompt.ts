// The "E  Talk to Maren" interact prompt: its text, its icon and where in the world it floats.
import { hudElements } from './elements';
import { PROMPT_ICONS, iconKindForLabel } from './prompt-icons';

/** Interact prompt: its text, icon and (optional) world anchor; hud.ts places it on screen. */
export const promptState = {
  text: null as string | null,
  pos: null as { x: number; y: number; z: number } | null,
  kind: 'hand',
};

const promptIcon = document.createElement('i');
promptIcon.className = 'pr-ico';
const promptText = document.createElement('span');
promptText.className = 'pr-text';
const promptBox = document.createElement('div');
promptBox.className = 'pr-box';
promptBox.append(promptIcon, promptText);

/**
 * The "E  Talk to Maren" prompt. Pass `worldPos` (the target's feet or centre) and it floats
 * over the target instead of sitting mid-screen. The icon is read from the label.
 */
export function showPrompt(text: string | null, worldPos?: { x: number; y: number; z: number } | null) {
  promptState.pos = worldPos ?? null;
  if (text === promptState.text) return;
  const previousText = promptState.text;
  promptState.text = text;
  hudElements.prompt.classList.toggle('hidden', !text);
  if (!text) return;
  if (!promptBox.parentNode) {
    hudElements.prompt.textContent = '';
    hudElements.prompt.appendChild(promptBox);
  }
  const kind = iconKindForLabel(text.replace(/<[^>]+>/g, ''));
  if (kind !== promptState.kind || !promptIcon.innerHTML) {
    promptState.kind = kind;
    promptIcon.innerHTML = `<svg viewBox="0 0 24 24">${PROMPT_ICONS[kind]}</svg>`;
  }
  promptText.innerHTML = text;
  if (!previousText) {
    promptBox.classList.remove('in');
    void promptBox.offsetWidth;
    promptBox.classList.add('in');
  }
}
