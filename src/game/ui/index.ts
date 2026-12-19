/**
 * The HUD: health and boss bars, quest tracker, ability bar, purse, interact prompt, and the
 * centre-screen messages (banner, callout, toasts). Everything goes through the `ui` object;
 * `promptState` and `hudWake` are read by hud.ts, which places the prompt and fades the HUD.
 */
import { showHud, hideStart, showDialog, showDeath, showFade, showVictory } from './overlays';
import { showAbilities, showCombo } from './combat-readouts';
import { showHealth } from './health-bar';
import { showBossBar } from './boss-bar';
import { showSwordName, showHonedTier } from './sword-name';
import { showSideQuest, showQuest, flashQuest } from './quest-tracker';
import { showPrompt } from './prompt';
import { playLevelUp, showProgress, showPotionCooldown } from './progress';
import { showBanner, updateBanner } from './banner';
import { showToast, clearToast, updateToasts } from './toasts';
import { queueCallout, updateCallout } from './callout';
import { centreLanes } from './lanes';
import { updateGoldCounter } from './gold-counter';
import './title-embers';

export { promptState } from './prompt';
export { hudWake } from './hud-wake';
export { byId, hudElements, replayAnimation } from './elements';

export const ui = {
  showHud,
  hideStart,
  showSideQuest: showSideQuest,
  abilities: showAbilities,
  combo: showCombo,
  health: showHealth,
  swordName: showSwordName,
  showHonedTier: showHonedTier,
  quest: showQuest,
  questFlash: flashQuest,
  prompt: showPrompt,
  dialog: showDialog,
  boss: showBossBar,
  levelUp: playLevelUp,
  banner: showBanner,
  toast: showToast,
  clearToast,
  callout: queueCallout,
  centreLanes: centreLanes,
  death: showDeath,
  fade: showFade,
  victory: showVictory,
  progress: showProgress,
  showPotionCooldown: showPotionCooldown,
  /** Per frame: roll the gold counter, then run the banner, toast and callout timers. */
  update(dt: number) {
    updateGoldCounter(dt);
    updateBanner(dt);
    updateToasts(dt);
    updateCallout(dt);
  },
};
