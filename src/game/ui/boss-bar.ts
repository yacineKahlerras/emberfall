// The boss health bar at the top of the screen, with its draining "ghost".
import { hudElements } from './elements';

let bossGhostFraction = 1;

export function showBossBar(name: string | null, healthFraction = 1) {
  hudElements.boss.classList.toggle('hidden', !name);
  if (!name) {
    bossGhostFraction = 1;
    return;
  }
  hudElements.bossName.textContent = name;
  hudElements.bossFill.style.width = `${healthFraction * 100}%`;
  bossGhostFraction = Math.max(healthFraction, bossGhostFraction - 0.004);
  hudElements.bossGhost.style.width = `${bossGhostFraction * 100}%`;
}
