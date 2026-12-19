// The boss health bar at the top of the screen, with its draining "ghost".
import { hudElements } from './elements';

let bossGhostFraction = 1;
// last-written values, so per-frame calls only touch the DOM when something changes
let shownName: string | null = null,
  shownFillFraction = -1,
  shownGhostFraction = -1;

export function showBossBar(name: string | null, healthFraction = 1) {
  hudElements.boss.classList.toggle('hidden', !name);
  if (!name) {
    bossGhostFraction = 1;
    return;
  }
  if (name !== shownName) {
    shownName = name;
    hudElements.bossName.textContent = name;
  }
  if (healthFraction !== shownFillFraction) {
    shownFillFraction = healthFraction;
    hudElements.bossFill.style.width = `${healthFraction * 100}%`;
  }
  bossGhostFraction = Math.max(healthFraction, bossGhostFraction - 0.004);
  if (bossGhostFraction !== shownGhostFraction) {
    shownGhostFraction = bossGhostFraction;
    hudElements.bossGhost.style.width = `${bossGhostFraction * 100}%`;
  }
}
