// The level coin, experience bar and flask slot (the gold counter lives in gold-counter.ts).
import { hudElements, replayAnimation } from './elements';
import { hudWake } from './hud-wake';
import { setGoldTarget } from './gold-counter';

/** Level-up beat on the HUD: the coin rings out and the health bar glows full. */
export function playLevelUp() {
  hudWake.ping();
  for (const element of [hudElements.lvl, hudElements.hpFill.parentElement!]) {
    replayAnimation(element, 'lvlup');
  }
}

/** Level, experience, gold and flask charges. */
export function showProgress(level: number, xpK: number, gold: number, potions: number, maxPotions: number) {
  if (hudElements.lvl.textContent !== String(level)) {
    const isFirstDraw = hudElements.lvl.textContent === '';
    hudElements.lvl.textContent = String(level);
    if (!isFirstDraw) {
      replayAnimation(hudElements.lvl, 'pop');
    }
  }
  hudElements.xpFill.style.width = `${xpK * 100}%`;
  setGoldTarget(gold);
  const slot = hudElements.potionN.parentElement!;
  const potionsBefore = Number(hudElements.potionN.dataset.n ?? potions);
  hudElements.potionN.textContent = maxPotions > 0 ? String(potions) : '';
  hudElements.potionN.dataset.n = String(potions);
  slot.classList.toggle('empty', potions <= 0);
  slot.classList.toggle('ready', potions > 0);
  if (potions > potionsBefore) {
    replayAnimation(slot, 'flash');
  }
}

/** Draining sweep over the potion slot while drinking. */
export function showPotionCooldown(k: number) {
  (hudElements.potionN.parentElement as HTMLElement).style.setProperty('--cd', String(k));
}
