// Rewards for finding every tenth Emberling: [banner text, what it does].
import { addGold } from '../progress';
import { game } from '../state';

export const MILESTONES: Record<number, [string, () => void]> = {
  10: [
    '+12 max health',
    () => {
      game.player.maxHp += 12;
      game.player.heal(12);
    },
  ],
  20: [
    '+12 max health',
    () => {
      game.player.maxHp += 12;
      game.player.heal(12);
    },
  ],
  30: [
    'Friend of the Emberlings · +400 gold',
    () => {
      addGold(400);
    },
  ],
};
