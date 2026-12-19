// Which menu element the gamepad has focused: finding the open panel and its focusable controls, and drawing the focus ring.

/** Panels a pad can drive, most specific first. */
const PANELS = ['#pause', '#shop', '#worldmap', '#victory', '#start'];
const FOCUSABLE = '[data-act], .ware, input, select, .mpin.shrine[role=button], button, [data-pad]';

/** The pad's menu focus. internal: written by menuNav.ts too. */
export const menuFocus = {
  /** the focused element, if any */
  element: null as HTMLElement | null,
  /** the panel the focus belongs to */
  panel: null as HTMLElement | null,
  /** where the focused element was on screen, to land near it if the panel re-renders */
  lastRect: null as DOMRect | null,
};
let focusStyle: HTMLStyleElement | null = null;

function isShown(element: Element) {
  if (!(element as HTMLElement).isConnected || element.getClientRects().length === 0) return false;
  const computed = getComputedStyle(element);
  return computed.visibility !== 'hidden' && computed.display !== 'none';
}
/** The open menu panel, if any. */
export function openPanel(): HTMLElement | null {
  for (const selector of PANELS) {
    const element = document.querySelector<HTMLElement>(selector);
    if (element && !element.classList.contains('hidden') && isShown(element)) return element;
  }
  return null;
}
export function focusables(panel: HTMLElement): HTMLElement[] {
  const all = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
  return all.filter((element) => {
    if ((element as HTMLButtonElement).disabled || element.closest('.hidden') || !isShown(element)) return false;
    // a [data-act] button inside a [data-act] wrapper: keep only the innermost
    return !all.some((other) => other !== element && element.contains(other) && other.matches(FOCUSABLE));
  });
}

function ensureStyle() {
  if (focusStyle) return;
  focusStyle = document.createElement('style');
  focusStyle.textContent = `
    body.pad-mode .pad-focus { outline: 2px solid #ffcf6a !important; outline-offset: 3px; box-shadow: 0 0 18px rgba(255, 170, 60, 0.55) !important; border-radius: 5px; }
    body.pad-mode .prow.pad-focus-row { background: rgba(255, 200, 110, 0.1); border-radius: 5px; }
    body.pad-mode .mpin.shrine.pad-focus i { transform: scale(1.5); }
  `;
  document.head.appendChild(focusStyle);
}
export function clearFocus() {
  menuFocus.element?.classList.remove('pad-focus');
  menuFocus.element?.closest('.prow')?.classList.remove('pad-focus-row');
  menuFocus.element = null;
}
export function setFocus(element: HTMLElement | null) {
  if (element === menuFocus.element) return;
  clearFocus();
  menuFocus.element = element;
  if (!element) return;
  ensureStyle();
  element.classList.add('pad-focus');
  element.closest('.prow')?.classList.add('pad-focus-row');
  menuFocus.lastRect = element.getBoundingClientRect();
  element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** Best first focus in a freshly opened panel. */
export function defaultFocus(list: HTMLElement[]) {
  return (
    list.find((e) => e.matches('[data-act="resume"], .primary, #play, #victory-close')) ??
    list.find((e) => e.matches('.ware:not(.off)')) ??
    list.find((e) => !e.matches('[id$="-close"]')) ??
    list[0] ??
    null
  );
}

/** The element the pad currently has focused in a menu (for custom panels). */
export const padFocused = () => menuFocus.element;
