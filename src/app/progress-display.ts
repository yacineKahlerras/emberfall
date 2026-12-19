// Keeps the HUD's level, XP bar, gold and potions in step with the player's progress, and announces level-ups.
import { ui } from '../game/ui';
import { progress, xpForNextLevel, MAX_LEVEL, HP_PER_LEVEL } from '../game/progress';

/** What each milestone level unlocks (other levels just get the standard health and damage bump). */
const LEVEL_PERKS: Record<number, string> = {
  4: 'Ember Bolt now looses twin seeking bolts',
  7: 'Flame Nova burns wider and hotter',
  10: 'Leap Slam lands with a greater blast',
};

const drawProgress = () =>
  ui.progress(
    progress.level,
    progress.level >= MAX_LEVEL ? 1 : progress.xp / xpForNextLevel(progress.level),
    progress.gold,
    progress.potions,
    progress.maxPotions,
  );

export function connectProgressToHud() {
  progress.onChange = drawProgress;
  progress.onLevel = (level) =>
    ui.banner(`Level ${level}`, LEVEL_PERKS[level] ?? `+${HP_PER_LEVEL} max health · +5% damage`);
  drawProgress();
}
