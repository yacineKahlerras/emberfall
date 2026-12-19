// The player's health bar: the fill, the pale "ghost" that drains after a hit, and the number.
import { hudElements } from './elements';
import { hudWake } from './hud-wake';

let healthGhostFraction = 1;
// last-written values, so per-frame calls only touch the DOM when something changes
let shownHealthFraction = -1,
  shownHealthText = '',
  shownGhostFraction = -1;

export function showHealth(hp: number, max: number) {
  const healthFraction = Math.max(0, hp / max);
  if (healthFraction !== shownHealthFraction) {
    if (healthFraction < shownHealthFraction) hudWake.ping(); // hurt: the HUD comes back
    shownHealthFraction = healthFraction;
    hudElements.hpFill.style.width = `${healthFraction * 100}%`;
    hudElements.hpFill.classList.toggle('low', healthFraction < 0.3);
  }
  healthGhostFraction = Math.max(healthFraction, healthGhostFraction - 0.008);
  if (healthGhostFraction !== shownGhostFraction) {
    shownGhostFraction = healthGhostFraction;
    hudElements.hpGhost.style.width = `${healthGhostFraction * 100}%`;
  }
  const healthText = `${Math.ceil(Math.max(0, hp))} / ${max}`;
  if (healthText !== shownHealthText) {
    shownHealthText = healthText;
    hudElements.hpText.textContent = healthText;
  }
  hudElements.hud.classList.toggle('hurt', healthFraction < 0.999);
}
