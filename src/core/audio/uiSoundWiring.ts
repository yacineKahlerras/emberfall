// Hover and click sounds for every button-like element of the interface.
import { uiSounds } from './sfx/ui';

// ---------- UI wiring ----------
let isUiInstalled = false;
/** Hover/click sounds for every button-like element, by event delegation. Call once. */
export function installUiSounds(root: Document | HTMLElement = document) {
  if (isUiInstalled) return;
  isUiInstalled = true;
  const BUTTON_SELECTOR = 'button, .btn, .pbtn, [data-act], [role="button"], .slot, .map-site';
  let last: Element | null = null;
  root.addEventListener('pointerover', (event) => {
    const element = (event.target as Element | null)?.closest?.(BUTTON_SELECTOR) ?? null;
    if (element && element !== last && !(element as HTMLButtonElement).disabled) uiSounds.hover();
    last = element;
  });
  root.addEventListener(
    'click',
    (event) => {
      const element = (event.target as Element | null)?.closest?.(BUTTON_SELECTOR);
      if (element && !(element as HTMLButtonElement).disabled) uiSounds.click();
    },
    true,
  );
}
