// The fishing HUD (title, hint, tension bar and reel progress) and the card that pops up after a catch.

export const fishHud = document.createElement('div');
fishHud.id = 'fish-hud';
fishHud.className = 'hidden';
fishHud.innerHTML = `<div class="fh-title"></div><div class="fh-reel"><div class="fh-bar"><i class="fh-red"></i><b class="fh-mark"></b></div><div class="fh-prog"><i></i></div></div><div class="fh-hint"></div>`;
const catchCard = document.createElement('div');
catchCard.id = 'fish-card';
catchCard.innerHTML = `<div class="fc-label"></div><div class="fc-name"></div><div class="fc-meta"></div><div class="fc-foot"></div>`;
document.body.append(fishHud, catchCard);
const queryIn = <T extends HTMLElement>(selector: string, root: HTMLElement = fishHud) =>
  root.querySelector(selector) as T;
const hudTitleEl = queryIn('.fh-title');
const hudReelEl = queryIn('.fh-reel');
const hudHintEl = queryIn('.fh-hint');
export const tensionMarkEl = queryIn('.fh-mark'),
  reelProgressEl = queryIn<HTMLElement>('.fh-prog i'),
  tensionBarEl = queryIn('.fh-bar');
let shownTitle = '',
  shownHint = '',
  shownReel = false,
  catchCardTimer = 0;
export function hudText(title: string, hint: string, cssClass = '') {
  if (title !== shownTitle) {
    shownTitle = title;
    hudTitleEl.innerHTML = title;
    hudTitleEl.className = `fh-title ${cssClass}`;
  }
  if (hint !== shownHint) {
    shownHint = hint;
    hudHintEl.innerHTML = hint;
  }
}
export function showReel(on: boolean) {
  if (on !== shownReel) {
    shownReel = on;
    hudReelEl.style.display = on ? 'block' : 'none';
  }
}
export function showCard(label: string, name: string, meta: string, foot: string, cssClass: string) {
  queryIn('.fc-label', catchCard).textContent = label;
  queryIn('.fc-name', catchCard).textContent = name;
  queryIn('.fc-meta', catchCard).innerHTML = meta;
  queryIn('.fc-foot', catchCard).innerHTML = foot;
  catchCard.className = `show ${cssClass}`;
  catchCardTimer = 3.6;
}

/** Hide the catch card when its time is up. */
export function tickCatchCard(dt: number) {
  if (catchCardTimer > 0 && (catchCardTimer -= dt) <= 0) catchCard.className = '';
}
