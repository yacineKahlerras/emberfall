// The "Rest by the fire" card: how long to rest, picked with the mouse, keys or a gamepad.
import { input, keyGlyph } from '../../core/input';
import { sfx } from '../../core/audio';
import { game } from '../state';
import { progress } from '../progress';
import { daylight } from '../../world/atmosphere';
import { REST_CHOICES } from './fire-data';
import { restState, restUi, setPhase } from './state';

// ---------------------------------------------------------------- the menu card
function describeTimeOfDay(t: number) {
  if (t < 0.2) return 'It is deep in the night.';
  if (t < 0.28) return 'Dawn is breaking.';
  if (t < 0.45) return 'It is morning.';
  if (t < 0.56) return 'It is midday.';
  if (t < 0.66) return 'It is afternoon.';
  if (t < 0.74) return 'The evening light is long.';
  if (t < 0.8) return 'Dusk is falling.';
  return 'It is night.';
}

function buildMenu() {
  const menu = document.createElement('div');
  restUi.menu = menu;
  menu.id = 'rest-menu';
  menu.className = 'hidden';
  menu.innerHTML = `<div class="rest-card">
    <div class="rest-title">Rest by the fire</div>
    <div class="rest-sub"></div>
    <div class="rest-list">${REST_CHOICES.map((c, i) => `<button data-i="${i}">${c.label}</button>`).join('')}<button data-i="-1" class="rest-cancel">Cancel</button></div>
    <div class="rest-hint"></div>
  </div>`;
  document.body.appendChild(menu);
  for (const button of menu.querySelectorAll('button')) {
    const i = Number(button.dataset.i);
    button.addEventListener('mouseenter', () => {
      if (restState.phase === 'menu') {
        restState.selected = i < 0 ? REST_CHOICES.length : i;
        highlightSelection();
      }
    });
    button.addEventListener('click', () => {
      if (restState.phase === 'menu') i < 0 ? cancel() : choose(i);
    });
  }
  restUi.veil = document.createElement('div');
  restUi.veil.id = 'rest-veil';
  document.body.appendChild(restUi.veil);
}

function highlightSelection() {
  restUi.menu?.querySelectorAll('button').forEach((b, i) => b.classList.toggle('sel', i === restState.selected));
}

export function openMenu() {
  if (!restUi.menu) buildMenu();
  const menu = restUi.menu!;
  (menu.querySelector('.rest-sub') as HTMLElement).textContent = describeTimeOfDay(daylight.time);
  const isGamepad = keyGlyph('KeyE') !== 'E';
  (menu.querySelector('.rest-hint') as HTMLElement).innerHTML = isGamepad
    ? `<kbd>${keyGlyph('Space')}</kbd> rest · <kbd>${keyGlyph('KeyQ')}</kbd> leave`
    : '<kbd>W</kbd><kbd>S</kbd> choose · <kbd>E</kbd> rest · <kbd>Esc</kbd> leave';
  highlightSelection();
  menu.classList.remove('hidden', 'out');
  void menu.offsetWidth;
  menu.classList.add('in');
  document.exitPointerLock?.(); // let the mouse pick too
  sfx.open();
}
function closeMenu() {
  if (!restUi.menu) return;
  restUi.menu.classList.remove('in');
  restUi.menu.classList.add('out');
  setTimeout(() => {
    if (restState.phase !== 'menu') restUi.menu?.classList.add('hidden');
  }, 450);
}

function choose(i: number) {
  restState.choice = i;
  const choice = REST_CHOICES[i];
  restState.clockAtStart = daylight.time;
  let span = (((choice.untilTime - restState.clockAtStart) % 1) + 1) % 1;
  if (span < 0.03) span += 1; // already that time: the next one
  restState.clockSpan = span;
  restState.hpBefore = game.player.hp;
  restState.flaskBefore = progress.potions;
  closeMenu();
  sfx.close();
  setPhase('pass');
}
function cancel() {
  closeMenu();
  sfx.close();
  setPhase('rise');
}

/** Menu keys while the card is up: move the selection, rest, or leave. */
export function menuInput() {
  const rowCount = REST_CHOICES.length + 1;
  const stickY = input.moveAxis.y;
  let step = 0;
  if (Math.abs(stickY) > 0.5) {
    if (!restState.isNavHeld) step = stickY > 0 ? -1 : 1;
    restState.isNavHeld = true;
  } else restState.isNavHeld = false;
  // quick taps can fall between frames for the held-axis check, so take the presses too
  if (input.pressed('Digit3') || input.pressed('ArrowUp') || input.pressed('KeyW')) step = -1; // d-pad up
  if (input.pressed('Digit4') || input.pressed('ArrowDown') || input.pressed('KeyS')) step = 1; // d-pad down
  if (step) {
    restState.selected = (restState.selected + step + rowCount) % rowCount;
    highlightSelection();
    sfx.hover();
  }
  if (input.pressed('Escape') || input.pressed('KeyQ') || input.pressed('Backspace')) {
    cancel();
    return;
  }
  if (input.pressed('KeyE') || input.pressed('Enter') || input.pressed('Space')) {
    if (restState.selected >= REST_CHOICES.length) cancel();
    else choose(restState.selected);
  }
}
