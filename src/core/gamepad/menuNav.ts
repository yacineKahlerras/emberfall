// Drives HTML menus with the pad: d-pad/stick moves focus spatially (or nudges a slider), A activates, right stick scrolls.
import { PAD_BUTTON } from './buttons';
import { lastDevice } from './device';
import { clearFocus, defaultFocus, focusables, menuFocus, openPanel, setFocus } from './menuFocus';
import type { PadState } from './reading';

function center(rect: DOMRect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Spatial move: the nearest focusable in that direction, favouring ones that overlap it sideways. */
function moveFocus(dx: number, dy: number, list: HTMLElement[]) {
  if (!menuFocus.element) {
    setFocus(defaultFocus(list));
    return;
  }
  // a control inside a settings row navigates as the whole row
  const box = (element: HTMLElement) => (element.closest('.prow') ?? element).getBoundingClientRect();
  const ourBox = box(menuFocus.element);
  const ourCenter = center(ourBox);
  let best: HTMLElement | null = null,
    bestScore = Infinity;
  for (const element of list) {
    if (element === menuFocus.element) continue;
    const otherBox = box(element);
    const otherCenter = center(otherBox);
    // must lie ahead: centre past ours along the move direction
    if ((otherCenter.x - ourCenter.x) * dx + (otherCenter.y - ourCenter.y) * dy < 4) continue;
    // edge-to-edge distance along the move, and the sideways gap between the two boxes (0 if they overlap)
    const along = dy
      ? dy > 0
        ? otherBox.top - ourBox.bottom
        : ourBox.top - otherBox.bottom
      : dx > 0
        ? otherBox.left - ourBox.right
        : ourBox.left - otherBox.right;
    const gap = dy
      ? Math.max(0, otherBox.left - ourBox.right, ourBox.left - otherBox.right)
      : Math.max(0, otherBox.top - ourBox.bottom, ourBox.top - otherBox.bottom);
    const sidewaysOffset = dy ? Math.abs(otherCenter.x - ourCenter.x) : Math.abs(otherCenter.y - ourCenter.y);
    const score = Math.max(0, along) + gap * 4 + sidewaysOffset * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = element;
    }
  }
  if (best) setFocus(best);
}

function fireEvent(element: HTMLElement, type: string) {
  element.dispatchEvent(new Event(type, { bubbles: true }));
}
/** Left/right on a slider or dropdown changes its value instead of moving focus. Returns true if handled. */
function adjustValue(element: HTMLElement, dir: number) {
  if (element instanceof HTMLInputElement && element.type === 'range') {
    const step = parseFloat(element.step) || 1;
    const min = parseFloat(element.min),
      max = parseFloat(element.max);
    const value = Math.min(max, Math.max(min, parseFloat(element.value) + dir * step));
    element.value = String(Math.round(value / step) * step);
    fireEvent(element, 'input');
    fireEvent(element, 'change');
    return true;
  }
  if (element instanceof HTMLSelectElement) {
    const i = Math.min(element.options.length - 1, Math.max(0, element.selectedIndex + dir));
    if (i !== element.selectedIndex) {
      element.selectedIndex = i;
      fireEvent(element, 'input');
      fireEvent(element, 'change');
    }
    return true;
  }
  return false;
}
function activateElement(element: HTMLElement) {
  if (element instanceof HTMLSelectElement) {
    element.selectedIndex = (element.selectedIndex + 1) % element.options.length;
    fireEvent(element, 'input');
    fireEvent(element, 'change');
    return;
  }
  if (element instanceof HTMLInputElement && element.type === 'range') return;
  element.click();
}

/** The direction currently held ('dx,dy', or '' for none), and the time until it repeats. */
let heldNavDirection = '';
let navRepeatTimer = 0;
/**
 * Drive the open panel with the pad: d-pad / left stick move focus (or change a slider),
 * A activates, right stick scrolls. `ok(i)` says whether button i may act this frame.
 */
export function menuNav(pad: PadState, dt: number, ok: (i: number) => boolean) {
  const panel = openPanel();
  if (!panel) {
    if (menuFocus.element) clearFocus();
    menuFocus.panel = null;
    return;
  }
  const list = focusables(panel);
  if (panel !== menuFocus.panel) {
    menuFocus.panel = panel;
    clearFocus();
    menuFocus.lastRect = null;
  }
  if (menuFocus.element && !list.includes(menuFocus.element)) {
    // the panel re-rendered (shop after a purchase): land on whatever now sits where we were
    clearFocus();
    if (menuFocus.lastRect) {
      const lastCenter = center(menuFocus.lastRect);
      let best: HTMLElement | null = null,
        bestDistance = Infinity;
      for (const element of list) {
        const elementCenter = center(element.getBoundingClientRect());
        const distance = Math.hypot(elementCenter.x - lastCenter.x, elementCenter.y - lastCenter.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = element;
        }
      }
      setFocus(best);
    }
  }
  if (lastDevice() === 'pad' && !menuFocus.element) setFocus(defaultFocus(list));

  // direction from the d-pad, or the left stick past a threshold
  let dx = 0,
    dy = 0;
  if (ok(PAD_BUTTON.UP) && pad.buttons[PAD_BUTTON.UP]) dy = -1;
  else if (ok(PAD_BUTTON.DOWN) && pad.buttons[PAD_BUTTON.DOWN]) dy = 1;
  else if (ok(PAD_BUTTON.LEFT) && pad.buttons[PAD_BUTTON.LEFT]) dx = -1;
  else if (ok(PAD_BUTTON.RIGHT) && pad.buttons[PAD_BUTTON.RIGHT]) dx = 1;
  else {
    const { x, y } = pad.lsRaw;
    if (Math.hypot(x, y) > 0.6) {
      if (Math.abs(x) > Math.abs(y)) dx = Math.sign(x);
      else dy = Math.sign(y);
    }
  }
  const direction = dx || dy ? `${dx},${dy}` : '';
  let shouldStep = false;
  if (direction !== heldNavDirection) {
    heldNavDirection = direction;
    navRepeatTimer = 0.38;
    shouldStep = !!direction;
  } else if (direction) {
    navRepeatTimer -= dt;
    if (navRepeatTimer <= 0) {
      navRepeatTimer = 0.1;
      shouldStep = true;
    }
  }
  if (shouldStep) {
    if (!(dx && menuFocus.element && adjustValue(menuFocus.element, dx))) moveFocus(dx, dy, list);
  }
  if (menuFocus.element && ok(PAD_BUTTON.A) && pad.pressed[PAD_BUTTON.A]) activateElement(menuFocus.element);

  // right stick scrolls a long panel (the pause card)
  if (Math.abs(pad.rs.y) > 0) {
    const scroller = [panel, ...panel.querySelectorAll<HTMLElement>('*')].find(
      (e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY),
    );
    scroller?.scrollBy(0, pad.rs.y * 900 * dt);
  }
}
/** Forget menu focus (called when play resumes). */
export function resetNav() {
  clearFocus();
  menuFocus.panel = null;
  menuFocus.lastRect = null;
  heldNavDirection = '';
}
